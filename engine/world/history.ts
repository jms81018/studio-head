import { billedAs } from '../model/entities';
import type { BalanceConfig } from '../config';
import type { Film } from '../model/entities';
import type { Database } from '../model/pack';
import type { FilmRecord, HistoryBook } from '../model/world';
import { convertMoney } from '../sim/economy';

/**
 * The history book holds every released film and award forever.
 * Nothing here is ever compacted; the weekly chronicle is (see chronicle.ts).
 */
export function createHistoryBook(): HistoryBook {
  return { films: [], awards: [] };
}

export function filmRecordFromPack(film: Film): FilmRecord {
  return {
    id: film.id,
    title: film.title,
    year: film.year,
    week: film.week ?? 26,
    studioId: film.studioId,
    genre: film.genre,
    rating: film.rating,
    budget: film.budget,
    opening: film.opening ?? Math.round((film.gross.domestic * 0.22) / 1000) * 1000,
    domestic: film.gross.domestic,
    international: film.gross.international,
    criticScore: film.criticScore,
    audienceScore: film.audienceScore,
    legacy: 0,
    ...(film.minutes ? { minutes: film.minutes } : {}),
    franchiseId: film.franchiseId,
    credits: film.credits.map((c) => ({ ...c })),
    source: 'pack',
  };
}

/** Start a new world's history from the loaded packs' historical films (up to the start year). */
export function seedHistoryFromPacks(db: Database, beforeYear: number): HistoryBook {
  const book = createHistoryBook();
  for (const f of Object.values(db.films)) if (f.year < beforeYear) book.films.push(filmRecordFromPack(f));
  sortFilms(book);
  return book;
}

export function addFilm(book: HistoryBook, film: FilmRecord): void {
  const last = book.films.at(-1);
  book.films.push(film);
  if (last && (last.year > film.year || (last.year === film.year && last.week > film.week))) sortFilms(book);
}

/** Add many films at once (loading a save): one sort instead of one per out-of-order film. */
export function addFilms(book: HistoryBook, films: readonly FilmRecord[]): void {
  book.films.push(...films);
  sortFilms(book);
}

function sortFilms(book: HistoryBook) {
  book.films.sort((a, b) => a.year - b.year || a.week - b.week || a.id.localeCompare(b.id));
}

export const worldwide = (f: FilmRecord) => f.domestic + f.international;

/** Lookup tables over the history book. Cheap to rebuild; never stored in saves. */
export interface HistoryIndex {
  byId: Map<string, FilmRecord>;
  byPerson: Map<string, FilmRecord[]>;
  byFranchise: Map<string, FilmRecord[]>;
  byStudio: Map<string, FilmRecord[]>;
}

export function buildHistoryIndex(book: HistoryBook): HistoryIndex {
  const idx: HistoryIndex = { byId: new Map(), byPerson: new Map(), byFranchise: new Map(), byStudio: new Map() };
  const push = (m: Map<string, FilmRecord[]>, k: string, f: FilmRecord) => {
    const l = m.get(k);
    if (l) l.push(f);
    else m.set(k, [f]);
  };
  for (const f of book.films) {
    idx.byId.set(f.id, f);
    push(idx.byStudio, f.studioId, f);
    if (f.franchiseId) push(idx.byFranchise, f.franchiseId, f);
    for (const personId of new Set(f.credits.map((c) => c.personId))) push(idx.byPerson, personId, f);
  }
  return idx;
}

export interface FilmographyEntry {
  film: FilmRecord;
  roles: FilmRecord['credits'];
}

export function filmography(idx: HistoryIndex, personId: string): FilmographyEntry[] {
  return (idx.byPerson.get(personId) ?? []).map((film) => ({ film, roles: film.credits.filter((c) => c.personId === personId) }));
}

export interface RecordsOptions {
  /** Show money in this year's dollars (ticket-price adjusted). Omit for nominal dollars. */
  adjustToYear?: number;
  limit?: number;
  /** Studio share of gross used for profit/loss (rentals). */
  studioShare?: number;
}

export interface RecordRow {
  film: FilmRecord;
  /** The value the list is ranked by, in the requested dollars (or score points). */
  value: number;
}

export interface AllTimeRecords {
  topWorldwide: RecordRow[];
  topDomestic: RecordRow[];
  topInternational: RecordRow[];
  topOpening: RecordRow[];
  topCritic: RecordRow[];
  topAudience: RecordRow[];
  biggestFlops: RecordRow[];
  /** #1 worldwide film of each year, oldest first. */
  numberOnes: RecordRow[];
}

/** The data behind the all-time records screen. */
export function allTimeRecords(cfg: BalanceConfig, book: HistoryBook, opts: RecordsOptions = {}): AllTimeRecords {
  const limit = opts.limit ?? 10;
  const share = opts.studioShare ?? 0.5;
  const money = (f: FilmRecord, v: number) =>
    opts.adjustToYear === undefined ? v : convertMoney(cfg, v, f.year, opts.adjustToYear, 'ticketPrice');
  const cost = (f: FilmRecord, v: number) =>
    opts.adjustToYear === undefined ? v : convertMoney(cfg, v, f.year, opts.adjustToYear, 'productionCost');

  const top = (value: (f: FilmRecord) => number, asc = false): RecordRow[] => {
    const rows = book.films.map((film) => ({ film, value: value(film) }));
    rows.sort((a, b) => (asc ? a.value - b.value : b.value - a.value) || a.film.id.localeCompare(b.film.id));
    return rows.slice(0, limit);
  };

  const bestByYear = new Map<number, RecordRow>();
  for (const film of book.films) {
    const value = money(film, worldwide(film));
    const cur = bestByYear.get(film.year);
    if (!cur || value > cur.value) bestByYear.set(film.year, { film, value });
  }

  return {
    topWorldwide: top((f) => money(f, worldwide(f))),
    topDomestic: top((f) => money(f, f.domestic)),
    topInternational: top((f) => money(f, f.international)),
    topOpening: top((f) => money(f, f.opening)),
    topCritic: top((f) => f.criticScore),
    topAudience: top((f) => f.audienceScore),
    // Loss = budget − studio share of gross, most negative first. Reported as a positive loss.
    biggestFlops: top((f) => cost(f, f.budget) - money(f, worldwide(f)) * share).filter((r) => r.value > 0),
    numberOnes: [...bestByYear.values()].sort((a, b) => a.film.year - b.film.year),
  };
}

const isLead = (c: { role: string }) => c.role === 'lead' || c.role === 'voice';
/**
 * Who leads a film, for showing its star: from its credits, else from what the pack planned. A planned film's lead may be
 * someone outside the people files, who has a name but no id.
 */
export function leadOnFilm(db: Database, film: Pick<FilmRecord, 'id' | 'credits'>): { id?: string; name: string } | undefined {
  const id = film.credits.find(isLead)?.personId;
  const person = id ? db.actors[id] : undefined;
  if (person) return { id: person.id, name: billedAs(person.name) };
  const planned = db.planned_films[film.id]?.credits.find(isLead);
  return planned && { ...(planned.personId && db.actors[planned.personId] ? { id: planned.personId } : {}), name: planned.name };
}
