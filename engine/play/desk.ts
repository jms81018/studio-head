import type { TrailerTiming } from '../sim/hype';
import type { ContentChoice } from '../sim/ratings';
/**
 * The film desk: everything a player needs to make one film, as pure functions over a small
 * play save. The UI only renders what these return and stores the save; no game logic lives in it.
 *
 * This is the step-5 slice of the game. The weekly calendar, inbox and full saves (step 6) will
 * wrap this; the save shape here is the part of the real save that a single film touches.
 */
import type { Actor, Director, Genre, Studio } from '../model/entities';
import type { CastSlot, FilmPlan, Script } from '../model/production';
import type { DiscoveredStats, GameDate, KnownRange, StatChange } from '../model/world';
import { absWeek, fromAbsWeek } from '../ai/bots';
import { ageAt, indexStatChanges, isWorking, personStatsAt } from '../sim/aging';
import { beatAllowed } from '../sim/beats';
import { crowding, normalCrowding, seasonFactor, typicalMarketing } from '../sim/boxoffice';
import { generateBackgroundSlate, type BackgroundFilm } from '../sim/background';
import { knownRange } from '../sim/discovery';
import { convertMoney } from '../sim/economy';
import { simulateFilm, type FilmResult } from '../sim/film';
import { generatePitch, scriptPrice, titleWords, type Pitch } from '../sim/pitch';
import { budgetNeeded, castFit, directorExecution, type SimContext } from '../sim/quality';
import { actorFee, directorFee } from '../sim/salary';
import { Rng } from '../rng/rng';

import type { Booking, MadeFilm, PitchOffer, PlaySave } from './state';
import { actorsFreeAt, scheduleFor } from './schedule';
import { difficultyConfig, difficultyOf } from './difficulty';
import { focusActive, pickSubmissionGenre, studioFocus } from './scripts';

export function newPlaySave(ctx: SimContext, studioId: string, startYear: number, saveSeed: string): PlaySave {
  const studio = ctx.db.studios[studioId];
  if (!studio) throw new Error(`unknown studio ${studioId}`);
  const fromYear = ctx.currencyYears[studioId.split(':')[0]!] ?? ctx.cfg.economy.baseYear;
  return {
    saveSeed, studioId, startYear,
    date: { year: startYear, week: 10 },
    cash: Math.round(convertMoney(ctx.cfg, studio.cash, fromYear, startYear, 'productionCost')),
    statChanges: [], discovered: {}, films: [], pitchCounter: 0,
    slate: [], bookings: [], flows: [], inbox: [], desk: { offers: [], arrived: { year: startYear, week: 10 } }, development: [], ledger: [], nextId: 1,
  };
}

/** The engine context with this save's permanent stat changes applied. */
export function playContext(base: SimContext, save: PlaySave): SimContext {
  return { ...base, cfg: difficultyConfig(base.cfg, difficultyOf(base.cfg, save.settings)), statChanges: indexStatChanges(save.statChanges) };
}

export const releaseLeadWeeks = (ctx: SimContext) => ctx.cfg.studioSim.leadTimeWeeks;

// ─── Pitches ────────────────────────────────────────────────────────────────

/** How much better (or worse) the scripts that reach this studio are: prestige draws good writers. */
export function deskQualityShift(ctx: SimContext, save: PlaySave): number {
  const studio = ctx.db.studios[save.studioId];
  return studio ? ctx.cfg.pitch.desk.prestigeShift * (studio.prestige - 50) / 50 : 0;
}

