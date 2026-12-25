/**
 * What a film has to make, and what it probably will (break-even figures). A read of the plan with dice of its own:
 * nothing here changes the game. It knows what the studio knows: the readers' grade, the cast, the campaign and the calendar,
 * never the script's hidden quality. After opening it knows the opening and the scores, and guesses the run.
 */
import { filmSize } from '../sim/size';
import { othersShare } from './cofinance';
import { editEffect } from './edit';
import { overseasEffect, opensLater } from './run';
import { trackingFor } from './paper';
import { openingPoints } from './canon';
import { knownMultiplier } from './rightsDeals';
import { contentBeats } from './storyplay';
import { storyDraft } from '../sim/story';
import { deskChoice, limitedEffect, patternEffect, patternsOn, platformEffect, type PatternEffect } from './pattern';
import { bigName, bothCuts, computeBoxOffice, crowding, distributorCut, studioRevenue, type BoxOfficeInputs, type BoxOfficeResult } from '../sim/boxoffice';
import { hypeMultiplier } from '../sim/hype';
import { scriptNeeds, type SimContext } from '../sim/quality';
import { ratingEffects } from '../sim/ratings';
import { starPower } from '../sim/parts';
import { prepEffect } from '../sim/prep';
import { lengthPoints, lengthShowings } from '../sim/length';
import { clamp } from '../sim/util';
import { Rng } from '../rng/rng';
import { competitorsAround } from './desk';
import type { PlaySave, Production } from './state';

export interface Spread { low: number; mid: number; high: number }
export interface Outlook {
  cost: number;
  /** The worldwide gross, and the opening weekend that usually leads to it, at which the film pays for itself. */
  breakEven: number;
  breakEvenOpening: number;
  /** Eight films in ten like this one land between low and high. */
  opening: Spread;
  gross: Spread;
  profit: Spread;
  /** Of films like this one, the share that make money. */
  chance: number;
}

export type OutlookPlan = Pick<Production, 'pitch' | 'cast' | 'budget' | 'marketing' | 'release' | 'greenlit' | 'beatIds' | 'content' | 'campaign' | 'story' | 'linked' | 'known' | 'version' | 'rightsCut'> & Partial<Pick<Production, 'partner' | 'prep' | 'directorId' | 'cut' | 'trimmed' | 'pattern' | 'platform' | 'notices' | 'overseas'>>;

const GRADES = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D', 'F'];

function inputsFor(ctx: SimContext, play: PlaySave, p: OutlookPlan): BoxOfficeInputs {
  const script = p.pitch.script;
  const genre = ctx.db.genres[script.genre]!;
  const studio = ctx.db.studios[play.studioId]!;
  const crowd = crowding(ctx, competitorsAround(ctx, play, p.release).map((c) => ({ week: c.record.week, strength: c.strength })), p.release.week);
  const rating = ratingEffects(ctx, genre, studio, p.content, contentBeats(ctx, p.beatIds, p.story, () => storyDraft(ctx, script)), p.release.year);
  return {
    year: p.release.year, week: p.release.week, genre, criticScore: 60, audienceScore: 65, leadDraw: starPower(ctx, p.cast, p.release).draw,
    franchiseFanbase: 0, fanReactionPct: 0, hypePct: 0, inspired: false, marketingSpend: p.marketing, scope: filmSize(ctx, genre, script.scope, p.cast, p.directorId, p.greenlit),
    budgetRatio: p.budget / Math.max(1, scriptNeeds(ctx, genre, script, p.greenlit.year)), distribution: studio.distribution,
    crowdingBefore: crowd.before, crowdingAfter: crowd.after, ratingMultiplier: rating.reach * (1 + rating.brandPct / 100),
    campaignMultiplier: hypeMultiplier(ctx, openingPoints(ctx, play, p)), knownMultiplier: knownMultiplier(ctx, p), ...(p.version ? { versionMultiplier: 1 + p.version.open } : {}), showings: lengthShowings(ctx, script),
  };
}

function summary(ctx: SimContext, play: PlaySave, year: number, cost: number, runs: { opening: number; domestic: number; international: number; saved?: number }[], rights?: number): Outlook {
  const cut = bothCuts(distributorCut(ctx, ctx.db.studios[play.studioId]), rights);
  const revenue = runs.map((r) => studioRevenue(ctx, r.domestic, r.international, year, cut).total + (r.saved ?? 0));
  const gross = runs.map((r) => r.domestic + r.international);
  const spread = (l: number[]): Spread => {
    const s = [...l].sort((a, b) => a - b);
    const at = (q: number) => Math.round(s[Math.min(s.length - 1, Math.floor(q * s.length))]!);
    return { low: at(0.1), mid: at(0.5), high: at(0.9) };
  };
  const middle = (l: number[]) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)]!;
  const opening = runs.map((r) => r.opening);
  return {
    cost: Math.round(cost),
    breakEven: Math.round(cost * middle(gross.map((g, i) => g / Math.max(1, revenue[i]!)))),
    breakEvenOpening: Math.round(cost * middle(opening.map((o, i) => o / Math.max(1, revenue[i]!)))),
    opening: spread(opening), gross: spread(gross), profit: spread(revenue.map((r) => r - cost)),
    chance: revenue.filter((r) => r >= cost).length / runs.length,
  };
}

