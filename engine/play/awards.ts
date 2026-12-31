/**
 * Awards season (docs/proposals/awards.md, A1 and A2). Information only: nothing here touches money, quality, fees or fame.
 *
 * Every body votes by the same rule on every studio's films. A body may name nominees first; the race then drifts week by week
 * until the night. All luck comes from its own dice, keyed by body, year, category and candidate, so watching can't change a game,
 * and the years before a game began can be worked out again whenever somebody looks.
 */
import { billedAs } from '../model/entities';
import { settleAwardRumors, awardRumor, type GossipState, type RumorContext } from './gossip';
import { Rng } from '../rng/rng';
import { absWeek } from '../ai/bots';
import type { AwardBody, AwardCategory } from '../model/entities';
import type { AwardRecord, FilmRecord, GameDate } from '../model/world';
import { personStatsAt } from '../sim/aging';
import { budgetNeeded, castFit, type SimContext } from '../sim/quality';
import { clamp } from '../sim/util';
import type { SaveWorld } from '../save/save';
import type { PlaySave } from './state';
import { historyFilms } from '../world/records';

/** `film` and `person`: names of those the pack doesn't have. `won`: the pack says how this one ended, so nothing is drawn. */
export interface Nominee { filmId: string; personId?: string; score: number; film?: string; person?: string; won?: true }
export interface AwardSeason {
  awardId: string;
  /** The year of the films. */
  year: number;
  categories: { id: string; nominees: Nominee[] }[];
  /** The night is over: what stays is the race as it stood when the envelopes were opened. */
  done?: true;
}

export const awardsOn = (ctx: SimContext) => ctx.cfg.awards.enabled;
const runs = (x: { from?: number | undefined; to?: number | undefined }, year: number) => (x.from === undefined || year >= x.from) && (x.to === undefined || year <= x.to);
export const awardBodies = (ctx: SimContext, year?: number): AwardBody[] =>
  awardsOn(ctx) ? Object.values(ctx.db.awards).filter((b) => year === undefined || runs(b, year)).sort((a, b) => (a.id < b.id ? -1 : 1)) : [];
export const categoriesIn = (b: AwardBody, year: number) => b.categories.filter((c) => runs(c, year));

/** The absolute week the winners for a year's films are named: the same year if the body votes after its year closes, else the next. */
export const awardNight = (b: AwardBody, year: number) => absWeek({ year: b.week > b.closes ? year : year + 1, week: b.week });
export const nominationWeek = (b: AwardBody, year: number) => (b.nominations === undefined ? undefined : absWeek({ year: b.nominations > b.closes ? year : year + 1, week: b.nominations }));
/** The newest year whose winners are known on a date. */
export const lastDecided = (b: AwardBody, date: GameDate) => (awardNight(b, date.year) <= absWeek(date) ? date.year : awardNight(b, date.year - 1) <= absWeek(date) ? date.year - 1 : date.year - 2);

const isActing = (r: string) => r !== 'director';
const worldwide = (f: FilmRecord) => f.domestic + f.international;

/** Films a body votes on: the 52 weeks up to its closing week. */
export function eligibleFilms(b: AwardBody, films: readonly FilmRecord[], year: number): FilmRecord[] {
  const end = absWeek({ year, week: b.closes });
  return films.filter((f) => { const w = absWeek(f); return w <= end && w > end - 52; });
}

