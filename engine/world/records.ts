/**
 * Record histories: who held each all-time record, from when, until whom.
 *
 * Records are kept the way the trades keep them, in the dollars of the day: a record falls when a
 * film's number beats the standing one. Everything is computed from the history book (pack films
 * and every film released in the game), so nothing extra is stored in saves.
 */
import type { Database } from '../model/pack';
import type { FilmRecord, GameDate } from '../model/world';
import type { SaveWorld } from '../save/save';
import { filmRecordFromPack, worldwide } from './history';

export type RecordKind = 'opening' | 'worldwide' | 'domestic' | 'critic' | 'audience';

export const RECORD_KINDS: { kind: RecordKind; label: string; money: boolean }[] = [
  { kind: 'opening', label: 'Biggest opening weekend', money: true },
  { kind: 'domestic', label: 'Biggest domestic gross', money: true },
  { kind: 'worldwide', label: 'Biggest worldwide gross', money: true },
  { kind: 'critic', label: 'Best reviewed', money: false },
  { kind: 'audience', label: 'Best loved by audiences', money: false },
];

export function recordValue(f: FilmRecord, kind: RecordKind): number {
  switch (kind) {
    case 'opening': return f.opening;
    case 'domestic': return f.domestic;
    case 'worldwide': return worldwide(f);
    case 'critic': return f.criticScore;
    case 'audience': return f.audienceScore;
  }
}

/** One record holder's time at the top. */
export interface RecordReign {
  film: FilmRecord;
  value: number;
  /** Release date of the film that set it. */
  from: GameDate;
  /** When the next film took it (absent: still standing). */
  until?: GameDate;
  /** The film it took the record from. */
  previous?: FilmRecord;
}

const dateOf = (f: FilmRecord): GameDate => ({ year: f.year, week: f.week });
const order = (a: FilmRecord, b: FilmRecord) => a.year - b.year || a.week - b.week || a.id.localeCompare(b.id);

/**
 * Every film that set a record of this kind, oldest first. `filter` narrows the field
 * (e.g. one genre), so genre records come from the same function.
 */
export function recordLineage(films: readonly FilmRecord[], kind: RecordKind, filter?: (f: FilmRecord) => boolean): RecordReign[] {
  const field = films.filter((f) => (filter ? filter(f) : true) && recordValue(f, kind) > 0).sort(order);
  const out: RecordReign[] = [];
  // The book has a first year; whatever came before it is unknown. The best film of that first year
  // is the first holder, rather than every film that topped the ones before it that year.
  const firstYear = field[0]?.year;
  const opener = field.filter((f) => f.year === firstYear).reduce<FilmRecord | undefined>((best, f) => (!best || recordValue(f, kind) > recordValue(best, kind) ? f : best), undefined);
  if (opener) out.push({ film: opener, value: recordValue(opener, kind), from: dateOf(opener) });
  for (const film of field) {
    if (film.year === firstYear) continue;
    const value = recordValue(film, kind);
    const cur = out.at(-1);
    if (cur && value <= cur.value) continue;
    if (cur) cur.until = dateOf(film);
    out.push({ film, value, from: dateOf(film), ...(cur ? { previous: cur.film } : {}) });
  }
  return out;
}

/** The standing record, ignoring one film (to ask "has this film beaten everyone else?"). */
export function standingRecord(films: readonly FilmRecord[], kind: RecordKind, except?: string): { film: FilmRecord; value: number } | undefined {
  let best: { film: FilmRecord; value: number } | undefined;
  for (const film of films) {
    if (film.id === except) continue;
    const value = recordValue(film, kind);
    if (!best || value > best.value || (value === best.value && order(film, best.film) < 0)) best = { film, value };
  }
  return best;
}

/** Years (rounded down) between two dates. */
export const yearsBetween = (a: GameDate, b: GameDate) => Math.floor((b.year * 52 + b.week - (a.year * 52 + a.week)) / 52);

/**
 * The whole history book as a flat list: pack films released before the game began, plus every
 * film released in the game. Cached per (content, world films), so calling it every week is cheap.
 */
