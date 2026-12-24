import type { Actor, Director, Genre } from '../model/entities';
import { slotFor } from '../play/casting';
import { characterSuit, feeScaleFor, feeScaleOf, scriptParts, standingOf, takesRole } from '../sim/parts';
import type { CastSlot, FilmPlan } from '../model/production';
import type { GameDate } from '../model/world';
import type { Rng } from '../rng/rng';
import { ageAt, personStatsAt } from '../sim/aging';
import type { BackgroundFilm } from '../sim/background';
import { scoredBeats, beatAllowed } from '../sim/beats';
import { crowding, normalCrowding, seasonFactor, typicalMarketing } from '../sim/boxoffice';
import type { SimulateFilmInput } from '../sim/film';
import { generatePitch, scriptPrice, type Pitch } from '../sim/pitch';
import { budgetNeeded, castFit, directorExecution, type SimContext } from '../sim/quality';
import { actorFee, directorFee } from '../sim/salary';
import { clamp } from '../sim/util';
import { scheduleFor } from '../play/schedule';

/**
 * Bot players. They make every decision a player makes for one film, seeing only what a
 * player can see: coverage grades (not hidden script quality), visible stats, fees,
 * the release calendar. They never read hidden stats.
 *
 * Used by the balance report to answer "does skill matter?". The same decision rules
 * are a starting point for rival studios planning real slates after version one.
 */
export type BotSkill = 'random' | 'beginner' | 'competent' | 'expert';
export const BOT_SKILLS: readonly BotSkill[] = ['random', 'beginner', 'competent', 'expert'];

export interface BotView {
  ctx: SimContext;
  studioId: string;
  /** Greenlight date. The film's schedule (engine/play/schedule.ts) starts here; it can open once post ends. */
  date: GameDate;
  /** Cash the studio can commit to this film. */
  available: number;
  /** personId → absolute week number until which that person is busy. */
  busyUntil: Map<string, number>;
  /** Rival releases around the possible release dates (weeks may run past 52 or below 1). */
  calendar: (year: number) => BackgroundFilm[];
  /** For the talent-market availability roll. */
  rng: Rng;
  /** Let a skilled bot hold the greenlight up to bots.<skill>.greenlightFlexWeeks so the release window reaches a good season. */
  holdForTiming?: boolean;
}

export interface BotPlan {
  input: SimulateFilmInput;
  /** Weeks after the planning date that the film is greenlit (0 unless the bot held it for timing). */
  greenlightDelay: number;
  pitch: Pitch;
  /** Production + fees + marketing. */
  cost: number;
}

/** Absolute week number, for comparing dates across years. */
export const absWeek = (d: GameDate) => d.year * 52 + (d.week - 1);
export const fromAbsWeek = (n: number): GameDate => ({ year: Math.floor(n / 52), week: (n % 52) + 1 });

function gradeValue(ctx: SimContext, grade: string): number {
  return ctx.cfg.pitch.grades.find(([, g]) => g === grade)?.[0] ?? 0;
}

function available<T extends Actor | Director>(view: BotView, people: Record<string, T>, minAge: number, maxAge: number): T[] {
  const now = absWeek(view.date);
  return Object.values(people).filter((p) => {
    const age = ageAt(p, view.date.year);
    return p.debutYear <= view.date.year && age >= minAge && age <= maxAge && (view.busyUntil.get(p.id) ?? -1) < now
      && !bookedElsewhere(view.ctx, p, view.date, view.rng);
  });
}

/**
 * Talent market (experimental, off unless talentMarket.enabled): in-demand people are often
 * booked by other studios. Stands in for rival slates until those exist.
 */
