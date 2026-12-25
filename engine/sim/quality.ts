import type { Prep } from '../model/production';
import { prepEffect } from './prep';
import type { BalanceConfig } from '../config';
import { parseId } from '../model/common';
import type { Actor, Director, Genre } from '../model/entities';
import type { Database, UniverseRules } from '../model/pack';
import type { CastSlot, FilmLength, FilmPlan } from '../model/production';
import type { Rng } from '../rng/rng';
import { personStatsAt, type StatChangeIndex } from './aging';
import { convertMoney } from './economy';
import { characterSuit, slotCharacter } from './parts';
import { lengthCost } from './length';

/** What the simulation needs to read besides the plan itself. */
export interface SimContext {
  cfg: BalanceConfig;
  db: Database;
  /** Pack id → currencyYear (from LoadResult). */
  currencyYears: Record<string, number>;
  statChanges?: StatChangeIndex;
  /** Set when a replacement universe is loaded (world/universe.ts). */
  universe?: UniverseRules;
  /** personId → a lead's fee agreed in a deal, in place of the market's (play/contracts.ts). */
  deals?: Readonly<Record<string, number>>;
  /** personId → times their fee, for people signed to another studio. */
  loans?: Readonly<Record<string, number>>;
  /** The years the pack itself plans, when a save's own decisions are laid over it (world/whatif.ts). */
  planYears?: ReadonlySet<number>;
}