/** What earlier years did to the people in this race. */
interface Past { nominated: Map<string, number>; lastWin: Map<string, number>; newcomers: Set<string>; /** Recent wins here, by studio: last year's in full, two years ago two thirds, three a third. */ studios: Map<string, number> }
function pastOf(b: AwardBody, records: readonly AwardRecord[], year: number, memory: number, studioOf: ReadonlyMap<string, string>): Past {
  const p: Past = { nominated: new Map(), lastWin: new Map(), newcomers: new Set(), studios: new Map() };
  for (const r of records) {
    const ago = year - r.year, s = r.won && r.awardId === b.id && ago >= 1 && ago <= 3 ? studioOf.get(r.filmId ?? '') : undefined;
    if (s) p.studios.set(s, (p.studios.get(s) ?? 0) + (4 - ago) / 3);
  }
  const kind = new Map(b.categories.map((c) => [c.id, c.for]));
  for (const r of records) {
    if (r.awardId !== b.id || r.year >= year || !r.personId) continue;
    if (kind.get(r.category) === 'newcomer') p.newcomers.add(r.personId);
    if (r.won) p.lastWin.set(r.personId, Math.max(p.lastWin.get(r.personId) ?? 0, r.year));
    else if (year - r.year <= memory) p.nominated.set(r.personId, (p.nominated.get(r.personId) ?? 0) + 1);
  }
  return p;
}

/**
 * What a film brings besides its reviews, in points: who directed it, how good its leads are, the studio's name and the money on
 * screen. Good notices alone don't make a small cop thriller the picture of the year.
 */
function prestigeOf(ctx: SimContext, f: FilmRecord, at: GameDate): number {
  const k = ctx.cfg.awards.prestige, mean = (l: number[], none: number) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : none);
  const directors = f.credits.flatMap((c) => { const d = c.role === 'director' ? ctx.db.directors[c.personId] : undefined; if (!d) return []; const s = personStatsAt(ctx.cfg, d, at, ctx.statChanges).stats; return [(s.vision! + s.craft!) / 2]; });
  const leads = f.credits.flatMap((c) => { const a = c.role === 'lead' || c.role === 'co_lead' || c.role === 'voice' ? ctx.db.actors[c.personId] : undefined; return a ? [personStatsAt(ctx.cfg, a, at, ctx.statChanges).stats.range!] : []; });
  const genre = ctx.db.genres[f.genre], usual = genre ? budgetNeeded(ctx, genre, 1, f.year) : 0;
  return k.director * (mean(directors, k.unknown) - k.typical) + k.cast * (mean(leads, k.unknown) - k.typical) + k.studio * ((ctx.db.studios[f.studioId]?.prestige ?? 40) - 50)
    + (usual > 0 && f.budget > 0 ? k.budget * clamp(Math.log10(f.budget / usual) * 2, -1, 1) : 0);
}

