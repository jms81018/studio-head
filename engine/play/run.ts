/**
 * After the opening (docs/proposals/release.md, F3): overseas later than home, and paying to hold screens. Off until approved.
 */
import { othersShare } from './cofinance';
import { absWeek } from '../ai/bots';
import { bothCuts, distributorCut, studioRevenue } from '../sim/boxoffice';
import type { SimContext } from '../sim/quality';
import { verdictFor } from '../sim/results';
import { clamp } from '../sim/util';
import type { PlaySave, Production, StoredResult } from './state';

export const runChoicesOn = (ctx: SimContext) => ctx.cfg.run.enabled;

/** What waiting does to the overseas gross: the word from home travels ahead of the film. `beat`: the opening over what was expected. */
export function overseasEffect(ctx: SimContext, beat: number, audience: number): number {
  const o = ctx.cfg.run.overseas;
  return 1 + clamp(o.opening * Math.log(Math.max(0.1, beat)) + o.audience * (audience - o.par), o.worst, o.best);
}
export const opensLater = (ctx: SimContext, p: Pick<Production, 'overseas'>) => runChoicesOn(ctx) && p.overseas === 'later';

export interface HoldQuote { cost: number; gross: number; income: number }
/** One more week of holding screens: what it costs, the tickets it sells and our share of them. Undefined: too early, or the run is over. */
export function holdQuote(ctx: SimContext, play: PlaySave, p: Production, now = absWeek(play.date)): HoldQuote | undefined {
  const h = ctx.cfg.run.hold, i = now - absWeek(p.release), r = p.result;
  if (!runChoicesOn(ctx) || !r || i + 1 < h.from || i >= Math.min(ctx.cfg.pipeline.maxRunWeeks, r.boxOffice.weekly.length)) return undefined;
  const week = r.boxOffice.weekly[i]!, lift = clamp(h.base + h.slope * (r.audienceScore - h.par), h.min, h.max) * Math.pow(h.fade, p.held ?? 0);
  const gross = Math.round(week * lift), rev = studioRevenue(ctx, gross, 0, p.release.year, cutOf(ctx, play, p));
  return { cost: Math.round(week * h.cost), gross, income: Math.round(rev.total) };
}
const cutOf = (ctx: SimContext, play: PlaySave, p: Production) => bothCuts(distributorCut(ctx, ctx.db.studios[play.studioId]), othersShare(p));

/** Pay to hold screens this week. Changes the film (its result is replaced, never edited) and returns the money still to come. */
export function holdWeek(ctx: SimContext, play: PlaySave, p: Production, now: number): (HoldQuote & { theatrical: number; ancillary: number }) | undefined {
  const q = p.holding ? holdQuote(ctx, play, p, now) : undefined, r = p.result;
  if (!q || !r || q.cost > play.cash) return undefined;
  const rev = studioRevenue(ctx, q.gross, 0, p.release.year, cutOf(ctx, play, p)), i = now - absWeek(p.release);
  const costs = { ...r.costs, marketing: r.costs.marketing + q.cost, total: r.costs.total + q.cost }, revenue = r.revenue + rev.total, roi = revenue / Math.max(1, costs.total);
  p.held = (p.held ?? 0) + 1;
  p.heldCost = (p.heldCost ?? 0) + q.cost;
  p.result = {
    ...r, costs, revenue, roi, profit: revenue - costs.total, verdict: verdictFor(ctx, roi), worldwide: r.worldwide + q.gross,
    revenueSplit: { theatrical: r.revenueSplit.theatrical + rev.theatrical, ancillary: r.revenueSplit.ancillary + rev.ancillary },
    boxOffice: { ...r.boxOffice, domestic: r.boxOffice.domestic + q.gross, weekly: r.boxOffice.weekly.map((w, k) => (k === i ? w + q.gross : w)) },
    record: { ...r.record, domestic: r.record.domestic + q.gross },
  } satisfies StoredResult;
  return { ...q, theatrical: rev.theatrical, ancillary: rev.ancillary };
}
