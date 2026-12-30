import { withRivalUses } from './rightsMarket';
import type { FilmPartner } from './cofinance';
import { sourOn } from './edit';
import { agreedFees, loanRates, ownView } from './contracts';
import { offMarket } from './player';
import { withDeaths } from './passing';
import type { StoryCard } from '../sim/story';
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
import type { Prep, CastSlot, FilmPlan, Script } from '../model/production';
import type { DiscoveredStats, GameDate, KnownRange, StatChange } from '../model/world';
import { absWeek, fromAbsWeek } from '../ai/bots';
import { ageAt, canHire, indexStatChanges, personStatsAt } from '../sim/aging';
import { scoredBeats, beatAllowed } from '../sim/beats';
import { crowding, normalCrowding, seasonFactor, typicalMarketing } from '../sim/boxoffice';
import { generateBackgroundSlate, withPrestige, plannedSlate, plansYear, type BackgroundFilm } from '../sim/background';
import { knownRange } from '../sim/discovery';
import { startWeek, withRolledHidden, withScarceStars } from '../world/universe';
import { convertMoney } from '../sim/economy';
import { simulateFilm, type FilmResult } from '../sim/film';
import { generatePitch, scriptPrice, titleWords, type Pitch } from '../sim/pitch';
import { budgetNeeded, castFit, directorExecution, type SimContext } from '../sim/quality';
import { feeScaleOf, isLeadRole, scriptParts, standingOf } from '../sim/parts';
import { actorFee, directorFee } from '../sim/salary';
import { Rng } from '../rng/rng';

import type { Booking, MadeFilm, PitchOffer, PlaySave } from './state';
import { withOwners } from './owners';
import { actorsFreeAt, scheduleFor } from './schedule';
import { difficultyConfig, difficultyOf } from './difficulty';
import { focusActive, pickSubmissionGenre, studioFocus } from './scripts';

export function newPlaySave(ctx: SimContext, studioId: string, startYear: number, saveSeed: string): PlaySave {
  const studio = ctx.db.studios[studioId];
  if (!studio) throw new Error(`unknown studio ${studioId}`);
  const fromYear = ctx.currencyYears[studioId.split(':')[0]!] ?? ctx.cfg.economy.baseYear;
  return {
    saveSeed, studioId, startYear,
    ...(ctx.cfg.boxOffice.plannedFilms?.enabled && Object.keys(ctx.db.planned_films).length ? { planned: true } : {}),
    date: { year: startYear, week: startWeek(ctx) },
    cash: Math.round(convertMoney(ctx.cfg, studio.cash, fromYear, startYear, 'productionCost')),
    statChanges: [], discovered: {}, films: [], pitchCounter: 0,
    slate: [], bookings: [], flows: [], inbox: [], desk: { offers: [], arrived: { year: startYear, week: startWeek(ctx) } }, development: [], ledger: [], nextId: 1,
  };
}

/** A save begun without planned films keeps playing without them. */
const unplanned = new WeakMap<object, SimContext['cfg']>();
function withoutPlanned(cfg: SimContext['cfg']): SimContext['cfg'] {
  const p = cfg.boxOffice.plannedFilms;
  if (!p?.enabled) return cfg;
  let out = unplanned.get(cfg);
  if (!out) unplanned.set(cfg, (out = { ...cfg, boxOffice: { ...cfg.boxOffice, plannedFilms: { ...p, enabled: false } } }));
  return out;
}

