import type { BalanceConfig } from '../config';
import { parseId } from '../model/common';
import type { Actor, Director, Genre } from '../model/entities';
import type { Database } from '../model/pack';
import type { CastSlot, FilmPlan } from '../model/production';
import type { Rng } from '../rng/rng';
import { personStatsAt, type StatChangeIndex } from './aging';
import { convertMoney } from './economy';

/** What the simulation needs to read besides the plan itself. */
export interface SimContext {
  cfg: BalanceConfig;
  db: Database;
  /** Pack id → currencyYear (from LoadResult). */
  currencyYears: Record<string, number>;
  statChanges?: StatChangeIndex;
}

export interface PerformanceResult {
  personId: string;
  role: CastSlot['role'];
  /** How well the actor's current stats fit this genre (0–100). */
  fit: number;
  /** Fit after the director's handling and the actor's own consistency roll. */
  performance: number;
}

/**
 * Every step of the quality calculation, kept so the UI can explain results
 * ("the script was strong but the direction let it down") and tests can check each part.
 */
export interface QualityBreakdown {
  script: number;
  directorExecution: number;
  /** Script moved toward the director's execution. */
  story: number;
  castScore: number;
  castEffect: number;
  performances: PerformanceResult[];
  budgetNeeded: number;
  budgetRatio: number;
  budgetEffect: number;
  noise: number;
  event: 'magic' | 'troubled' | null;
  eventEffect: number;
  /** Production risk 0–1 (ego vs professionalism of director and leads). */
  risk: number;
  /** Final quality, 1–100. */
  quality: number;
}

/** Budget a script needs, in the shooting year's dollars. */
export function budgetNeeded(ctx: SimContext, genre: Genre, scope: number, year: number): number {
  const pack = parseId(genre.id)?.pack ?? 'base';
  const fromYear = ctx.currencyYears[pack] ?? ctx.cfg.economy.baseYear;
  return convertMoney(ctx.cfg, genre.typicalBudget, fromYear, year, 'productionCost') * scope;
}

/** Director execution, 0–100, before the per-film consistency roll. */
export function directorExecution(ctx: SimContext, director: Director, genre: Genre, plan: FilmPlan): number {
  const q = ctx.cfg.quality.director;
  const s = personStatsAt(ctx.cfg, director, plan.shootDate, ctx.statChanges).stats;
  const w = q.weights;
  const base = (s.craft! * w.craft + s.vision! * w.vision + s.actorDirection! * w.actorDirection) / (w.craft + w.vision + w.actorDirection);
  return clamp(base + (director.genres[genre.id] ?? 0) * q.genreAffinityPoints, 0, 100);
}

/** How well an actor fits a genre right now, 0–100 (before direction and consistency). */
export function castFit(ctx: SimContext, actor: Actor, genre: Genre, plan: FilmPlan): number {
  const s = personStatsAt(ctx.cfg, actor, plan.shootDate, ctx.statChanges).stats;
  const w = genre.castWeights;
  const total = w.action + w.comedy + w.drama + w.charisma + w.range || 1;
  const fit = (s.action! * w.action + s.comedy! * w.comedy + s.drama! * w.drama + s.charisma! * w.charisma + s.range! * w.range) / total;
  return clamp(fit + (actor.genres[genre.id] ?? 0) * ctx.cfg.quality.cast.genreAffinityPoints, 0, 100);
}

/** 0–1: the worst ego-versus-professionalism score among the director and leads. */
export function productionRisk(ctx: SimContext, plan: FilmPlan): number {
  const people: (Actor | Director)[] = [];
  const d = ctx.db.directors[plan.directorId];
  if (d) people.push(d);
  for (const c of plan.cast) if (c.role === 'lead' && ctx.db.actors[c.personId]) people.push(ctx.db.actors[c.personId]!);
  let worst = 0;
  for (const p of people) {
    const h = personStatsAt(ctx.cfg, p, plan.shootDate, ctx.statChanges).hidden;
    worst = Math.max(worst, clamp((h.ego! + (100 - h.professionalism!)) / 200, 0, 1));
  }
  return worst;
}

