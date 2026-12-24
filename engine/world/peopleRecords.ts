/**
 * Records held by people and studios: biggest weekend, career box office, highest paid, longest run of hits.
 *
 * Everything is worked out from the history book, week by week, so the lineage (who held it, from when, who they
 * took it from) is the same however the save got here. Only combined weekends that beat a record are stored
 * (PlaySave.bigWeekends), because the book keeps openings but not later weekends.
 *
 * Rules: money is in the dollars of the day. Career and yearly box office count a film once its run is over, so a
 * record never gives away how a film still in theaters will end. The first year of data sets the bar quietly:
 * whoever leads at its end is the first holder. Information only: nothing in the simulation reads this.
 */
import type { PeopleRecord } from '../model/entities';
import type { Database } from '../model/pack';
import type { FilmRecord, GameDate } from '../model/world';
import type { SaveWorld } from '../save/save';
import { filmRecordFromPack, worldwide } from './history';

export type RecordGroup = 'all' | 'female' | 'male';
export const RECORD_GROUPS: { id: RecordGroup; label: string }[] = [{ id: 'all', label: 'Overall' }, { id: 'female', label: 'Women' }, { id: 'male', label: 'Men' }];

/** A combined weekend that beat a record when it happened. Stored in the save. */
export interface BigWeekend { record: string; id: string; week: number; value: number; films: string[] }

/** One holder's time at the top. */
export interface HolderReign {
  id: string;
  value: number;
  /** Absolute week they took it, and when they last pushed it higher. */
  from: number;
  raised: number;
  until?: number;
  /** Who they took it from, and the mark they beat. */
  previous?: { id: string; value: number };
  /** The film that set the mark (none for career and yearly totals). */
  filmId?: string;
}

/** Something that happened to a record in a given week. */
export interface RecordEvent { week: number; record: string; group: RecordGroup; kind: 'taken' | 'raised' | 'near'; id: string; value: number; old?: { id: string; value: number; from: number }; filmId?: string }

/** Who produced a film: the pack says so, and the player's own count for the player. */
export const producersOf = (db: Database, f: Pick<FilmRecord, 'id' | 'source'>, you: string): string[] => (f.source === 'player' ? [you] : db.films[f.id]?.producers ?? []);

const week = (d: { year: number; week: number }) => d.year * 52 + d.week - 1;
export const recordDate = (w: number): GameDate => ({ year: Math.floor(w / 52), week: (w % 52) + 1 });

interface Tally { best: Map<string, number>; near: Set<string>; since?: number; reigns: Partial<Record<RecordGroup, HolderReign[]>> }

export class PeopleLedger {
  readonly defs: PeopleRecord[];
  private readonly tallies = new Map<string, Tally>();
  /** personId → year → what they earned, and what their films took. */
  readonly pay = new Map<number, Map<string, number>>();
  readonly gross = new Map<number, Map<string, number>>();
  private readonly running = new Map<string, number>();
  readonly events: RecordEvent[] = [];
  /** First year in the book, and the last week worked through. */
  readonly firstYear: number;
  week: number;
  /** How far the world's films have been read. */
  seen = 0;
  lastSeen?: FilmRecord;
  private opened: FilmRecord[] = [];
  private settling: FilmRecord[] = [];
  private settleAt = 0;

  constructor(private db: Database, past: FilmRecord[], private readonly runWeeks: number, readonly you = 'player') {
    // Without producers in the universe there is nobody to hold their records.
    this.defs = Object.values(db.people_records).filter((d) => d.holder !== 'producer' || Object.keys(db.executives).length > 0).sort((a, b) => a.order - b.order);
    for (const d of this.defs) this.tallies.set(d.id, { best: new Map(), near: new Set(), reigns: {} });
    this.opened = past.sort((a, b) => week(a) - week(b) || a.id.localeCompare(b.id));
    this.firstYear = this.opened[0]?.year ?? 0;
    this.week = this.firstYear * 52 - 1;
  }

  /** Works through every week up to `to`. `added`: films released in the game since last time, oldest first. */
  advance(db: Database, added: readonly FilmRecord[], weekends: readonly BigWeekend[], to: number) {
    this.db = db;
    const queue = added.length ? [...this.opened, ...added] : this.opened;
    if (!this.firstYear && queue[0]) { (this as { firstYear: number }).firstYear = queue[0].year; this.week = queue[0].year * 52 - 1; }
    if (!queue.length && !this.settling.length) { this.week = Math.max(this.week, to); return; }
    const byWeek = new Map<number, BigWeekend[]>();
    for (const b of weekends) if (b.week > this.week) (byWeek.get(b.week) ?? byWeek.set(b.week, []).get(b.week)!).push(b);
    let i = 0;
    for (let w = this.week + 1; w <= to; w++) {
      const now: FilmRecord[] = [];
      while (i < queue.length && week(queue[i]!) <= w) now.push(queue[i++]!);
      if (now.length) this.open(now, w);
      for (const b of byWeek.get(w) ?? []) this.offer(b.record, b.id, b.value, w, b.films[0]);
      while (this.settleAt < this.settling.length && week(this.settling[this.settleAt]!) + this.runWeeks <= w) this.settle(this.settling[this.settleAt++]!, w);
      if (this.settleAt > 500) { this.settling = this.settling.slice(this.settleAt); this.settleAt = 0; }
    }
    this.opened = queue.slice(i);
    this.week = Math.max(this.week, to);
  }