const bookCache = new WeakMap<Database, WeakMap<readonly FilmRecord[], Map<number, FilmRecord[]>>>();
export function historyFilms(db: Database, world: Pick<SaveWorld, 'films'>, startYear: number): FilmRecord[] {
  let byWorld = bookCache.get(db);
  if (!byWorld) bookCache.set(db, (byWorld = new WeakMap()));
  let byYear = byWorld.get(world.films);
  if (!byYear) byWorld.set(world.films, (byYear = new Map()));
  let out = byYear.get(startYear);
  if (!out) {
    out = [...Object.values(db.films).filter((f) => f.year < startYear).map(filmRecordFromPack), ...world.films];
    byYear.set(startYear, out);
  }
  return out;
}

/** Record setters, and the biggest worldwide gross of each year. Cached per film list. */
const notableCache = new WeakMap<readonly FilmRecord[], { setters: Map<string, RecordKind>; yearTop: Map<number, number>; yearRank: Map<string, number> }>();
function notables(films: readonly FilmRecord[]) {
  let n = notableCache.get(films);
  if (!n) {
    const setters = new Map<string, RecordKind>();
    for (const { kind } of RECORD_KINDS) for (const r of recordLineage(films, kind)) if (!setters.has(r.film.id)) setters.set(r.film.id, kind);
    // A film's size relative to the biggest film of its own year, so old and new compete fairly.
    const yearTop = new Map<number, number>();
    for (const f of films) yearTop.set(f.year, Math.max(yearTop.get(f.year) ?? 0, worldwide(f)));
    // Each film's place in its own year's worldwide chart (0 = the year's biggest).
    const byYear = new Map<number, FilmRecord[]>();
    for (const f of films) (byYear.get(f.year) ?? byYear.set(f.year, []).get(f.year)!).push(f);
    const yearRank = new Map<string, number>();
    for (const list of byYear.values()) list.sort((a, b) => worldwide(b) - worldwide(a) || order(a, b)).forEach((f, i) => yearRank.set(f.id, i));
    notableCache.set(films, (n = { setters, yearTop, yearRank }));
  }
  return n;
}

/** A film from this week in an earlier year, worth a paragraph in the paper. */
export interface ThisWeekInHistory {
  film: FilmRecord;
  yearsAgo: number;
  /** Set when the film set a record that week. */
  record?: RecordKind;
}

/** A film worth remembering: a record setter, one of its year's top grossers, a critics' darling, or one of the player's. */
export const HISTORY_TOP_OF_YEAR = 5;
export const HISTORY_CRITIC_DARLING = 90;

/**
 * Picks the most notable film released in this week of an earlier year: record setters and the
 * player's own films first, round anniversaries next, then the biggest grosses (relative to their
 * year). Only notable films count, so a week where nothing much opened returns nothing and the
 * paper leaves the box out. Deterministic, so the paper says the same thing on a reload.
 */
export function thisWeekInHistory(films: readonly FilmRecord[], date: GameDate, playerStudioId?: string): ThisWeekInHistory | undefined {
  const candidates = films.filter((f) => f.week === date.week && f.year < date.year && worldwide(f) > 0);
  if (!candidates.length) return undefined;
  const { setters, yearTop, yearRank } = notables(films);
  let best: { f: FilmRecord; score: number } | undefined;
  for (const f of candidates) {
    const notable = setters.has(f.id) || f.studioId === playerStudioId || (yearRank.get(f.id) ?? Infinity) < HISTORY_TOP_OF_YEAR
      || f.criticScore >= HISTORY_CRITIC_DARLING;
    if (!notable) continue;
    const yearsAgo = date.year - f.year;
    const score = worldwide(f) / Math.max(1, yearTop.get(f.year) ?? 1)
      + (setters.has(f.id) ? 1.5 : 0)
      + (f.studioId === playerStudioId ? 1 : 0)
      + (yearsAgo % 10 === 0 ? 0.6 : yearsAgo % 5 === 0 ? 0.3 : 0)
      + (f.criticScore >= 85 ? 0.3 : 0);
    if (!best || score > best.score || (score === best.score && order(f, best.f) < 0)) best = { f, score };
  }
  if (!best) return undefined;
  const film = best.f;
  const record = setters.get(film.id);
  return { film, yearsAgo: date.year - film.year, ...(record ? { record } : {}) };
}