/** Everybody in one category, best first. */
function field(ctx: SimContext, b: AwardBody, c: AwardCategory, films: readonly FilmRecord[], year: number, past: Past, seed: string): Nominee[] {
  const k = ctx.cfg.awards, w = b.weights, out = new Map<string, Nominee>();
  const gross = films.map(worldwide).sort((x, y) => x - y), typical = Math.max(1, gross[Math.floor(gross.length / 2)] ?? 1);
  const at = { year, week: 26 };
  const add = (f: FilmRecord, score: number, personId?: string) => {
    const key = personId ?? f.id;
    const s = score + new Rng(`${seed}:${b.id}:${year}:${c.id}:${key}:${f.id}`).normal(0, personId ? Math.hypot(w.luck, k.personLuck) : w.luck);
    const old = out.get(key);
    // Nobody competes against themselves: the better of two turns goes forward.
    if (!old || s > old.score) out.set(key, { filmId: f.id, ...(personId ? { personId } : {}), score: Math.round(s * 10) / 10 });
  };
  for (const f of films) {
    if (c.genre && f.genre !== c.genre) continue;
    const genre = ctx.db.genres[f.genre];
    const taste = b.tastes[f.genre] ?? 0;
    const late = f.week >= 40 && f.week <= b.closes ? w.late : 0;
    // Voters tire of a studio that keeps winning, whoever it is.
    const tired = Math.min(w.sweptMax, (past.studios.get(f.studioId) ?? 0) * w.swept);
    const size = w.scale * clamp(Math.log10(Math.max(1, worldwide(f)) / typical), -1, 1);
    const film = f.criticScore + (f.audienceScore - f.criticScore) * w.audience + size + late + (c.genre ? 0 : taste) - tired + prestigeOf(ctx, f, at);
    if (c.for === 'picture' || c.for === 'script') { add(f, film); continue; }
    if (c.for === 'popular') { add(f, f.audienceScore + k.popularScale * clamp(Math.log10(Math.max(1, worldwide(f)) / typical), -1, 1.5)); continue; }
    for (const x of f.credits) {
      if (c.for === 'director' ? x.role !== 'director' : !isActing(x.role)) continue;
      const lead = x.role === 'lead' || x.role === 'co_lead';
      if (c.for === 'lead' && !lead) continue;
      if (c.for === 'supporting' && x.role !== 'supporting' && x.role !== 'ensemble') continue;
      let skill: number;
      if (c.for === 'director') {
        const d = ctx.db.directors[x.personId];
        if (!d) continue;
        const s = personStatsAt(ctx.cfg, d, at, ctx.statChanges).stats;
        skill = clamp((s.vision! + s.craft! + s.actorDirection!) / 3 + (d.genres[f.genre] ?? 0) / 2, 0, 100);
      } else {
        const a = ctx.db.actors[x.personId];
        if (!a || !genre) continue;
        if (c.gender && a.gender !== c.gender && a.gender !== 'nonbinary') continue;
        if (c.for === 'newcomer' && (x.role === 'cameo' || a.debutYear < year - k.newcomerYears || past.newcomers.has(a.id))) continue;
        skill = castFit(ctx, a, genre, { shootDate: at });
      }
      const won = past.lastWin.get(x.personId);
      const owed = c.for === 'newcomer' ? 0 : Math.min(w.owedMax, (past.nominated.get(x.personId) ?? 0) * w.owed) - (won !== undefined && year - won <= k.recentYears ? w.recentWin : 0);
      const own = c.for === 'director' ? k.directing : k.performance;
      add(f, skill * own + film * (1 - own) + owed, x.personId);
    }
  }
  const taken = new Map<string, number>();
  return [...out.values()].sort((x, y) => y.score - x.score || (x.filmId < y.filmId ? -1 : 1)).filter((n) => {
    const had = taken.get(n.filmId) ?? 0;
    taken.set(n.filmId, had + 1);
    return had < k.perFilm;
  });
}

/** One year's contenders in every category, best first. A category without enough to choose from isn't given. */
export function contenders(ctx: SimContext, b: AwardBody, films: readonly FilmRecord[], year: number, records: readonly AwardRecord[], seed: string): AwardSeason['categories'] {
  // A film from the last weeks before the game can have had its turn already, by the real record.
  const judged = new Set(pastAwards(ctx, b.id).filter((r) => r.year === year - 1).map((r) => r.filmId));
  const mine = eligibleFilms(b, films, year).filter((f) => !judged.has(f.id)), past = pastOf(b, records, year, ctx.cfg.awards.owedYears, new Map(films.map((f) => [f.id, f.studioId])));
  return categoriesIn(b, year).flatMap((c) => {
    const all = field(ctx, b, c, mine, year, past, seed);
    return all.length < c.least ? [] : [{ id: c.id, nominees: all.slice(0, b.nominees) }];
  });
}

// ─── The race ────────────────────────────────────────────────────────────────

const raceWeeks = (b: AwardBody, year: number) => Math.max(1, awardNight(b, year) - (nominationWeek(b, year) ?? awardNight(b, year) - 1));
/** How much of the race is only settled on the night, as a share of its variance. */
const NIGHT = 0.4;
/** Share of the race's variance that falls in one week: the last week is the night itself. */
const shareOf = (weeks: number, week: number) => (weeks === 1 ? 1 : week === weeks ? NIGHT : (1 - NIGHT) / (weeks - 1));
const swingOf = (b: AwardBody, year: number, seed: string, cat: string, n: Nominee, week: number) =>
  new Rng(`${seed}:${b.id}:${year}:${cat}:${n.personId ?? n.filmId}:race:${week}`).normal(0, b.weights.swing * Math.sqrt(shareOf(raceWeeks(b, year), week)));