  /** Who a film counts for, under one record. */
  private holders(def: PeopleRecord, f: FilmRecord): string[] {
    if (def.holder === 'studio') return [f.studioId];
    if (def.holder === 'producer') return producersOf(this.db, f, this.you);
    const ids = f.credits.filter((c) => (def.holder === 'director' ? c.role === 'director' : c.role !== 'director' && def.roles.includes(c.role))).map((c) => c.personId);
    return [...new Set(ids)];
  }

  private open(films: FilmRecord[], w: number) {
    for (const f of films) {
      this.settling.push(f);
      for (const c of f.credits) if (c.fee) add(this.pay, f.year, c.personId, c.fee);
    }
    for (const def of this.defs) {
      if (def.measure === 'weekend') {
        const sums = new Map<string, { v: number; film: string }>();
        for (const f of films) for (const id of this.holders(def, f)) { const s = sums.get(id); sums.set(id, { v: (s?.v ?? 0) + f.opening, film: s?.film ?? f.id }); }
        for (const [id, s] of sums) this.offer(def.id, id, s.v, w, s.film);
      } else if (def.measure === 'films_year') {
        for (const f of films) for (const id of this.holders(def, f)) this.offer(def.id, id, this.bump(`${def.id}|${f.year}|${id}`, 1), w, f.id);
      } else if (def.measure === 'fee' || def.measure === 'fee_year') {
        for (const f of films) for (const id of this.holders(def, f)) {
          const fee = f.credits.filter((c) => c.personId === id).reduce((s, c) => s + (c.fee ?? 0), 0);
          if (fee) this.offer(def.id, id, def.measure === 'fee' ? fee : this.bump(`${def.id}|${f.year}|${id}`, fee), w, f.id);
        }
      }
    }
  }

  private settle(f: FilmRecord, w: number) {
    const gross = worldwide(f);
    for (const id of new Set([f.studioId, ...f.credits.filter((c) => c.role !== 'cameo' && c.role !== 'ensemble').map((c) => c.personId)])) add(this.gross, f.year, id, gross);
    for (const def of this.defs) {
      if (def.measure === 'career' || def.measure === 'year') {
        for (const id of this.holders(def, f)) this.offer(def.id, id, this.bump(def.measure === 'career' ? `${def.id}|${id}` : `${def.id}|${f.year}|${id}`, gross), w, f.id);
      } else if (def.measure === 'streak' && f.budget > 0) {
        for (const id of this.holders(def, f)) {
          const key = `${def.id}|${id}`;
          if (gross >= def.hitAt * f.budget) this.offer(def.id, id, this.bump(key, 1), w, f.id);
          else this.running.set(key, 0);
        }
      }
    }
  }

  private bump(key: string, by: number) { const v = (this.running.get(key) ?? 0) + by; this.running.set(key, v); return v; }

  private inGroup(id: string, g: RecordGroup) { return g === 'all' || (this.db.actors[id] ?? this.db.directors[id])?.gender === g; }

  private offer(record: string, id: string, value: number, w: number, filmId?: string) {
    const t = this.tallies.get(record);
    if (!t || value <= 0) return;
    const def = this.db.people_records[record] ?? this.defs.find((d) => d.id === record)!;
    t.since ??= w;
    const quiet = w < t.since + 52;
    if (value > (t.best.get(id) ?? 0)) t.best.set(id, value);
    for (const group of def.holder === 'studio' || def.holder === 'producer' ? (['all'] as const) : (['all', 'female', 'male'] as const)) {
      if (!this.inGroup(id, group)) continue;
      const reigns = (t.reigns[group] ??= []);
      const cur = reigns.at(-1);
      if (!cur || quiet) {
        if (!cur || value > cur.value) t.reigns[group] = [{ id, value, from: w, raised: w, ...(filmId ? { filmId } : {}) }];
        continue;
      }
      if (value > cur.value) {
        const old = { id: cur.id, value: cur.value, from: cur.from };
        if (cur.id === id) { cur.value = value; cur.raised = w; if (filmId) cur.filmId = filmId; } else {
          cur.until = w;
          reigns.push({ id, value, from: w, raised: w, previous: { id: old.id, value: old.value }, ...(filmId ? { filmId } : {}) });
        }
        this.events.push({ week: w, record, group, kind: old.id === id ? 'raised' : 'taken', id, value, old, ...(filmId ? { filmId } : {}) });
      } else if (cur.id !== id && (def.measure === 'career' || def.measure === 'year') && value >= cur.value * def.nearShare) {
        const key = `${group}|${id}|${cur.id}`;
        if (!t.near.has(key)) { t.near.add(key); this.events.push({ week: w, record, group, kind: 'near', id, value, old: { id: cur.id, value: cur.value, from: cur.from }, ...(filmId ? { filmId } : {}) }); }
      }
    }
  }