/**
 * Build a film's quality from script, director, cast and budget.
 * See docs/quality-model.md for the plain-English explanation.
 */
export function computeQuality(ctx: SimContext, plan: FilmPlan, rng: Rng): QualityBreakdown {
  const q = ctx.cfg.quality;
  const genre = ctx.db.genres[plan.script.genre];
  if (!genre) throw new Error(`unknown genre ${plan.script.genre}`);
  const director = ctx.db.directors[plan.directorId];
  if (!director) throw new Error(`unknown director ${plan.directorId}`);
  const year = plan.shootDate.year;

  // 1. Director execution, with a consistency roll.
  const dHidden = personStatsAt(ctx.cfg, director, plan.shootDate, ctx.statChanges).hidden;
  const dSd = q.director.inconsistencySd * (100 - dHidden.consistency!) / 100;
  const exec = clamp(directorExecution(ctx, director, genre, plan) + rng.normal(0, dSd), 0, 100);

  // 2. Story: the script moves toward the director's level.
  const script = plan.script.quality;
  const gap = exec - script;
  const story = script + gap * (gap >= 0 ? q.director.liftShare : q.director.dragShare);

  // 3. Cast performances.
  const dStats = personStatsAt(ctx.cfg, director, plan.shootDate, ctx.statChanges).stats;
  const handling = 1 + q.cast.directorInfluence * (dStats.actorDirection! - 50) / 50;
  const performances: PerformanceResult[] = [];
  let wSum = 0;
  let pSum = 0;
  for (const slot of plan.cast) {
    const actor = ctx.db.actors[slot.personId];
    if (!actor) continue;
    const fit = castFit(ctx, actor, genre, plan);
    const aHidden = personStatsAt(ctx.cfg, actor, plan.shootDate, ctx.statChanges).hidden;
    const sd = q.cast.inconsistencySd * (100 - aHidden.consistency!) / 100;
    const performance = clamp(fit * handling + rng.normal(0, sd), 0, 100);
    performances.push({ personId: actor.id, role: slot.role, fit, performance });
    const w = q.cast.roleWeights[slot.role];
    wSum += w;
    pSum += performance * w;
  }
  const castScore = wSum > 0 ? pSum / wSum : q.cast.neutral;
  let castEffect = (castScore - q.cast.neutral) * q.cast.impact;
  if (castEffect > 0) castEffect *= Math.min(1, story / q.cast.storyGate);

  // 4. Budget.
  const needed = budgetNeeded(ctx, genre, plan.script.scope, year);
  const ratio = needed > 0 ? plan.budget / needed : 1;
  let budgetEffect = 0;
  if (ratio < 1) budgetEffect = -(1 - ratio) * q.budget.underfundPenalty * (q.budget.spectacleBase + genre.spectacle);
  else budgetEffect = q.budget.overfundBonus * genre.spectacle * Math.log2(Math.min(ratio, q.budget.overfundCap));

  // 5. Everything else: noise and rare events.
  const noise = rng.normal(0, q.noiseSd);
  const risk = productionRisk(ctx, plan);
  let event: QualityBreakdown['event'] = null;
  let eventEffect = 0;
  const roll = rng.next();
  const troubledChance = q.events.troubledBaseChance + q.events.troubledRiskChance * risk * risk;
  if (roll < troubledChance) {
    event = 'troubled';
    eventEffect = -q.events.troubledPenalty;
  } else if (roll < troubledChance + q.events.magicChance) {
    event = 'magic';
    eventEffect = q.events.magicBonus;
  }

  const quality = Math.round(clamp(story + castEffect + budgetEffect + noise + eventEffect, 1, 100));
  return {
    script, directorExecution: exec, story, castScore, castEffect, performances,
    budgetNeeded: needed, budgetRatio: ratio, budgetEffect, noise, event, eventEffect, risk, quality,
  };
}

function clamp(v: number, lo: number, hi: number) {
  return v < lo ? lo : v > hi ? hi : v;
}