/** The engine context with this save's permanent stat changes applied. */
export function playContext(base: SimContext, save: PlaySave): SimContext {
  const diff = difficultyOf(base.cfg, save.settings), cfg = difficultyConfig(base.cfg, diff);
  const market = offMarket(withDeaths(withRolledHidden(diff.stars === 'scarce' ? withScarceStars(base) : base, save.saveSeed), save.date), save.player?.personId);
  return { ...market, ...(save.owners ? { db: withOwners(market.db, save.owners) } : {}), cfg: save.planned ? cfg : withoutPlanned(cfg), statChanges: indexStatChanges(save.statChanges), ...((deals) => (deals ? { deals } : {}))(cfg.contracts.enabled ? agreedFees(save) : undefined), ...((loans) => (loans ? { loans } : {}))(cfg.contracts.enabled ? loanRates({ cfg }, save) : undefined) };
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

/** Too big a name to juggle jobs (casting.starDraw), or not an actor at all. */
export function isStar(ctx: SimContext, play: PlaySave, id: string, draw?: number): boolean {
  const a = ctx.db.actors[id];
  return !a || (draw ?? personStatsAt(ctx.cfg, a, play.date, ctx.statChanges).stats.draw ?? 0) >= ctx.cfg.casting.starDraw;
}

/** Does this booking stop someone taking `role`? Without casting.overlap any job does. With it, a star's does; anyone else's only lead against lead. */
export const blocks = (ctx: SimContext, b: Booking, role: string, star: boolean): boolean =>
  !ctx.cfg.casting.overlap || star || b.role === 'director' || role === 'director' || (isLeadRole(b.role) && isLeadRole(role));

/** The booking that keeps someone from taking `role` over [from, to), if any. */
export function roleClash(ctx: SimContext, play: PlaySave, id: string, from: number, to: number, role: string, draw?: number): Booking | undefined {
  const during = play.bookings.filter((b) => b.personId === id && b.from < to && b.to > from);
  if (!during.length || !ctx.cfg.casting.overlap) return during[0];
  if (during.length >= ctx.cfg.casting.maxJobs) return during[0];
  const star = isStar(ctx, play, id, draw);
  return during.find((b) => blocks(ctx, b, role, star));
}

/** When a small part booked at `from` ends (casting.overlap only); undefined for the parts that last the shoot. */
export const shortBooking = (ctx: SimContext, role: string, from: number): number | undefined =>
  ctx.cfg.casting.overlap && (role === 'ensemble' || role === 'cameo') ? from + ctx.cfg.casting.shortBookingWeeks[role] : undefined;
export const bookedUntil = (ctx: SimContext, role: string, from: number, wrap: number): number => Math.min(wrap, shortBooking(ctx, role, from) ?? wrap);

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
  save = ownView(save);
  const busy = unavailable(ctx, save, scheduleFor(ctx, plan.script, absWeek(save.date)).ready);
  return Object.values(ctx.db.directors)
    .filter((d) => canHire(ctx.cfg, d, save.date.year, plan.script.planId, 0))
    .map((d) => ({ d, no: busy.get(d.id) ?? sourOn(save, d.id) }))
    .map(({ d, no }) => ({
      director: d, age: ageAt(d, save.date.year),
      execution: Math.round(directorExecution(ctx, d, genre, plan)),
      fee: directorFee(ctx, d, save.date),
      stats: personStatsAt(ctx.cfg, d, save.date, ctx.statChanges).stats as Record<string, number>,
      hidden: hiddenRanges(ctx, save, d),
      ...(no ? { busy: no } : {}),
    }))
    .sort((a, b) => b.execution - a.execution);
}

/** The roles this script must cast (cameos are extras). */
export const castRoles = (ctx: SimContext, script: Pick<Script, 'id' | 'genre' | 'scope'>): CastSlot['role'][] =>
  scriptParts(ctx, script).filter((p) => !p.optional).map((p) => p.role);

const prune = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as { [K in keyof T]?: Exclude<T[K], undefined> };

export interface ActorOption {
  actor: Actor;
  age: number;
  /** How well they suit this genre right now, 0–100. */
  fit: number;
  /** What they'd ask for each role in a small cast (see partFee for bigger ones). */
  fees: Record<CastSlot['role'], number>;
  /** How big a name: their lead fee over the dearest there is (standingOf). */
  standing: number;
  stats: Record<string, number>;
  hidden: Record<string, KnownRange>;
  /** The job that keeps them from a lead; from a supporting part; from an ensemble part or cameo. */
  busy?: Booking;
  busySupporting?: Booking;
  busySmall?: Booking;
}

export function actorOptions(ctx: SimContext, save: PlaySave, plan: FilmPlan): ActorOption[] {
  const genre = ctx.db.genres[plan.script.genre]!;
  const now = absWeek(save.date);
  const until = actorsFreeAt(ctx, scheduleFor(ctx, plan.script, now), now);
  save = ownView(save);
  const any = unavailable(ctx, save, until);
  const overlap = ctx.cfg.casting.overlap;
  const clash = (id: string, role: CastSlot['role']) => {
    const b = any.get(id);
    return !b || !overlap ? b : roleClash(ctx, save, id, now, bookedUntil(ctx, role, now, until), role);
  };
  const roles = ['lead', 'co_lead', 'voice', 'supporting', 'ensemble', 'cameo'] as const;
  return Object.values(ctx.db.actors)
    .filter((a) => canHire(ctx.cfg, a, save.date.year, plan.script.planId, 8))
    .map((a) => ({
      actor: a, age: ageAt(a, save.date.year),
      fit: Math.round(castFit(ctx, a, genre, plan)),
      fees: Object.fromEntries(roles.map((r) => [r, actorFee(ctx, a, r, save.date)])) as ActorOption['fees'],
      standing: standingOf(ctx, actorFee(ctx, a, 'lead', save.date), save.date.year),
      stats: personStatsAt(ctx.cfg, a, save.date, ctx.statChanges).stats as Record<string, number>,
      hidden: hiddenRanges(ctx, save, a),
      ...(any.has(a.id) ? prune({ busy: clash(a.id, 'lead'), busySupporting: clash(a.id, 'supporting'), busySmall: clash(a.id, 'ensemble') }) : {}),
    }))
    .sort((a, b) => b.fit - a.fit);
}