/** Where each nominee stands after so many weeks of the race. The last week's swing is only known on the night. */
export function standings(b: AwardBody, year: number, seed: string, cat: { id: string; nominees: Nominee[] }, weeks: number): number[] {
  return cat.nominees.map((n) => { let s = n.score; for (let w = 1; w <= Math.min(weeks, raceWeeks(b, year)); w++) s += swingOf(b, year, seed, cat.id, n, w); return s; });
}

/** Each nominee's chance of winning as the trades would call it, from where they stand and how much can still change. Adds up to 1. */
export function raceOdds(b: AwardBody, year: number, seed: string, cat: { id: string; nominees: Nominee[] }, weeks: number, draws = 600): number[] {
  const at = standings(b, year, seed, cat, weeks), all = raceWeeks(b, year);
  let left = 0;
  for (let w = weeks + 1; w <= all; w++) left += shareOf(all, w);
  const sd = b.weights.swing * Math.sqrt(left);
  const rng = new Rng(`${seed}:${b.id}:${year}:${cat.id}:odds:${weeks}`), wins = at.map(() => 0);
  for (let i = 0; i < draws; i++) {
    let best = 0, top = -Infinity;
    at.forEach((s, j) => { const v = s + (sd > 0 ? rng.normal(0, sd) : 0); if (v > top) { top = v; best = j; } });
    wins[best]!++;
  }
  return wins.map((w) => w / draws);
}

/** Weeks of the race already run on a date. */
export const raceWeek = (b: AwardBody, year: number, now: number) => clamp(now - (nominationWeek(b, year) ?? now), 0, raceWeeks(b, year) - 1);

function winnerOf(b: AwardBody, year: number, seed: string, cat: { id: string; nominees: Nominee[] }): number {
  const known = cat.nominees.findIndex((n) => n.won);
  if (known >= 0) return known;
  const at = standings(b, year, seed, cat, raceWeeks(b, year));
  return at.indexOf(Math.max(...at));
}

/** The permanent record of a finished year. Bodies without nominees keep their winners only. */
function recordsOf(b: AwardBody, year: number, seed: string, cats: AwardSeason['categories']): AwardRecord[] {
  return cats.flatMap((c) => {
    const w = winnerOf(b, year, seed, c);
    return c.nominees.flatMap((n, i) => (i === w || b.nominations !== undefined ? [{ awardId: b.id, category: c.id, year, filmId: n.filmId, ...(n.personId ? { personId: n.personId } : {}), ...(n.film ? { film: n.film } : {}), ...(n.person ? { person: n.person } : {}), won: i === w }] : []));
  });
}

// ─── History ─────────────────────────────────────────────────────────────────

const known = new WeakMap<object, Map<string, AwardRecord[]>>();
/** What the pack knows about a body's past, oldest first. */
function pastAwards(ctx: SimContext, awardId: string): AwardRecord[] {
  const all = ctx.db.past_awards;
  let by = known.get(all);
  if (!by) {
    known.set(all, (by = new Map()));
    for (const a of Object.values(all).sort((x, y) => x.year - y.year || Number(y.won) - Number(x.won) || (x.id < y.id ? -1 : 1))) {
      const r: AwardRecord = { awardId: a.awardId, category: a.category, year: a.year, won: a.won, ...(a.filmId ? { filmId: a.filmId } : {}), ...(a.personId ? { personId: a.personId } : {}), ...(a.film ? { film: a.film } : {}), ...(a.person ? { person: a.person } : {}) };
      by.set(a.awardId, [...(by.get(a.awardId) ?? []), r]);
    }
  }
  return by.get(awardId) ?? [];
}
/** Nominees the pack knows for a year, winner included. Undefined when it knows none: they are voted on as usual. */
function pastSeason(ctx: SimContext, b: AwardBody, year: number): AwardSeason['categories'] | undefined {
  const l = pastAwards(ctx, b.id).filter((r) => r.year === year);
  if (!l.length) return undefined;
  return categoriesIn(b, year).flatMap((c) => {
    const n = l.filter((r) => r.category === c.id);
    return n.some((r) => r.won) ? [{ id: c.id, nominees: n.map((r): Nominee => ({ filmId: r.filmId ?? '', ...(r.personId ? { personId: r.personId } : {}), ...(r.film ? { film: r.film } : {}), ...(r.person ? { person: r.person } : {}), score: 80, ...(r.won ? { won: true as const } : {}) })) }] : [];
  });
}

