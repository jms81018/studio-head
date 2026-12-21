/**
 * Hype choices (step 8c): what the trailer's timing and press tours do to the opening weekend.
 *
 * The rule (owner's): a normal campaign, meaning a standard trailer and no press tour, reproduces the
 * numbers from before this step exactly. So only the choices away from normal earn or cost hype
 * points; 0 points is a multiplier of exactly 1. Star power, story beats, casting against type and
 * the marketing spend already have their own factors in boxoffice.ts and are not counted again.
 */
import type { Actor } from '../model/entities';
import type { GameDate } from '../model/world';
import type { Rng } from '../rng/rng';
import { personStatsAt } from './aging';
import { budgetNeeded, type SimContext } from './quality';
import type { Genre } from '../model/entities';
import { clamp } from './util';

export type TrailerTiming = 'early' | 'standard' | 'late';
export const TRAILER_TIMINGS: readonly TrailerTiming[] = ['early', 'standard', 'late'];

export const hypeEnabled = (ctx: SimContext) => ctx.cfg.hype.enabled;

/** Weeks before the opening that the trailer runs. */
export const trailerWeeksBefore = (ctx: SimContext, timing: TrailerTiming) => ctx.cfg.hype.trailer.weeksBefore[timing];

/**
 * Hype points from the trailer. Early shows the film to everyone: a strong one builds for months, a weak
 * one is found out. Late hides it: good for a weak film, a waste of a strong one. Standard is 0.
 */
export function trailerPoints(ctx: SimContext, timing: TrailerTiming, quality: number): number {
  if (timing === 'standard') return 0;
  const t = ctx.cfg.hype.trailer;
  const strength = clamp((quality - t.par) / 40, -1, 1);
  return round1(t.base + (timing === 'early' ? 1 : -1) * t.swing * strength);
}

export type TourOutcome = 'charm' | 'flat' | 'ego' | 'spoilGood' | 'spoilBad';

export interface TourResult { personId: string; outcome: TourOutcome; points: number }

/**
 * One actor's press tour. Charisma carries it and fame decides how many people watch; a big ego can turn
 * it sour, and someone who can't keep a secret may give the plot away, which hurts or helps.
 */
export function pressTour(ctx: SimContext, actor: Actor, lead: boolean, date: GameDate, rng: Rng): TourResult {
  const t = ctx.cfg.hype.tour;
  const { stats, hidden } = personStatsAt(ctx.cfg, actor, date, ctx.statChanges);
  // Always the same draws, so one roll never shifts another.
  const leak = rng.next(), helps = rng.next(), ego = rng.next();
  const reach = (lead ? 1 : t.supportingShare) * (0.5 + (stats.draw ?? 40) / 100);
  const charm = t.base + t.charisma * ((stats.charisma ?? 50) - 50) / 50;
  let outcome: TourOutcome = charm > 0.5 ? 'charm' : 'flat';
  let points = charm;
  if (leak < t.leakChance * (hidden.leakRisk ?? 50) / 100) {
    outcome = helps < t.leakHelps ? 'spoilGood' : 'spoilBad';
    points += outcome === 'spoilGood' ? t.leakPoints : -t.leakPoints;
  } else if (ego < t.egoChance * (hidden.ego ?? 50) / 100) {
    outcome = 'ego';
    points -= t.egoPoints;
  }
  return { personId: actor.id, outcome, points: round1(points * reach) };
}

/** What sending one person on tour costs, in that year's dollars. */
export const tourCost = (ctx: SimContext, genre: Genre, scope: number, lead: boolean, year: number) =>
  Math.round(ctx.cfg.hype.tour.costShare * (lead ? 1 : ctx.cfg.hype.tour.supportingShare)
    * budgetNeeded(ctx, genre, 1, year) * ctx.cfg.boxOffice.marketingTypicalShare * scope);

/** The opening-weekend multiplier for the campaign's hype points. Exactly 1 at 0 points. */
export function hypeMultiplier(ctx: SimContext, points: number): number {
  const h = ctx.cfg.hype;
  if (!h.enabled || !points) return 1;
  return Math.exp(h.openingWeight * clamp(points, -h.maxPoints, h.maxPoints) / 50);
}

const round1 = (n: number) => Math.round(n * 10) / 10;