  /** Everyone who has held it, oldest first. The last one still does. */
  lineage(record: string, group: RecordGroup = 'all'): readonly HolderReign[] { return this.tallies.get(record)?.reigns[group] ?? []; }
  standing(record: string, group: RecordGroup = 'all'): HolderReign | undefined { return this.lineage(record, group).at(-1); }
  /** Their own best mark so far, or for careers and runs of hits, where they stand now. */
  mark(record: string, id: string): number { return this.tallies.get(record)?.best.get(id) ?? 0; }

  /** Where a run of hits stands now, or a year's running count. */
  current(record: string, id: string, year?: number): number { return this.running.get(year === undefined ? `${record}|${id}` : `${record}|${year}|${id}`) ?? 0; }

  /** The best marks, one per person. */
  top(record: string, group: RecordGroup = 'all', limit = 10): { id: string; value: number }[] {
    return [...(this.tallies.get(record)?.best ?? [])].filter(([id]) => this.inGroup(id, group)).map(([id, value]) => ({ id, value }))
      .sort((a, b) => b.value - a.value || a.id.localeCompare(b.id)).slice(0, limit);
  }

  /** Someone's records: standing ones, and ones they used to hold. Overall first; a women's or men's record only when they don't hold the overall one. */
  held(id: string): { def: PeopleRecord; group: RecordGroup; reign: HolderReign; standing: boolean }[] {
    const out: { def: PeopleRecord; group: RecordGroup; reign: HolderReign; standing: boolean }[] = [];
    for (const def of this.defs) {
      for (const group of ['all', 'female', 'male'] as const) {
        const line = this.lineage(def.id, group);
        const reign = [...line].reverse().find((r) => r.id === id);
        if (reign) { out.push({ def, group, reign, standing: reign === line.at(-1) }); if (group === 'all' && reign === line.at(-1)) break; }
      }
    }
    return out.sort((a, b) => Number(b.standing) - Number(a.standing));
  }

  /** What people were paid in a year, or what their films took worldwide (finished runs), biggest first. */
  yearList(what: 'pay' | 'gross', year: number, group: RecordGroup, keep: (id: string) => boolean, limit = 15) {
    return [...(this[what].get(year) ?? [])].filter(([id]) => keep(id) && this.inGroup(id, group)).map(([id, value]) => ({ id, value }))
      .sort((a, b) => b.value - a.value || a.id.localeCompare(b.id)).slice(0, limit);
  }

  /** The chasers closest to a standing career or yearly record. */
  watch(limit = 3): { def: PeopleRecord; id: string; value: number; holder: HolderReign }[] {
    const out = [];
    for (const def of this.defs) {
      if (def.measure !== 'career') continue;
      const holder = this.standing(def.id);
      const next = holder && this.top(def.id, 'all', 2).find((x) => x.id !== holder.id);
      if (holder && next && next.value >= holder.value * 0.8) out.push({ def, ...next, holder });
    }
    return out.sort((a, b) => b.value / b.holder.value - a.value / a.holder.value).slice(0, limit);
  }
}

function add(m: Map<number, Map<string, number>>, year: number, id: string, v: number) {
  const y = m.get(year) ?? m.set(year, new Map()).get(year)!;
  y.set(id, (y.get(id) ?? 0) + v);
}

/** One ledger per universe and start year, carried forward week by week and rebuilt when the save isn't the one it knows. */
const cache = new WeakMap<object, Map<number, PeopleLedger>>();
export function peopleLedger(ctx: { db: Database; cfg: { pipeline: { maxRunWeeks: number } } }, world: Pick<SaveWorld, 'films'>, play: { startYear: number; date: GameDate; bigWeekends?: BigWeekend[]; player?: { personId?: string } }, date: GameDate = play.date): PeopleLedger {
  const to = week(date);
  const byYear = cache.get(ctx.db.films) ?? cache.set(ctx.db.films, new Map()).get(ctx.db.films)!;
  let led = byYear.get(play.startYear);
  const films = world.films as FilmRecord[];
  const you = play.player?.personId ?? 'player';
  if (!led || led.you !== you || led.week > to || led.seen > films.length || (led.seen > 0 && films[led.seen - 1] !== led.lastSeen)) {
    led = new PeopleLedger(ctx.db, Object.values(ctx.db.films).filter((f) => f.year < play.startYear).map(filmRecordFromPack), ctx.cfg.pipeline.maxRunWeeks, you);
    byYear.set(play.startYear, led);
  }
  if (led.week < to || led.seen < films.length) {
    led.advance(ctx.db, films.slice(led.seen), play.bigWeekends ?? [], to);
    led.seen = films.length;
    led.lastSeen = films.at(-1);
  }
  return led;
}