const cache = new WeakMap<object, Map<string, AwardRecord[]>>();
/**
 * Every award ever given, oldest first: the save's own, and before those the years nobody played, worked out from the films by
 * the same rule. A body with `past: false` leaves those years empty (a real body's history can't be made up).
 */
export function awardHistory(ctx: SimContext, play: Pick<PlaySave, 'date' | 'startYear' | 'saveSeed'>, world: Pick<SaveWorld, 'films' | 'awards'>): AwardRecord[] {
  if (!awardsOn(ctx)) return [...world.awards];
  const films = historyFilms(ctx.db, world, play.startYear);
  const first = films.length ? Math.min(...films.map((f) => f.year)) : play.date.year;
  const out: AwardRecord[] = [];
  for (const b of awardBodies(ctx)) {
    const played = world.awards.filter((r) => r.awardId === b.id).reduce((y, r) => Math.min(y, r.year), Infinity);
    const told = pastAwards(ctx, b.id);
    if (told.length) { out.push(...told.filter((r) => r.year < played && r.year < play.startYear && r.year <= lastDecided(b, play.date))); continue; }
    if (!b.past) continue;
    const last = Math.min(lastDecided(b, play.date), played - 1);
    if (last < first) continue;
    let byKey = cache.get(ctx.db.films);
    if (!byKey) cache.set(ctx.db.films, (byKey = new Map()));
    const key = `${b.id}:${play.startYear}:${play.saveSeed}:${last}:${Object.keys(b.weights).map((k) => b.weights[k as keyof typeof b.weights]).join()}`;
    let mine = byKey.get(key);
    if (!mine) {
      mine = [];
      for (let y = first; y <= last; y++) if (runs(b, y)) mine.push(...recordsOf(b, y, 'past', contenders(ctx, b, films, y, mine, 'past')));
      byKey.set(key, mine);
    }
    out.push(...mine);
  }
  return [...out, ...world.awards].sort((a, b) => a.year - b.year);
}

export interface Honours { id: string; wins: number; nominations: number }
/** Wins and nominations by person, film or studio, most honoured first. */
export function honours(records: readonly AwardRecord[], by: (r: AwardRecord) => string | undefined): Honours[] {
  const m = new Map<string, Honours>();
  for (const r of records) {
    const id = by(r);
    if (!id) continue;
    const h = m.get(id) ?? { id, wins: 0, nominations: 0 };
    h.nominations++; if (r.won) h.wins++;
    m.set(id, h);
  }
  return [...m.values()].sort((a, b) => b.wins - a.wins || b.nominations - a.nominations || (a.id < b.id ? -1 : 1));
}

// ─── The week ────────────────────────────────────────────────────────────────

export interface AwardEvent { kind: 'nominations' | 'winners'; body: AwardBody; year: number; season: AwardSeason; records: AwardRecord[] }