export interface PerformanceResult {
  personId: string;
  role: CastSlot['role'];
  /** How well the actor's current stats fit this genre (0–100). */
  fit: number;
  /** Fit after the director's handling and the actor's own consistency roll. */
  performance: number;
  /** Quality points this performance is worth before role-group weighting (asymmetric). */
  contribution: number;
  /** Fit was below the against-type threshold for a real role. */
  againstType: boolean;
  /** An against-type gamble that paid off. Critics and fans notice. */
  inspired: boolean;
  /** Hidden match with the part, in quality points, when the rule is on. */
  match?: number;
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
  /** The choices made before the shoot, when any were. */
  prep?: Prep;
  noise: number;
  /** What the hidden matches were worth, when the rule is on. */
  matchEffect?: number;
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

/** What this script needs for production: the usual money for its size, unless its reported budget says otherwise. */
export const scriptNeeds = (ctx: SimContext, genre: Genre, script: { scope: number; needShare?: number | undefined; length?: FilmLength | undefined }, year: number): number =>
  budgetNeeded(ctx, genre, script.scope, year) * (script.needShare ?? 1) * lengthCost(ctx, script);

/** Director execution, 0–100, before the per-film consistency roll. */
export function directorExecution(ctx: SimContext, director: Director, genre: Genre, plan: FilmPlan): number {
  const q = ctx.cfg.quality.director;
  const s = personStatsAt(ctx.cfg, director, plan.shootDate, ctx.statChanges).stats;
  const w = q.weights;
  const base = (s.craft! * w.craft + s.vision! * w.vision + s.actorDirection! * w.actorDirection) / (w.craft + w.vision + w.actorDirection);
  return clamp(base + (director.genres[genre.id] ?? 0) * q.genreAffinityPoints, 0, 100);
}

/** How well an actor fits a genre right now, 0–100 (before direction and consistency). */
export function castFit(ctx: SimContext, actor: Actor, genre: Genre, plan: Partial<FilmPlan> & Pick<FilmPlan, 'shootDate'>): number {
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
/** Live production's outcome (engine/play/incidents.ts), used in place of the troubled/lightning roll. */
export interface ProductionOutcome { event: 'magic' | 'troubled' | null; effect: number }

export function computeQuality(ctx: SimContext, plan: FilmPlan, rng: Rng, production?: ProductionOutcome): QualityBreakdown {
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

  // 3. Cast performances, scored per actor (bad performances hurt more than good ones help).
  const c = q.cast;
  const c0 = ctx.cfg.casting;
  const dStats = personStatsAt(ctx.cfg, director, plan.shootDate, ctx.statChanges).stats;
  const handling = 1 + c.directorInfluence * (dStats.actorDirection! - 50) / 50;
  const prep = prepEffect(ctx, plan.prep);
  const performances: PerformanceResult[] = [];
  const groups: Partial<Record<CastSlot['role'], number[]>> = {};
  for (const slot of plan.cast) {
    const actor = ctx.db.actors[slot.personId];
    if (!actor) continue;
    const ch = c0.characterFit.enabled ? slotCharacter(ctx, plan.script, slot) : undefined;
    const fit = clamp(castFit(ctx, actor, genre, plan) + (ch ? characterSuit(ctx, actor, ch, year).points : 0), 0, 100);
    const now = personStatsAt(ctx.cfg, actor, plan.shootDate, ctx.statChanges);
    const sd = c.inconsistencySd * (1 - prep.steadier) * (100 - now.hidden.consistency!) / 100;
    let performance = fit * handling + rng.normal(0, sd);
    const againstType = slot.role !== 'cameo' && slot.role !== 'ensemble' && fit < c.againstType.fitBelow;
    let inspired = false;
    if (againstType) {
      const at = c.againstType;
      const chance = clamp(at.baseChance + at.rangeBonus * (now.stats.range! - 50) / 50, 0, at.maxChance) + prep.gamble;
      if (rng.next() < chance) {
        inspired = true;
        performance = Math.max(performance, c.neutral + at.inspiredLift);
      } else {
        performance += rng.normal(-at.penalty, at.sd);
      }
    }
    performance = clamp(performance, 0, 100);
    const delta = performance - c.neutral;
    const contribution = delta * (delta >= 0 ? c.impactAbove : c.impactBelow);
    performances.push({ personId: actor.id, role: slot.role, fit, performance, contribution, againstType, inspired, ...(plan.match?.[actor.id] !== undefined ? { match: plan.match[actor.id]! } : {}) });
    (groups[slot.role] ??= []).push(contribution);
  }
  // Weighted average over the role groups present (a lone lead counts fully).
  let castEffect = 0;
  let groupWeightSum = 0;
  for (const [role, list] of Object.entries(groups) as [CastSlot['role'], number[]][]) {
    castEffect += c.groupWeights[role] * (list.reduce((x, y) => x + y, 0) / list.length);
    groupWeightSum += c.groupWeights[role];
  }
  if (groupWeightSum > 0) castEffect /= groupWeightSum;
  if (castEffect > 0) castEffect *= Math.min(1, story / c.storyGate);
  castEffect = Math.max(castEffect, -c.maxPenalty);
  const castScore = performances.length
    ? performances.reduce((x, p) => x + p.performance * c.groupWeights[p.role], 0) / performances.reduce((x, p) => x + c.groupWeights[p.role], 0)
    : c.neutral;

  // 4. Budget.
  const needed = scriptNeeds(ctx, genre, plan.script, year);
  const ratio = needed > 0 ? plan.budget / needed : 1;
  let budgetEffect = 0;
  if (ratio < 1) budgetEffect = -(1 - ratio) * q.budget.underfundPenalty * (q.budget.spectacleBase + genre.spectacle);
  else budgetEffect = q.budget.overfundBonus * genre.spectacle * Math.log2(Math.min(ratio, q.budget.overfundCap));

  // 5. Everything else: noise and rare events.
  let noise = rng.normal(0, q.noiseSd);
  // The hidden match takes the place of part of this luck: weighed like the cast, with the luck cut so the overall spread is unchanged.
  let matchEffect = 0;
  if (plan.match && groupWeightSum > 0) {
    let share = 0;
    for (const role of Object.keys(groups) as CastSlot['role'][]) {
      const list = plan.cast.filter((x) => x.role === role && ctx.db.actors[x.personId]);
      matchEffect += c.groupWeights[role] * (list.reduce((s, x) => s + (plan.match![x.personId] ?? 0), 0) / list.length);
      share += (c.groupWeights[role] ** 2 * list.filter((x) => plan.match![x.personId] !== undefined).length) / list.length ** 2;
    }
    matchEffect /= groupWeightSum;
    const sd = c0.match.sd * Math.sqrt(share) / groupWeightSum;
    noise *= Math.sqrt(Math.max(0, 1 - (sd / q.noiseSd) ** 2));
  }
  const risk = productionRisk(ctx, plan);
  let event: QualityBreakdown['event'] = null;
  let eventEffect = 0;
  const roll = rng.next(); // drawn even when live production decides, so the rest of the film's stream is unchanged
  const troubledChance = q.events.troubledBaseChance + q.events.troubledRiskChance * risk * risk;
  if (production) {
    event = production.event;
    eventEffect = production.effect;
  } else if (roll < troubledChance) {
    event = 'troubled';
    eventEffect = -q.events.troubledPenalty;
  } else if (roll < troubledChance + q.events.magicChance) {
    event = 'magic';
    eventEffect = q.events.magicBonus;
  }

  const quality = Math.round(clamp(story + castEffect + matchEffect + budgetEffect + noise + eventEffect + prep.quality, 1, 100));
  return {
    script, directorExecution: exec, story, castScore, castEffect, performances,
    budgetNeeded: needed, budgetRatio: ratio, budgetEffect, ...(plan.prep ? { prep: plan.prep } : {}), noise, ...(plan.match ? { matchEffect } : {}), event, eventEffect, risk, quality,
  };
}

function clamp(v: number, lo: number, hi: number) {
  return v < lo ? lo : v > hi ? hi : v;
}