const runOf = (b: BoxOfficeResult) => ({ opening: b.openingWeekend, domestic: b.domestic, international: b.international });

/** Before opening. The same dice for every version of a plan, so moving a slider moves the figures smoothly. */
export function outlookFor(ctx: SimContext, play: PlaySave, p: OutlookPlan, cost: number): Outlook {
  const o = ctx.cfg.pipeline.outlook;
  const x = inputsFor(ctx, play, p);
  const steps = GRADES.indexOf('B-') - Math.max(0, GRADES.indexOf(p.pitch.coverage));
  const rng = new Rng(`${play.saveSeed}:outlook:${p.pitch.script.id}`), prep = prepEffect(ctx, p.prep), edit = (p.directorId && editEffect(ctx, { ...p, directorId: p.directorId })) || { quality: 0, critics: 0, audience: 0 };
  const cities = p.platform, out = cities ?? p.notices, star = bigName(ctx, x.leadDraw, x.year);
  // Overseas later: it follows how the opening at home did against what the trade expected.
  const later = opensLater(ctx, p), expected = later ? trackingFor(ctx, play, p as Production).opening : 1;
  const patternOf = (critic: number, audience: number): PatternEffect | undefined => (!patternsOn(ctx) || !p.pattern ? undefined : p.pattern === 'limited' ? limitedEffect(ctx) : platformEffect(ctx, x.genre, star, critic, audience, cities?.choice ?? deskChoice(ctx, critic, audience)));
  return summary(ctx, play, p.release.year, cost, Array.from({ length: o.samples }, () => {
    const z = rng.normal(0, 1), long = lengthPoints(ctx, p.pitch.script, o.critic + steps * o.perGrade + z * o.criticSd);
    const criticScore = out?.criticScore ?? clamp(o.critic + prep.quality + prep.critics + edit.quality + edit.critics + steps * o.perGrade + z * o.criticSd + long.critics, 1, 100);
    const audienceScore = out?.audienceScore ?? clamp(o.audience + (prep.quality + edit.quality) * o.link + prep.audience + edit.audience + (p.version?.audience ?? 0) + steps * o.perGrade * o.link + z * o.criticSd * o.link + rng.normal(0, o.audienceSd) + long.audience, 1, 100);
    const pattern = patternOf(criticScore, audienceScore), unspent = p.pattern === 'platform' && pattern ? p.marketing * (1 - pattern.marketing) : 0;
    return { ...runOf(computeBoxOffice(ctx, { ...x, criticScore, audienceScore, marketingSpend: x.marketingSpend - unspent, ...(pattern ? { pattern } : {}), ...(later ? { overseas: (opening: number) => overseasEffect(ctx, opening / Math.max(1, expected), audienceScore) } : {}) }, rng)), ...(unspent ? { saved: unspent } : {}) };
  }), othersShare(p));
}

/** On opening night: the opening and the scores are in, the rest of the run is still a guess. `ctx`: as things stood going in. */
export function openingOutlook(ctx: SimContext, play: PlaySave, p: Production): Outlook | undefined {
  const r = p.result;
  if (!r) return undefined;
  const base = inputsFor(ctx, play, p), pattern = patternEffect(ctx, p, base.genre, bigName(ctx, base.leadDraw, base.year));
  const x = { ...base, criticScore: r.criticScore, audienceScore: r.audienceScore, ...(pattern ? { pattern } : {}) };
  const rng = new Rng(`${play.saveSeed}:outlook:night:${p.id}`);
  const abroad = opensLater(ctx, p) ? overseasEffect(ctx, r.boxOffice.openingWeekend / Math.max(1, trackingFor(ctx, play, { ...p, result: undefined } as unknown as Production).opening), r.audienceScore) : 1;
  return summary(ctx, play, p.release.year, r.costs.total, Array.from({ length: ctx.cfg.pipeline.outlook.samples }, () => {
    const run = runOf(computeBoxOffice(ctx, x, rng));
    const k = r.boxOffice.openingWeekend / Math.max(1, run.opening);
    return { opening: r.boxOffice.openingWeekend, domestic: run.domestic * k, international: run.international * k * abroad };
  }), othersShare(p));
}

/** What a film in production has cost and will cost, as far as anyone knows. */
export const expectedCost = (p: Production) => p.costs.script + p.costs.production + p.costs.fees - (p.partner?.paid ?? 0) + p.marketing + (p.campaign?.tourSpent ?? 0)
  + (p.contingency ? Math.max(0, p.contingency.used - p.contingency.held) - (p.contingency.refunded ?? 0) : 0);