/** Nominations and winners that fall this week. Changes `play.awards` and `world.awards`. */
export function awardsWeek(ctx: SimContext, play: PlaySave, world: SaveWorld): AwardEvent[] {
  const out: AwardEvent[] = [];
  if (!awardsOn(ctx)) return out;
  const now = absWeek(play.date), seed = play.saveSeed;
  for (const b of awardBodies(ctx)) for (const year of [play.date.year, play.date.year - 1]) {
    if (!runs(b, year)) continue;
    const named = nominationWeek(b, year), night = awardNight(b, year);
    if (now !== named && now !== night) continue;
    const held = play.awards?.find((s) => s.awardId === b.id && s.year === year && !s.done);
    const cats = held?.categories ?? (year < play.startYear ? pastSeason(ctx, b, year) : undefined) ?? contenders(ctx, b, historyFilms(ctx.db, world, play.startYear), year, awardHistory(ctx, play, world), seed);
    if (!cats.length) continue;
    const others = (play.awards ?? []).filter((s) => s.awardId !== b.id);
    if (now === named) {
      const season: AwardSeason = { awardId: b.id, year, categories: cats };
      play.awards = [...others, season];
      out.push({ kind: 'nominations', body: b, year, season, records: [] });
    } else {
      const season: AwardSeason = { awardId: b.id, year, categories: cats, done: true };
      const records = recordsOf(b, year, seed, cats);
      play.awards = [...others, season];
      world.awards = [...world.awards, ...records];
      const mine = new Set(historyFilms(ctx.db, world, play.startYear).filter((f) => f.studioId === play.studioId).map((f) => f.id));
      const n = records.filter((r) => r.won && mine.has(r.filmId ?? '')).length;
      play.awardWins = { ...play.awardWins, [play.date.year]: (play.awardWins?.[play.date.year] ?? 0) + n };
      out.push({ kind: 'winners', body: b, year, season, records });
    }
  }
  return out;
}

/** The body whose ceremony is this week with a film of ours in the running, if any. */
export function ceremonyNow(ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>): string | undefined {
  const now = absWeek(play.date);
  const s = (play.awards ?? []).find((x) => { const b = ctx.db.awards[x.awardId]; return x.done && b?.nominations !== undefined && awardNight(b, x.year) === now; });
  if (!s) return undefined;
  const mine = new Set(historyFilms(ctx.db, world, play.startYear).filter((f) => f.studioId === play.studioId).map((f) => f.id));
  return s.categories.some((c) => c.nominees.some((n) => mine.has(n.filmId))) ? s.awardId : undefined;
}

/** Gossip about open races, and the settling of it on the night. */
export function awardGossip(ctx: SimContext, play: PlaySave, films: ReadonlyMap<string, FilmRecord>, events: AwardEvent[], g: GossipState, rc: RumorContext) {
  const idOf = (n: { filmId?: string | undefined; personId?: string | undefined; person?: string | undefined; film?: string | undefined }) => n.personId ?? n.person ?? (n.filmId || n.film) ?? '';
  for (const e of events) if (e.kind === 'winners') for (const r of e.records) if (r.won) settleAwardRumors(g, `${r.awardId}:${r.year}:${r.category}`, idOf(r), rc.now);
  const open = (play.awards ?? []).filter((s) => !s.done && ctx.db.awards[s.awardId] && rc.now > (nominationWeek(ctx.db.awards[s.awardId]!, s.year) ?? rc.now));
  if (!open.length || !rc.rng.chance(ctx.cfg.awards.rumorChance)) return;
  const s = rc.rng.pick(open), b = ctx.db.awards[s.awardId]!, cat = rc.rng.pick(s.categories), w = winnerOf(b, s.year, play.saveSeed, cat);
  const nominee = (id: string) => cat.nominees.find((n) => idOf(n) === id);
  const label = (id: string) => (nominee(id)?.personId ? nameOf(ctx, id) : nominee(id)?.person ?? `‘${films.get(id)?.title ?? nominee(id)?.film ?? 'a film'}’`);
  const winner = idOf(cat.nominees[w]!);
  awardRumor(rc, g, {
    key: `${b.id}:${s.year}:${cat.id}`, settleBy: awardNight(b, s.year), winner, others: [...new Set(cat.nominees.map(idOf))].filter((x) => x !== winner),
    vars: (id) => ({ winner: label(id), category: categoryName(b, cat.id), award: awardName(b), title: films.get(nominee(id)?.filmId ?? '')?.title ?? 'a film' }),
    what: (id) => `${categoryName(b, cat.id)} for ${label(id)}`,
  });
}