// ─── Beats, marketing, release ──────────────────────────────────────────────

export function beatOptions(ctx: SimContext, genreId: string) {
  return scoredBeats(ctx).map((b) => ({ beat: b, blocked: beatAllowed(b, genreId, false) }));
}

/** Rival releases for a year. Fixed per save, so the calendar the player reads is the one they face. */
const slateCache = new WeakMap<object, Map<string, BackgroundFilm[]>>();

/** A year's rival films. One that has become a film about a known character goes by its new title. */
export const rivalSlate = (ctx: SimContext, save: PlaySave, year: number): BackgroundFilm[] => withRivalUses(plainSlate(ctx, save, year), save.rivalUses);
function plainSlate(ctx: SimContext, save: PlaySave, year: number): BackgroundFilm[] {
  // Pure for a given content database, seed, studio and year, so it is cached per database.
  let byKey = slateCache.get(ctx.db);
  if (!byKey) slateCache.set(ctx.db, (byKey = new Map()));
  const key = `${save.saveSeed}|${save.studioId}|${year}|${ctx.cfg.boxOffice.releasesPerWeek}|${JSON.stringify(ctx.cfg.boxOffice.rivalPrestige)}${save.planned ? `|planned|${JSON.stringify([save.moved, save.taken])}` : ''}`;
  let slate = byKey.get(key);
  if (!slate) {
    // The pack's plans fill the years it covers. Elsewhere a film moved or made there joins the usual releases.
    const planned = save.planned ? plannedSlate(ctx, save.saveSeed, year, save.studioId, save.startYear, save) : [];
    if (save.planned && plansYear(ctx, year)) slate = planned;
    else {
      slate = generateBackgroundSlate(ctx, new Rng(`${save.saveSeed}:slate:${year}`), { year, fromWeek: 1, toWeek: 52, excludeStudioId: save.studioId });
      if (planned.length) slate = [...slate, ...planned].sort((a, b) => a.record.week - b.record.week);
    }
    byKey.set(key, (slate = withPrestige(ctx, save.saveSeed, slate)));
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

/** The weeks this film could open in: from the week its post-production would end, for four months (or past `include`, if later). */
export function releaseWeeks(ctx: SimContext, save: PlaySave, script?: Pick<Script, 'genre' | 'scope' | 'length'>, include?: GameDate, prep?: Prep): ReleaseWeek[] {
  const first = script ? scheduleFor(ctx, script, absWeek(save.date), prep).ready : absWeek(save.date) + releaseLeadWeeks(ctx) - 4;
  return rivalWeeks(ctx, save, first, Math.max(18, include ? absWeek(include) - first + 6 : 0));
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
  /** The story, when the script's draft was changed. */
  story?: StoryCard;
  marketing: number;
  release: GameDate;
  /** Content levels (step 8b); omitted = the genre's usual content. */
  content?: ContentChoice;
  /** Another studio takes a share (play/cofinance.ts). */
  partner?: FilmPartner;
  /** Choices before the shoot (sim/prep.ts); omitted = the usual way. */
  prep?: Prep;
  /** When the trailer runs (step 8c); omitted = standard. */
  trailer?: TrailerTiming;
}

export function filmCost(ctx: SimContext, save: PlaySave, c: Pick<FilmChoices, 'pitch' | 'directorId' | 'cast' | 'budget' | 'marketing'>): number {
  const script = scriptPrice(ctx, c.pitch.script, c.pitch.coverage, save.date.year);
  const d = ctx.db.directors[c.directorId];
  const roles = c.cast.map((x) => x.role);
  const fees = c.cast.reduce((s, x) => s + actorFee(ctx, ctx.db.actors[x.personId]!, x.role, save.date, feeScaleOf(ctx, ctx.db.actors[x.personId], x.role, roles, save.date)), 0) + (d ? directorFee(ctx, d, save.date) : 0);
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