export function offerPitches(ctx: SimContext, save: PlaySave, n = ctx.cfg.pitch.desk.size): { offers: PitchOffer[]; save: PlaySave } {
  const rng = new Rng(`${save.saveSeed}:pitch:${save.pitchCounter}`);
  const desk = ctx.cfg.pitch.desk;
  const shift = deskQualityShift(ctx, save);
  const offer = (pitch: Pitch): PitchOffer => {
    const genre = ctx.db.genres[pitch.script.genre]!;
    return { pitch, price: scriptPrice(ctx, pitch.script, pitch.coverage, save.date.year), budgetNeeded: Math.round(budgetNeeded(ctx, genre, pitch.script.scope, save.date.year)) };
  };
  const offers: PitchOffer[] = [];
  const seenGenres = new Set<string>();
  // Titles on one desk share no words with each other or with the studio's recent films.
  const avoidWords = new Set([...save.slate.map((p) => p.pitch.script.title), ...save.films.slice(-12).map((f) => f.title)].flatMap(titleWords));
  // Submissions follow the studio's focus (genre only; quality is drawn as always).
  const focus = studioFocus(ctx, save);
  const active = focusActive(ctx, focus);
  // A desk of pitches should offer variety: at most one per genre, unless a hard focus has fewer genres than the desk has places.
  const perGenre = active && focus.hard ? Math.ceil(n / Object.keys(focus.weights).length) : 1;
  const seen = new Map<string, number>();
  // Under a hard focus the desk is always filled: after the usual tries, any focus genre will do.
  const tries = active && focus.hard ? n * 8 : n * 4;
  for (let i = 0; offers.length < n && i < tries; i++) {
    const pitch = generatePitch(ctx, rng, pickSubmissionGenre(ctx, focus, rng), { qualityShift: shift, avoidWords });
    if ((seen.get(pitch.script.genre) ?? 0) >= (i < n * 4 ? perGenre : n)) continue;
    seen.set(pitch.script.genre, (seen.get(pitch.script.genre) ?? 0) + 1);
    seenGenres.add(pitch.script.genre);
    offers.push(offer(pitch));
  }
  // Most desks have at least one script worth making. Which one it is stays hidden: coverage is still only a hint.
  if (offers.length && !offers.some((o) => o.pitch.script.quality >= desk.decentQuality) && rng.chance(desk.decentChance)) {
    const worst = offers.reduce((w, o, i) => (o.pitch.script.quality < offers[w]!.pitch.script.quality ? i : w), 0);
    offers[worst] = offer(generatePitch(ctx, rng, offers[worst]!.pitch.script.genre, { qualityShift: shift, minQuality: desk.decentQuality, avoidWords }));
  }
  return { offers, save: { ...save, pitchCounter: save.pitchCounter + 1 } };
}

// ─── People ─────────────────────────────────────────────────────────────────

/** The booking that keeps someone from starting a job over [from, to), if any. */
export function bookingClash(play: PlaySave, personId: string, from: number, to: number): Booking | undefined {
  return play.bookings.find((b) => b.personId === personId && b.from < to && b.to > from);
}

/** Who can't take a job starting this week, and why: personId → the booking in the way. */
export function unavailable(ctx: SimContext, play: PlaySave, to = absWeek(play.date) + ctx.cfg.studioSim.personBusyWeeks): Map<string, Booking> {
  const now = absWeek(play.date);
  const out = new Map<string, Booking>();
  for (const b of play.bookings) if (b.from < to && b.to > now && !out.has(b.personId)) out.set(b.personId, b);
  return out;
}


/** A plan with only the script and date filled in, for scoring people before the cast exists. */
export function draftPlan(save: PlaySave, pitch: Pitch, budget: number): FilmPlan {
  return { script: pitch.script, studioId: save.studioId, directorId: '', cast: [], budget, shootDate: save.date };
}

const HIDDEN = ['consistency', 'ego', 'leakRisk', 'professionalism'] as const;

/** What the player knows about someone's hidden stats: ranges, never the true numbers. */
export function hiddenRanges(ctx: SimContext, save: PlaySave, person: Actor | Director): Record<string, KnownRange> {
  const h = personStatsAt(ctx.cfg, person, save.date, ctx.statChanges).hidden;
  const out: Record<string, KnownRange> = {};
  for (const k of HIDDEN) if (h[k] !== undefined) out[k] = knownRange(ctx.cfg, save.discovered, save.saveSeed, person.id, k, h[k]!);
  return out;
}

export interface DirectorOption {
  director: Director;
  age: number;
  /** How well they'd handle this script, 0–100 (visible stats and genre experience). */
  execution: number;
  fee: number;
  stats: Record<string, number>;
  hidden: Record<string, KnownRange>;
  /** Booked on another film through the shoot, so they can't take this one. */
  busy?: Booking;
}