// ─── What the studio and the trades say ──────────────────────────────────────

const nameOf = (ctx: SimContext, id: string) => { const p = ctx.db.actors[id] ?? ctx.db.directors[id]; return p ? billedAs(p.name) : 'somebody'; };
export const awardName = (b: AwardBody) => b.shortName ?? b.name;
export const categoryName = (b: AwardBody | undefined, id: string) => b?.categories.find((c) => c.id === id)?.name ?? id.replace(/_/g, ' ');

export interface AwardNews { title: string; body: string; attention: boolean }
export interface AwardStory { key: string; vars: Record<string, string | number>; filmId: string }

/** The memo about an event, from our side of it. */
export function awardMemo(ctx: SimContext, play: PlaySave, films: ReadonlyMap<string, FilmRecord>, e: AwardEvent): AwardNews {
  const b = e.body, who = awardName(b);
  // One sentence a film, however many categories it is in.
  const list = (xs: { cat: string; filmId?: string | undefined; personId?: string | undefined }[]) => [...new Set(xs.map((x) => x.filmId))].map((id) =>
    `‘${films.get(id ?? '')?.title ?? 'A film'}’: ${xs.filter((x) => x.filmId === id).map((x) => `${categoryName(b, x.cat)}${x.personId ? ` (${nameOf(ctx, x.personId)})` : ''}`).join(', ')}`).join('. ');
  const ours = (id?: string) => !!id && films.get(id)?.studioId === play.studioId;
  if (e.kind === 'nominations') {
    const mine = e.season.categories.flatMap((c) => c.nominees.filter((n) => ours(n.filmId)).map((n) => ({ cat: c.id, ...n })));
    const night = fromWeek(awardNight(b, e.year));
    return mine.length
      ? { title: `${mine.length === 1 ? 'A nomination' : `${mine.length} nominations`} at ${who}`, body: `${list(mine)}. The winners are named in week ${night.week}. The Awards page follows the race.`, attention: true }
      : { title: `Nothing for us at ${who}`, body: `The nominees for the films of ${e.year} are out, and none of them is ours. The Awards page has the full list.`, attention: false };
  }
  const won = e.records.filter((r) => r.won && ours(r.filmId)), up = e.season.categories.reduce((n, c) => n + c.nominees.filter((x) => ours(x.filmId)).length, 0);
  const pic = e.records.find((r) => r.won && b.categories.find((c) => c.id === r.category)?.for === 'picture');
  const top = pic ? ` ${categoryName(b, pic.category)} went to ‘${films.get(pic.filmId ?? '')?.title ?? pic.film ?? 'another film'}’.` : '';
  if (won.length) return { title: `${won.length === 1 ? 'We won' : `We won ${won.length}`} at ${who}`, body: `${list(won.map((r) => ({ cat: r.category, filmId: r.filmId, personId: r.personId })))}.${won.some((r) => r === pic) ? '' : top}`, attention: true };
  if (b.nominations !== undefined && up) return { title: `Empty-handed at ${who}`, body: `${up === 1 ? 'Our one nomination' : `Our ${up} nominations`} came to nothing.${top}`, attention: true };
  return { title: `${who[0]!.toUpperCase()}${who.slice(1)}: the winners`, body: `Nothing for us this time.${top} The Awards page has them all.`, attention: false };
}
const fromWeek = (w: number) => ({ year: Math.floor(w / 52), week: (w % 52) + 1 });