export function bookedElsewhere(ctx: SimContext, person: Actor | Director, date: GameDate, rng: Rng): boolean {
  const m = ctx.cfg.talentMarket;
  if (!m.enabled) return false;
  const st = personStatsAt(ctx.cfg, person, date, ctx.statChanges).stats;
  const reputation = 'vision' in st
    ? (st.vision! + st.craft! + st.actorDirection!) / 3
    : Math.max(st.draw!, (st.action! + st.comedy! + st.drama! + st.range!) / 4);
  const chance = m.maxBooked * clamp((reputation - m.reputationFrom) / (100 - m.reputationFrom), 0, 1);
  return rng.chance(chance);
}

/** The weeks a film greenlit now could open in: from the end of post, for four months (as in the weekly game). */
export function releaseWindow(ctx: SimContext, script: FilmPlan['script'], date: GameDate): [number, number] {
  const earliest = scheduleFor(ctx, script, absWeek(date)).ready;
  return [earliest, earliest + 16];
}

/**
 * How good a release window is for a bot that tries `k` random weeks in it and keeps the best season:
 * the expected best of k draws (k large ≈ the best week in the window).
 */
export function windowValue(ctx: SimContext, [first, last]: [number, number], k: number): number {
  const v: number[] = [];
  for (let n = first; n <= last; n++) v.push(seasonFactor(ctx, fromAbsWeek(n).week));
  v.sort((a, b) => a - b);
  let e = 0;
  for (let i = 1; i <= v.length; i++) e += v[i - 1]! * (Math.pow(i / v.length, k) - Math.pow((i - 1) / v.length, k));
  return e;
}

/** The greenlight delay (0..flex weeks) whose release window is best for this script; the earliest on a tie. */
export function bestGreenlightDelay(ctx: SimContext, script: FilmPlan['script'], now: number, flex: number, k: number): number {
  let best = 0;
  let bestValue = -Infinity;
  for (let d = 0; d <= flex; d++) {
    const value = windowValue(ctx, releaseWindow(ctx, script, fromAbsWeek(now + d)), k);
    if (value > bestValue + 1e-9) { bestValue = value; best = d; }
  }
  return best;
}

/** Pick the week to release in, from the window after post-production. */
function chooseRelease(view: BotView, skill: BotSkill, script: FilmPlan['script'], rng: Rng): GameDate {
  const [earliest, latest] = releaseWindow(view.ctx, script, view.date);
  if (skill === 'random') return fromAbsWeek(rng.int(earliest, latest));
  const choices = view.ctx.cfg.bots[skill].releaseChoices;
  let best = earliest;
  let bestScore = -Infinity;
  for (let i = 0; i < choices; i++) {
    const n = rng.int(earliest, latest);
    const d = fromAbsWeek(n);
    const season = seasonFactor(view.ctx, d.week);
    let score = season;
    if (skill === 'expert') {
      // Experts read the release calendar and avoid crowded weekends.
      const comps = view.calendar(d.year).map((c) => ({ week: c.record.week, strength: c.strength }));
      const crowd = crowding(view.ctx, comps, d.week);
      const normal = normalCrowding(view.ctx, season) || 1;
      score = season / (1 + view.ctx.cfg.boxOffice.competitionWeight * ((crowd.before + 0.5 * crowd.after) / normal - 1));
    }
    if (score > bestScore) { bestScore = score; best = n; }
  }
  return fromAbsWeek(best);
}

function chooseBeats(view: BotView, skill: BotSkill, genre: Genre, exec: number, rng: Rng): string[] {
  const beats = scoredBeats(view.ctx).filter((b) => !beatAllowed(b, genre.id, false));
  if (skill === 'random') {
    const n = rng.int(0, Math.min(view.ctx.cfg.bots.random.beatsMax, beats.length));
    const pool = [...beats];
    const out: string[] = [];
    for (let i = 0; i < n; i++) out.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]!.id);
    return out;
  }
  const n = view.ctx.cfg.bots[skill].beats;
  const value = (b: (typeof beats)[number]) =>
    skill === 'expert' ? b.quality.base + b.quality.skill * (exec - 60) / 40 + b.hype * 0.3 : b.quality.base + b.hype * 0.2;
  return beats
    .map((b) => ({ id: b.id, v: value(b) }))
    .filter((b) => skill !== 'expert' || b.v > 0)
    .sort((a, b) => b.v - a.v)
    .slice(0, n)
    .map((b) => b.id);
}

