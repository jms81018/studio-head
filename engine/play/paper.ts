import { billedAs } from '../model/entities';
import { lengthShowings } from '../sim/length';
import { gossipColumn, type ColumnItem } from './gossip';
/**
 * What the trade paper prints each week: the weekend chart, the main event (your next opening
 * against the biggest rival opening the same weekend), exhibitor heat from tracking, the rivalry
 * record between the two studios, and the news. Pure reads of the game state.
 */
import { filmSize } from '../sim/size';
import { openingPoints } from './canon';
import { knownMultiplier } from './rightsDeals';
import type { FilmRecord, GameDate } from '../model/world';
import { absWeek, fromAbsWeek } from '../ai/bots';
import { personStatsAt } from '../sim/aging';
import type { BackgroundFilm } from '../sim/background';
import { hypeMultiplier } from '../sim/hype';
import { patternEffect } from './pattern';
import { bigName, computeBoxOffice, crowding, frontLoad, weeklyRun } from '../sim/boxoffice';
import { scriptNeeds, type SimContext } from '../sim/quality';
import { starPower } from '../sim/parts';
import { clamp, mean } from '../sim/util';
import { Rng } from '../rng/rng';
import { filmRecordFromPack } from '../world/history';
import { historyFilms, thisWeekInHistory, type RecordKind } from '../world/records';
import { freshHeadline, moneyText } from './text';
import { competitorsAround, rivalSlate } from './desk';
import type { PlaySave, Production } from './state';
import type { Game } from './week';

// ─── The chart ──────────────────────────────────────────────────────────────

export interface ChartRow {
  rank: number;
  /** Rank last week; null if new this week. */
  lastRank: number | null;
  filmId: string;
  title: string;
  studioId: string;
  genre: string;
  /** Weekend gross (the opening weekend on week 1). */
  weekend: number;
  /** Change in weekend gross from last week, as a fraction; null if new. */
  change: number | null;
  total: number;
  /** Weeks in release, counting this one. */
  weeks: number;
  isNew: boolean;
  /** Set for the player's own films. */
  productionId?: string;
}

interface Running {
  filmId: string;
  title: string;
  studioId: string;
  genre: string;
  opening: number;
  weekly: number[];
  release: number;
  productionId?: string;
}

/** Weekly curves of rival films, cached per record (they never change). */
const curveCache = new WeakMap<FilmRecord, number[]>();
const curveOf = (ctx: SimContext, r: FilmRecord) => {
  let c = curveCache.get(r);
  if (!c) curveCache.set(r, (c = weeklyRun(ctx, r.opening, r.domestic)));
  return c;
};

/** Releases of a year before the start, from the history book: the built world, else the packs. */
const pastCache = new WeakMap<object, Map<string, { record: FilmRecord }[]>>();
function pastReleases(ctx: SimContext, game: Game, year: number): { record: FilmRecord }[] {
  let byKey = pastCache.get(ctx.db);
  if (!byKey) pastCache.set(ctx.db, (byKey = new Map()));
  const key = `${game.play.saveSeed}|${year}`;
  let out = byKey.get(key);
  if (!out) {
    const built = game.world.films.filter((f) => f.year === year && f.opening > 0);
    const pack = built.length ? [] : Object.values(ctx.db.films).filter((f) => f.year === year && f.week);
    out = [
      ...built.map((record) => ({ record })),
      ...pack.map((f) => ({ record: filmRecordFromPack(f) })),
    ];
    byKey.set(key, out);
  }
  return out;
}

function running(ctx: SimContext, game: Game, now: number): Running[] {
  const { play } = game;
  const date = fromAbsWeek(now);
  const out: Running[] = [];
  for (const y of [date.year - 1, date.year]) {
    // Before the game began, the chart shows what the history book says was released.
    const films = y < play.startYear ? pastReleases(ctx, game, y) : rivalSlate(ctx, play, y);
    for (const f of films) {
      const rel = absWeek({ year: y, week: f.record.week });
      if (rel > now) continue;
      const weekly = curveOf(ctx, f.record);
      if (now - rel >= weekly.length) continue;
      out.push({ filmId: f.record.id, title: f.record.title, studioId: f.record.studioId, genre: f.record.genre, opening: f.record.opening, weekly, release: rel });
    }
  }
  for (const p of play.slate) {
    if (!p.result) continue;
    const rel = absWeek(p.release);
    if (rel > now || now - rel >= p.result.boxOffice.weekly.length) continue;
    out.push({ filmId: p.result.record.id, title: p.pitch.script.title, studioId: play.studioId, genre: p.pitch.script.genre, opening: p.result.boxOffice.openingWeekend, weekly: p.result.boxOffice.weekly, release: rel, productionId: p.id });
  }
  return out;
}