/** What the trades print about an event: words come from headlines.json. */
export function awardStories(ctx: SimContext, films: ReadonlyMap<string, FilmRecord>, seed: string, e: AwardEvent): AwardStory[] {
  const b = e.body, out: AwardStory[] = [], award = awardName(b);
  const base = (filmId: string) => { const f = films.get(filmId); return { award, Award: award[0]!.toUpperCase() + award.slice(1), trophy: b.trophy, year: e.year, title: f?.title ?? '', studio: ctx.db.studios[f?.studioId ?? '']?.name ?? 'an independent' }; };
  const picture = b.categories.find((c) => c.for === 'picture' && !c.genre);
  const cat = e.season.categories.find((c) => c.id === picture?.id);
  if (e.kind === 'nominations') {
    const count = new Map<string, number>();
    for (const c of e.season.categories) for (const id of new Set(c.nominees.flatMap((n) => n.filmId || []))) count.set(id, (count.get(id) ?? 0) + 1);
    const lead = [...count].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1))[0];
    if (lead && lead[1] > 1) out.push({ key: 'awards_nominations', vars: { ...base(lead[0]), count: lead[1] }, filmId: lead[0] });
    // The snub: the best-reviewed film of the year left out of the big one.
    const snub = cat && [...eligibleFilms(b, [...films.values()], e.year)].filter((f) => f.criticScore >= 85 && !cat.nominees.some((n) => n.filmId === f.id)).sort((x, y) => y.criticScore - x.criticScore || (x.id < y.id ? -1 : 1))[0];
    if (snub) out.push({ key: 'awards_snub', vars: { ...base(snub.id), critics: snub.criticScore }, filmId: snub.id });
    return out;
  }
  const win = (id: string | undefined) => e.records.find((r) => r.won && r.category === id);
  const top = win(picture?.id);
  if (top?.filmId) {
    const odds = cat && b.nominations !== undefined ? raceOdds(b, e.year, seed, cat, raceWeek(b, e.year, awardNight(b, e.year) - 1)) : undefined;
    const fav = odds ? cat!.nominees[odds.indexOf(Math.max(...odds))] : undefined;
    const upset = fav && fav.filmId !== top.filmId && films.has(fav.filmId);
    out.push({ key: upset ? 'awards_upset' : 'awards_picture', vars: { ...base(top.filmId), favourite: upset ? films.get(fav.filmId)?.title ?? '' : '' }, filmId: top.filmId });
  }
  const person = e.records.filter((r) => r.won && r.personId && r.filmId).map((r) => ({ r, c: b.categories.find((c) => c.id === r.category)! })).find((x) => x.c.for === (e.year % 2 ? 'lead' : 'director'));
  if (person) out.push({ key: 'awards_person', vars: { ...base(person.r.filmId!), person: nameOf(ctx, person.r.personId!), category: person.c.name }, filmId: person.r.filmId! });
  return out;
}

/** The race for the top prize has a new favourite this week. */
export function raceStories(ctx: SimContext, play: PlaySave, films: ReadonlyMap<string, FilmRecord>): AwardStory[] {
  const now = absWeek(play.date);
  return (play.awards ?? []).flatMap((s) => {
    const b = ctx.db.awards[s.awardId];
    if (s.done || !b || nominationWeek(b, s.year) === now) return [];
    const picture = b.categories.find((c) => c.for === 'picture' && !c.genre), cat = s.categories.find((c) => c.id === picture?.id);
    if (!cat) return [];
    const lead = (week: number) => { const at = standings(b, s.year, play.saveSeed, cat, raceWeek(b, s.year, week)); return cat.nominees[at.indexOf(Math.max(...at))]!.filmId; };
    const is = lead(now), was = lead(now - 1);
    if (is === was || !films.has(is) || !films.has(was)) return [];
    const f = films.get(is);
    return [{ key: 'awards_race', vars: { award: awardName(b), trophy: b.trophy, title: f?.title ?? '', studio: ctx.db.studios[f?.studioId ?? '']?.name ?? 'an independent', old: films.get(was)?.title ?? '' }, filmId: is }];
  });
}