export function directorOptions(ctx: SimContext, save: PlaySave, plan: FilmPlan): DirectorOption[] {
  const genre = ctx.db.genres[plan.script.genre]!;
  const busy = unavailable(ctx, save, scheduleFor(ctx, plan.script, absWeek(save.date)).ready);
  return Object.values(ctx.db.directors)
    .filter((d) => isWorking(ctx.cfg, d, save.date.year, 0))
    .map((d) => ({
      director: d, age: ageAt(d, save.date.year),
      execution: Math.round(directorExecution(ctx, d, genre, plan)),
      fee: directorFee(ctx, d, save.date),
      stats: personStatsAt(ctx.cfg, d, save.date, ctx.statChanges).stats as Record<string, number>,
      hidden: hiddenRanges(ctx, save, d),
      ...(busy.has(d.id) ? { busy: busy.get(d.id)! } : {}),
    }))
    .sort((a, b) => b.execution - a.execution);
}

/** The roles a film of this genre casts. */
export function castRoles(genre: Genre): CastSlot['role'][] {
  return genre.id.endsWith('.animation') ? ['voice', 'voice', 'supporting'] : ['lead', 'supporting', 'supporting'];
}

export interface ActorOption {
  actor: Actor;
  age: number;
  /** How well they suit this genre right now, 0–100. */
  fit: number;
  /** What they'd ask for each role. */
  fees: Record<CastSlot['role'], number>;
  stats: Record<string, number>;
  hidden: Record<string, KnownRange>;
  busy?: Booking;
}

export function actorOptions(ctx: SimContext, save: PlaySave, plan: FilmPlan): ActorOption[] {
  const genre = ctx.db.genres[plan.script.genre]!;
  const now = absWeek(save.date);
  const busy = unavailable(ctx, save, actorsFreeAt(ctx, scheduleFor(ctx, plan.script, now), now));
  return Object.values(ctx.db.actors)
    .filter((a) => isWorking(ctx.cfg, a, save.date.year, 8))
    .map((a) => ({
      actor: a, age: ageAt(a, save.date.year),
      fit: Math.round(castFit(ctx, a, genre, plan)),
      fees: {
        lead: actorFee(ctx, a, 'lead', save.date), voice: actorFee(ctx, a, 'voice', save.date),
        supporting: actorFee(ctx, a, 'supporting', save.date), cameo: actorFee(ctx, a, 'cameo', save.date),
      },
      stats: personStatsAt(ctx.cfg, a, save.date, ctx.statChanges).stats as Record<string, number>,
      hidden: hiddenRanges(ctx, save, a),
      ...(busy.has(a.id) ? { busy: busy.get(a.id)! } : {}),
    }))
    .sort((a, b) => b.fit - a.fit);
}

// ─── Beats, marketing, release ──────────────────────────────────────────────

export function beatOptions(ctx: SimContext, genreId: string) {
  return Object.values(ctx.db.story_beats).map((b) => ({ beat: b, blocked: beatAllowed(b, genreId, false) }));
}

/** Rival releases for a year. Fixed per save, so the calendar the player reads is the one they face. */
const slateCache = new WeakMap<object, Map<string, BackgroundFilm[]>>();

export function rivalSlate(ctx: SimContext, save: PlaySave, year: number): BackgroundFilm[] {
  // Pure for a given content database, seed, studio and year, so it is cached per database.
  let byKey = slateCache.get(ctx.db);
  if (!byKey) slateCache.set(ctx.db, (byKey = new Map()));
  const key = `${save.saveSeed}|${save.studioId}|${year}|${ctx.cfg.boxOffice.releasesPerWeek}`;
  let slate = byKey.get(key);
  if (!slate) {
    slate = generateBackgroundSlate(ctx, new Rng(`${save.saveSeed}:slate:${year}`), { year, fromWeek: 1, toWeek: 52, excludeStudioId: save.studioId });
    byKey.set(key, slate);
  }
  return slate;
}

export interface ReleaseWeek {
  date: GameDate;
  season: number;
  /** Rival releases that week. */
  rivals: BackgroundFilm[];
  /** 1 = a normal weekend for the season; above 1 is more crowded. */
  crowding: number;
}

export function competitorsAround(ctx: SimContext, save: PlaySave, date: GameDate): BackgroundFilm[] {
  const n = absWeek(date);
  const out: BackgroundFilm[] = [];
  for (const y of [date.year - 1, date.year, date.year + 1]) {
    for (const f of rivalSlate(ctx, save, y)) {
      const d = absWeek({ year: y, week: f.record.week });
      if (Math.abs(d - n) <= 3) out.push({ ...f, record: { ...f.record, week: date.week + (d - n) } });
    }
  }
  return out;
}