function rank(ctx: SimContext, films: Running[], now: number) {
  const share = ctx.cfg.boxOffice.openingWeekendShareOfWeek;
  return films
    .map((f) => {
      const k = now - f.release;
      const weekend = k === 0 ? f.opening : Math.round(f.weekly[k]! * share);
      let total = 0;
      for (let i = 0; i <= k; i++) total += f.weekly[i]!;
      return { f, k, weekend, total };
    })
    .sort((a, b) => b.weekend - a.weekend);
}

/** Every film in theaters that weekend: what it took and its total so far, at home. */
export function weekendGrosses(ctx: SimContext, game: Game, date: GameDate): { filmId: string; weekend: number; total: number }[] {
  const now = absWeek(date);
  return rank(ctx, running(ctx, game, now), now).map((x) => ({ filmId: x.f.filmId, weekend: x.weekend, total: x.total }));
}

/** The weekend's top films (chartSize of them), with last week's ranks. */
export function weekendChart(ctx: SimContext, game: Game, date: GameDate = game.play.date): ChartRow[] {
  const now = absWeek(date);
  const size = ctx.cfg.pipeline.chartSize;
  const films = running(ctx, game, now);
  const lastWeek = rank(ctx, running(ctx, game, now - 1), now - 1);
  const lastRank = new Map(lastWeek.slice(0, size).map((x, i) => [x.f.filmId, { rank: i + 1, weekend: x.weekend }]));
  const lastAny = new Map(lastWeek.map((x) => [x.f.filmId, x.weekend]));
  return rank(ctx, films, now).slice(0, size).map((x, i) => {
    const prev = lastAny.get(x.f.filmId);
    return {
      rank: i + 1,
      lastRank: lastRank.get(x.f.filmId)?.rank ?? null,
      filmId: x.f.filmId, title: x.f.title, studioId: x.f.studioId, genre: x.f.genre,
      weekend: x.weekend, change: x.k === 0 || prev === undefined ? null : x.weekend / prev - 1,
      total: x.total, weeks: x.k + 1, isNew: x.k === 0,
      ...(x.f.productionId ? { productionId: x.f.productionId } : {}),
    };
  });
}

// ─── Tracking and heat ──────────────────────────────────────────────────────

/** An rng that always returns the middle: tracking is the expected opening, no luck either way. */
const MEAN_RNG = { next: () => 0.5, normal: (m = 0) => m, chance: () => false } as unknown as Rng;

export interface HeatPart {
  label: string;
  /** Points of heat this factor adds or takes away. */
  value: number;
}

export interface Tracking {
  /** The opening weekend the trade expects (no reviews yet, no luck). */
  opening: number;
  /** Exhibitor heat, 0–100. 50 is a neutral film. */
  heat: number;
  /** What the heat is made of. */
  parts: HeatPart[];
}

/**
 * Pre-release tracking for one of the player's films. It reads only what the trade can see:
 * the stars' draw, the marketing spend, the date and the films around it, the genre, the budget.
 * Script quality and reviews play no part.
 */
export function trackingFor(ctx: SimContext, play: PlaySave, p: Production): Tracking {
  const genre = ctx.db.genres[p.pitch.script.genre]!;
  const studio = ctx.db.studios[play.studioId]!;
  const leadDraw = starPower(ctx, p.cast, p.release).draw;
  const comps = competitorsAround(ctx, play, p.release);
  const crowd = crowding(ctx, comps.map((c) => ({ week: c.record.week, strength: c.strength })), p.release.week);
  const pattern = patternEffect(ctx, p, genre, bigName(ctx, leadDraw, p.release.year));
  const bo = computeBoxOffice(ctx, {
    year: p.release.year, week: p.release.week, genre, criticScore: 60, audienceScore: 65,
    leadDraw, franchiseFanbase: 0, fanReactionPct: 0, hypePct: 0, inspired: false,
    marketingSpend: p.platform && pattern ? p.marketing * pattern.marketing : p.marketing, scope: filmSize(ctx, genre, p.pitch.script.scope, p.cast, p.directorId, p.greenlit), budgetRatio: p.budget / Math.max(1, scriptNeeds(ctx, genre, p.pitch.script, p.greenlit.year)),
    distribution: studio.distribution, crowdingBefore: crowd.before, crowdingAfter: crowd.after, campaignMultiplier: hypeMultiplier(ctx, openingPoints(ctx, play, p)), knownMultiplier: knownMultiplier(ctx, p), ...(p.version ? { versionMultiplier: 1 + p.version.open } : {}), ...(pattern ? { pattern } : {}), showings: lengthShowings(ctx, p.pitch.script),
  }, MEAN_RNG);
  return heatOf(ctx, bo.openingWeekend, bo.factors, frontLoad(ctx, p.release.year, genre.id));
}

