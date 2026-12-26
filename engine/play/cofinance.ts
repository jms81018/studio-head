/**
 * Co-financing (docs/proposals/cofinance.md): sell a share of a film to another studio at the greenlight, or buy a share of
 * a rival's. A share pays its part of the cost and takes the same part of what the studio earns. On in the base game (owner).
 */
import { absWeek } from '../ai/bots';
import type { FilmRecord } from '../model/world';
import { Rng } from '../rng/rng';
import { distributorCut, studioRevenue } from '../sim/boxoffice';
import { budgetNeeded, type SimContext } from '../sim/quality';
import { clamp } from '../sim/util';
import { rivalSlate, suggestedMarketing, type FilmChoices } from './desk';
import { outlookFor } from './outlook';
import type { PlaySave, Production } from './state';

const rules = (ctx: SimContext) => ctx.cfg.cofinance;
export const cofinanceOn = (ctx: SimContext) => rules(ctx).enabled;

/** A studio that owns part of one of our films, and what it paid in at the greenlight. */
export interface FilmPartner { studioId: string; share: number; paid: number; /** A co-production: the work is theirs, so they are in whatever we think of the terms. */ co?: true }

/** What others take of what we earn from a film: partners in the rights, then a partner in the film. */
export const othersShare = (p: Partial<Pick<Production, 'rightsCut' | 'partner'>>): number => (p.partner ? 1 - (1 - (p.rightsCut ?? 0)) * (1 - p.partner.share) : p.rightsCut ?? 0);

export type PartnerPlan = Pick<FilmChoices, 'pitch' | 'directorId' | 'cast' | 'budget' | 'beatIds' | 'marketing' | 'release'> & Partial<FilmChoices>;

/**
 * Who would come in on this film, best terms first, for a share of `cost` (everything planned: script, shoot, fees, campaign).
 * They read the same outlook we do, each a little differently, and pay less when they expect less.
 */
export function partnerOffers(ctx: SimContext, play: PlaySave, c: PartnerPlan, cost: number, rightsCut = 0): FilmPartner[] {
  if (!cofinanceOn(ctx) || cost <= 0) return [];
  const k = rules(ctx).sell, script = c.pitch.script;
  const { partner: _, ...plan } = c;
  const o = outlookFor(ctx, play, { ...plan, greenlit: play.date, ...(rightsCut ? { rightsCut } : {}) } as Parameters<typeof outlookFor>[2], cost);
  const back = o.profit.mid / cost;
  return Object.values(ctx.db.studios).filter((s) => s.id !== play.studioId && !s.producer && s.founded <= play.date.year).flatMap((s) => {
    const rng = new Rng(`${play.saveSeed}:partner:${script.id}:${s.id}`), sees = back + rng.normal(0, k.readingSd) + ((s.genreSpecialties[script.genre] ?? 0) > 0 ? k.taste : 0);
    // Nobody commits to more than their size allows.
    const share = [...k.shares].reverse().find((x) => x * cost <= budgetNeeded(ctx, ctx.db.genres[script.genre]!, 1, play.date.year) * k.reach[s.tier]);
    if (!share || sees < k.refuseBelow || !rng.chance(k.interest)) return [];
    return k.shares.filter((x) => x <= share).map((x) => ({ studioId: s.id, share: x, paid: Math.round(x * cost * clamp(k.base + k.perReturn * sees, k.min, k.max)) }));
  }).sort((a, b) => b.paid / b.share - a.paid / a.share || b.share - a.share).slice(0, k.offers);
}

// ─── Buying into rivals' films ───────────────────────────────────────────────

/** Our part of a rival's film. */
export interface Stake {
  filmId: string; title: string; studioId: string; share: number; paid: number;
  /** Absolute week it opens. */
  week: number;
  /** What came of it: our share of its income, or the money back if it never opened. */
  income?: number;
  back?: true;
}
export interface StakeOffer { filmId: string; title: string; studioId: string; genre: string; week: number; share: number; price: number; /** What the trade expects it to gross worldwide. Often wrong. */ expects: number }

/** Our part of what a rival's film earns its studio. */
const incomeOf = (ctx: SimContext, r: Pick<FilmRecord, 'domestic' | 'international' | 'year' | 'studioId'>, share: number) => {
  const rev = studioRevenue(ctx, r.domestic, r.international, r.year, distributorCut(ctx, ctx.db.studios[r.studioId]));
  return { theatrical: rev.theatrical * share, ancillary: rev.ancillary * share, total: rev.total * share };
};

/** Rivals looking for a partner now, soonest first. */
export function stakeOffers(ctx: SimContext, play: PlaySave): StakeOffer[] {
  if (!cofinanceOn(ctx)) return [];
  const k = rules(ctx).buy, now = absWeek(play.date);
  return [play.date.year, play.date.year + 1].flatMap((y) => rivalSlate(ctx, play, y)).flatMap(({ record: r }) => {
    const week = absWeek(r), rng = new Rng(`${play.saveSeed}:stake:${r.id}`);
    if (week < now + k.from || week > now + k.to || !rng.chance(k.chance) || !r.budget || play.stakes?.some((s) => s.filmId === r.id)) return [];
    const genre = ctx.db.genres[r.genre];
    if (!genre) return [];
    const share = rng.pick(k.shares), cost = r.budget + suggestedMarketing(ctx, genre, r.budget / budgetNeeded(ctx, genre, 1, r.year), r.year);
    const off = Math.exp(rng.normal(0, k.readingSd)), expected = incomeOf(ctx, r, 1).total * off;
    return [{ filmId: r.id, title: r.title, studioId: r.studioId, genre: r.genre, week, share, price: Math.round(share * cost * clamp(k.base + k.perReturn * (expected / cost - 1), k.min, k.max)), expects: Math.round((r.domestic + r.international) * off / 1e6) * 1e6 }];
  }).sort((a, b) => a.week - b.week);
}

/** Settle the films we hold part of that opened this week. Changes `play`; returns what to tell the player. */
export function settleStakes(ctx: SimContext, play: PlaySave, opened: readonly FilmRecord[], now: number): Stake[] {
  if (!play.stakes?.some((s) => s.income === undefined && s.week <= now)) return [];
  const st = ctx.cfg.studioSim, done: Stake[] = [];
  play.stakes = play.stakes.map((s) => {
    if (s.income !== undefined || s.week > now) return s;
    const rec = opened.find((f) => f.id === s.filmId);
    const next: Stake = rec ? { ...s, income: Math.round(incomeOf(ctx, rec, s.share).total) } : { ...s, income: s.paid, back: true };
    if (rec) {
      const i = incomeOf(ctx, rec, s.share);
      play.flows.push({ week: now + st.theatricalPayoutWeeks, amount: i.theatrical, kind: 'theatrical', filmId: s.filmId, title: s.title }, { week: now + st.ancillaryPayoutWeeks, amount: i.ancillary, kind: 'ancillary', filmId: s.filmId, title: s.title });
    }
    done.push(next);
    return next;
  });
  return done;
}