/**
 * Plan one film, or return null if the bot passes (nothing worth making, or nothing affordable).
 */
export function planFilm(view: BotView, skill: BotSkill, rng: Rng): BotPlan | null {
  const ctx = view.ctx;
  let date = view.date;
  const cfg = ctx.cfg;
  // Sensible bots never bet more than a share of their cash on one film.
  const budgetCap = skill === 'random' ? view.available : view.available * cfg.bots[skill].maxShareOfCash;

  // 1. Pitch. Every bot only considers scripts it could afford to make (a rough estimate:
  // the budget the script needs, typical marketing and some fees). Random takes the first
  // affordable one; the others read several and keep the best coverage.
  const roughCost = (p: Pitch) => {
    const g = ctx.db.genres[p.script.genre]!;
    return scriptPrice(ctx, p.script, p.coverage, date.year) + budgetNeeded(ctx, g, p.script.scope, date.year) * 1.15 + typicalMarketing(ctx, g, date.year) * p.script.scope;
  };
  // Coverage, minus what the script costs relative to its budget (bots that weigh cost).
  const pitchValue = (p: Pitch) => {
    if (skill === 'random') return 0;
    const g = ctx.db.genres[p.script.genre]!;
    const need = budgetNeeded(ctx, g, p.script.scope, date.year);
    return gradeValue(ctx, p.coverage) - cfg.bots[skill].costWeight * 100 * scriptPrice(ctx, p.script, p.coverage, date.year) / need;
  };
  const seen = skill === 'random' ? 5 : cfg.bots[skill].pitchesSeen;
  let pitch: Pitch | null = null;
  let cheapest: Pitch | null = null; // fallback when nothing fits the bot's own per-film cap
  for (let i = 0; i < seen; i++) {
    const p = generatePitch(ctx, rng);
    const cost = roughCost(p);
    if (cost <= view.available && (!cheapest || cost < roughCost(cheapest))) cheapest = p;
    if (cost > budgetCap) continue;
    if (skill === 'random') { pitch = p; break; }
    if (!pitch || pitchValue(p) > pitchValue(pitch)) pitch = p;
  }
  pitch ??= cheapest;
  if (!pitch) return null;
  if (skill !== 'random' && gradeValue(ctx, pitch.coverage) < gradeValue(ctx, cfg.bots[skill].passBelowGrade)) return null;
  // Timing: a skilled bot can hold the script and greenlight a few weeks later, so the film can open
  // in a good season. Everything from here (people, fees, release) is planned for the greenlight date.
  let greenlightDelay = 0;
  if (view.holdForTiming && skill !== 'random') {
    const b = cfg.bots[skill];
    greenlightDelay = bestGreenlightDelay(ctx, pitch.script, absWeek(date), b.greenlightFlexWeeks, b.releaseChoices);
    if (greenlightDelay > 0) { date = fromAbsWeek(absWeek(date) + greenlightDelay); view = { ...view, date }; }
  }
  const genre = ctx.db.genres[pitch.script.genre]!;
  const estQuality = gradeValue(ctx, pitch.coverage) + 4;
  const needed = budgetNeeded(ctx, genre, pitch.script.scope, date.year);

  // 2. Budget (needed now to weigh fees against it).
  let budget: number;
  if (skill === 'random') budget = needed * rng.range(cfg.bots.random.budgetMin, cfg.bots.random.budgetMax);
  else if (skill === 'expert' && genre.spectacle >= 0.6 && estQuality >= 60) budget = needed * cfg.bots.expert.spectacleBudget;
  else budget = needed * cfg.bots[skill].budget;
  budget = Math.round(budget);

  const stub: FilmPlan = { script: pitch.script, studioId: view.studioId, directorId: '', cast: [], budget, shootDate: date };

  // 3. Director.
  const directors = available(view, ctx.db.directors, 25, 82);
  if (!directors.length) return null;
  let director: Director;
  if (skill === 'random') director = rng.pick(directors);
  else {
    const b = cfg.bots[skill];
    const score = (d: Director) => directorExecution(ctx, d, genre, stub) - b.costWeight * 100 * directorFee(ctx, d, date) / budget;
    director = directors.reduce((best, d) => (score(d) > score(best) ? d : best));
  }
  stub.directorId = director.id;

  // 4. Cast.
  const parts = scriptParts(ctx, pitch.script).filter((p) => !p.optional);
  const roles = parts.map((p) => p.role);
  let actors = available(view, ctx.db.actors, 8, 90);
  if (actors.length < roles.length) return null;
  const big = (a: Actor) => (cfg.casting.bigNames.enabled ? standingOf(ctx, actorFee(ctx, a, 'lead', date), date.year) : 0);
  const cast: CastSlot[] = [];
  for (const part of parts) {
    const role = part.role;
    const willing = role === 'ensemble' ? actors.filter((a) => takesRole(ctx, personStatsAt(cfg, a, date, ctx.statChanges).stats.draw!, role, big(a))) : actors;
    if (!willing.length) return null;
    let pick: Actor;
    if (skill === 'random') pick = rng.pick(willing);
    else {
      const b = cfg.bots[skill];
      const starPart = role === 'lead' || role === 'voice' ? b.drawWeight : role === 'co_lead' ? b.drawWeight * 0.5 : b.drawWeight * 0.2;
      const score = (a: Actor) => {
        const draw = personStatsAt(cfg, a, date, ctx.statChanges).stats.draw!;
        return castFit(ctx, a, genre, stub) + (cfg.casting.characterFit.enabled ? characterSuit(ctx, a, part.character, date.year).points : 0) + starPart * (draw - 50) - b.costWeight * 100 * actorFee(ctx, a, role, date, feeScaleFor(ctx, role, roles, draw, big(a))) / budget;
      };
      pick = willing.reduce((best, a) => (score(a) > score(best) ? a : best));
    }
    cast.push(slotFor(part, pick.id));
    actors = actors.filter((a) => a.id !== pick.id);
  }

  // 5. Marketing and release.
  const typical = typicalMarketing(ctx, genre, date.year) * pitch.script.scope;
  let marketing: number;
  if (skill === 'random') marketing = typical * rng.range(cfg.bots.random.marketingMin, cfg.bots.random.marketingMax);
  else if (skill === 'expert') {
    const e = cfg.bots.expert;
    marketing = typical * e.marketing * clamp(1 + e.marketingQualityScale * (estQuality - 55) / 50, 0.5, 1.6);
  } else marketing = typical * cfg.bots.competent.marketing;
  marketing = Math.round(marketing);
  const releaseDate = chooseRelease(view, skill, pitch.script, rng);

  const plan: FilmPlan = { ...stub, cast };
  const fees = cast.reduce((s, c) => s + actorFee(ctx, ctx.db.actors[c.personId]!, c.role, date, feeScaleOf(ctx, ctx.db.actors[c.personId], c.role, roles, date)), 0) + directorFee(ctx, director, date);
  const scriptCost = scriptPrice(ctx, pitch.script, pitch.coverage, date.year);
  const cost = scriptCost + budget + fees + marketing;
  if (cost > view.available) return null;

  const exec = directorExecution(ctx, director, genre, stub);
  const beatIds = chooseBeats(view, skill, genre, exec, rng);
  return { input: { plan, beatIds, release: { date: releaseDate, marketing }, scriptCost }, greenlightDelay, pitch, cost };
}