function heatOf(ctx: SimContext, opening: number, f: Record<string, number>, front = 1): Tracking {
  const k = ctx.cfg.pipeline.heatScale;
  const pts = (x: number | undefined) => Math.round(k * Math.log2(Math.max(1e-3, x ?? 1)));
  const parts: HeatPart[] = [
    { label: 'Star power', value: pts(f.star) },
    { label: 'Marketing', value: pts(f.marketing) },
    { label: 'Time of year', value: pts(f.season) },
    { label: 'Competition', value: pts(f.competition) },
    { label: 'Genre appeal', value: pts((f.genre ?? 1) * (f.taste ?? 1)) },
    { label: 'Spectacle', value: pts(f.spectacle) },
    { label: 'Big production', value: pts(f.scale) },
    { label: 'Distribution', value: pts(f.distribution) },
    { label: 'Showings a day', value: pts(f.showings) },
    { label: 'Trailer and tours', value: pts(f.campaign) },
  ].filter((x) => x.value !== 0);
  const reference = ctx.cfg.boxOffice.baseOpening * front * (f.market ?? 1) * (f.ticketPrice ?? 1);
  return { opening: Math.round(opening), heat: Math.round(clamp(50 + k * Math.log2(opening / reference), 1, 99)), parts };
}

/** Crowd reaction on opening weekend: how the actual opening compares with tracking, 0–100. */
export const crowdReaction = (ctx: SimContext, actual: number, tracked: number) =>
  Math.round(clamp(50 + ctx.cfg.pipeline.crowdScale * Math.log2(Math.max(1, actual) / Math.max(1, tracked)), 1, 99));

/** Index into the five heat zones for a 0–100 value. */
export const heatZone = (v: number) => Math.min(4, Math.max(0, Math.floor(v / 20)));

// ─── Main event and rivalry ─────────────────────────────────────────────────

export interface Bout {
  year: number;
  week: number;
  ours: string;
  oursOpening: number;
  theirs: string;
  theirsOpening: number;
  won: boolean;
}

export interface Feud {
  studioId: string;
  rivalId: string;
  wins: number;
  losses: number;
  bouts: Bout[];
}

/** Every time the two studios opened films the same weekend, from the history book. */
export function feudRecord(ctx: SimContext, game: Game, studioId: string, rivalId: string): Feud {
  const films = [
    ...Object.values(ctx.db.films).filter((f) => f.year < game.play.startYear).map(filmRecordFromPack),
    ...game.world.films,
  ];
  const byWeek = new Map<number, { ours: FilmRecord[]; theirs: FilmRecord[] }>();
  for (const f of films) {
    if (f.studioId !== studioId && f.studioId !== rivalId) continue;
    const k = absWeek({ year: f.year, week: f.week });
    let slot = byWeek.get(k);
    if (!slot) byWeek.set(k, (slot = { ours: [], theirs: [] }));
    (f.studioId === studioId ? slot.ours : slot.theirs).push(f);
  }
  const bouts: Bout[] = [];
  for (const [k, { ours, theirs }] of [...byWeek.entries()].sort((a, b) => b[0] - a[0])) {
    if (!ours.length || !theirs.length) continue;
    const a = ours.reduce((x, y) => (y.opening > x.opening ? y : x));
    const b = theirs.reduce((x, y) => (y.opening > x.opening ? y : x));
    const d = fromAbsWeek(k);
    bouts.push({ year: d.year, week: d.week, ours: a.title, oursOpening: a.opening, theirs: b.title, theirsOpening: b.opening, won: a.opening >= b.opening });
  }
  return { studioId, rivalId, wins: bouts.filter((b) => b.won).length, losses: bouts.filter((b) => !b.won).length, bouts };
}

export interface MainEvent {
  production: Production;
  /** Weeks until it opens (0 = this weekend, negative = it has opened). */
  weeksAway: number;
  tracking: Tracking;
  /** The strongest rival opening the same weekend (or the week either side), if any. */
  rival?: { film: FilmRecord; strength: number; tracking: number };
  feud?: Feud;
}