/** The weeks this film could open in: from the week its post-production would end, for four months. */
export function releaseWeeks(ctx: SimContext, save: PlaySave, script?: Pick<Script, 'genre' | 'scope'>): ReleaseWeek[] {
  const first = script ? scheduleFor(ctx, script, absWeek(save.date)).ready : absWeek(save.date) + releaseLeadWeeks(ctx) - 4;
  return rivalWeeks(ctx, save, first, 18);
}

/** `count` weekends from absolute week `first`: season, rival releases, how crowded. */
export function rivalWeeks(ctx: SimContext, save: PlaySave, first: number, count: number): ReleaseWeek[] {
  const out: ReleaseWeek[] = [];
  for (let n = first; n < first + count; n++) {
    const date = fromAbsWeek(n);
    const comps = competitorsAround(ctx, save, date);
    const season = seasonFactor(ctx, date.week);
    const c = crowding(ctx, comps.map((f) => ({ week: f.record.week, strength: f.strength })), date.week);
    out.push({ date, season, rivals: comps.filter((f) => f.record.week === date.week), crowding: (c.before + 0.5 * c.after) / (normalCrowding(ctx, season) || 1) });
  }
  return out;
}

export function suggestedMarketing(ctx: SimContext, genre: Genre, scope: number, year: number): number {
  return Math.round(typicalMarketing(ctx, genre, year) * scope);
}

// ─── Greenlight and release ─────────────────────────────────────────────────

export interface FilmChoices {
  pitch: Pitch;
  directorId: string;
  cast: CastSlot[];
  budget: number;
  beatIds: string[];
  marketing: number;
  release: GameDate;
  /** Content levels (step 8b); omitted = the genre's usual content. */
  content?: ContentChoice;
  /** When the trailer runs (step 8c); omitted = standard. */
  trailer?: TrailerTiming;
}

export function filmCost(ctx: SimContext, save: PlaySave, c: Pick<FilmChoices, 'pitch' | 'directorId' | 'cast' | 'budget' | 'marketing'>): number {
  const script = scriptPrice(ctx, c.pitch.script, c.pitch.coverage, save.date.year);
  const d = ctx.db.directors[c.directorId];
  const fees = c.cast.reduce((s, x) => s + actorFee(ctx, ctx.db.actors[x.personId]!, x.role, save.date), 0) + (d ? directorFee(ctx, d, save.date) : 0);
  return script + c.budget + fees + c.marketing;
}

/** Make the film and fold the results into the save: cash, stat changes, what was learned, the record. */
export function makeFilm(base: SimContext, save: PlaySave, c: FilmChoices): { result: FilmResult; save: PlaySave } {
  const ctx = playContext(base, save);
  const plan: FilmPlan = { script: c.pitch.script, studioId: save.studioId, directorId: c.directorId, cast: c.cast, budget: c.budget, shootDate: save.date };
  const rng = new Rng(`${save.saveSeed}:film:${save.films.length}`);
  const result = simulateFilm(ctx, {
    plan, beatIds: c.beatIds, release: { date: c.release, marketing: c.marketing }, ...(c.content ? { content: c.content } : {}),
    saveSeed: save.saveSeed, discovered: save.discovered,
    scriptCost: scriptPrice(ctx, c.pitch.script, c.pitch.coverage, save.date.year),
    competitors: competitorsAround(ctx, save, c.release),
  }, rng);

  const discovered: DiscoveredStats = { ...save.discovered };
  for (const d of result.discoveries) discovered[d.personId] = { ...discovered[d.personId], [d.stat]: d.range };
  const leads = c.cast.filter((x) => x.role === 'lead' || x.role === 'voice').map((x) => x.personId);
  const made: MadeFilm = {
    title: result.title, genre: c.pitch.script.genre, release: c.release, leadIds: leads, directorId: c.directorId,
    criticScore: result.criticScore, audienceScore: result.audienceScore, openingWeekend: result.boxOffice.openingWeekend,
    worldwide: result.worldwide, cost: result.costs.total, profit: result.profit, roi: result.roi, verdict: result.verdict, legacy: result.legacy,
  };
  return {
    result,
    save: {
      ...save,
      date: fromAbsWeek(absWeek(c.release) + 1),
      cash: save.cash + result.profit,
      statChanges: [...save.statChanges, ...result.statChanges],
      discovered,
      films: [...save.films, made],
    },
  };
}

export const studioOf = (ctx: SimContext, save: PlaySave): Studio => ctx.db.studios[save.studioId]!;