/** Rival tracking: their opening with some fog on it, fixed per film. */
const rivalTracking = (r: FilmRecord) => Math.round(r.opening * Math.exp(new Rng(`track:${r.id}`).normal(0, 0.18)));

/** The strongest rival film opening the same weekend as a production (or the week either side). */
export function rivalFor(ctx: SimContext, play: PlaySave, p: Production): MainEvent['rival'] {
  const r = absWeek(p.release);
  const around = (spread: number): BackgroundFilm[] => {
    const out: BackgroundFilm[] = [];
    for (const y of [p.release.year - 1, p.release.year, p.release.year + 1]) {
      for (const f of rivalSlate(ctx, play, y)) if (Math.abs(absWeek({ year: y, week: f.record.week }) - r) <= spread) out.push(f);
    }
    return out;
  };
  const pool = around(0).length ? around(0) : around(1);
  const best = pool.reduce<BackgroundFilm | undefined>((a, b) => (!a || b.strength > a.strength ? b : a), undefined);
  return best ? { film: best.record, strength: best.strength, tracking: rivalTracking(best.record) } : undefined;
}

/** The opening the paper leads with: the player's next release within a few weeks, or this weekend's. */
export function mainEvent(ctx: SimContext, game: Game, horizon = 4): MainEvent | undefined {
  const { play } = game;
  const now = absWeek(play.date);
  const candidates = play.slate
    .map((p) => ({ p, d: absWeek(p.release) - now }))
    .filter((x) => x.d >= 0 && x.d <= horizon && (!x.p.result || x.d === 0))
    .sort((a, b) => a.d - b.d);
  const pick = candidates[0];
  if (!pick) return undefined;
  const p = pick.p;
  const tracking = trackingFor(ctx, play, p);
  const rival = rivalFor(ctx, play, p);
  const feud = rival && rival.film.studioId !== play.studioId ? feudRecord(ctx, game, play.studioId, rival.film.studioId) : undefined;
  return { production: p, weeksAway: pick.d, tracking, rival, feud };
}

// ─── The paper ──────────────────────────────────────────────────────────────

export interface FrontPage {
  date: GameDate;
  chart: ChartRow[];
  main?: MainEvent;
  /** This week's headlines, most important first. */
  headlines: string[];
  /** Recent headlines for the wire ticker, newest first. */
  wire: string[];
  /** A film from this week in an earlier year. */
  history?: { text: string; filmId: string; yearsAgo: number };
  /** The gossip column: this week's rumors and notes on rumors that settled. */
  gossip: ColumnItem[];
}

const personName = (ctx: SimContext, id: string) => {
  const p = ctx.db.actors[id] ?? ctx.db.directors[id];
  return p ? (billedAs(p.name)) : 'someone';
};

const RECORD_PHRASE: Record<RecordKind, string> = {
  opening: 'the opening-weekend record', domestic: 'the domestic box office record', worldwide: 'the worldwide box office record',
  critic: 'the critics’ record', audience: 'the audience-score record',
};

export function frontPage(ctx: SimContext, game: Game): FrontPage {
  const { play, world } = game;
  const now = absWeek(play.date);
  const weekly = world.chronicle.weekly.filter((e) => e.kind === 'headline');
  const thisWeek = weekly.filter((e) => absWeek(e.date) === now).map((e) => e.text);
  const wire = weekly.filter((e) => now - absWeek(e.date) < 4).reverse().map((e) => e.text);
  const page: FrontPage = { date: play.date, chart: weekendChart(ctx, game), main: mainEvent(ctx, game), headlines: thisWeek, wire, gossip: gossipColumn(ctx, play) };
  const past = thisWeekInHistory(historyFilms(ctx.db, world, play.startYear), play.date, play.studioId);
  if (past) {
    const f = past.film;
    const lead = f.credits.find((c) => c.role === 'lead' || c.role === 'voice');
    const text = freshHeadline(ctx.db, new Rng(`${play.saveSeed}:history:${now}`), past.record ? 'history_week_record' : 'history_week', {
      years: past.yearsAgo, title: f.title, studio: ctx.db.studios[f.studioId]?.name ?? 'an independent', year: f.year,
      opening: moneyText(f.opening), total: moneyText(f.domestic + f.international), star: lead ? personName(ctx, lead.personId) : '',
      genre: (ctx.db.genres[f.genre]?.name ?? 'picture').toLowerCase(), record: past.record ? RECORD_PHRASE[past.record] : '',
    }, new Set(thisWeek));
    if (text) page.history = { text, filmId: f.id, yearsAgo: past.yearsAgo };
  }
  return page;
}
