/**
 * Who the player is: someone of their own making, or anyone in the database. Information only, with one rule: a player who
 * is an actor or director can't be hired, by rivals or by their own studio.
 */
import type { Executive } from '../model/entities';
import type { Database } from '../model/pack';
import type { FilmRecord, GameDate } from '../model/world';
import { Rng } from '../rng/rng';
import { isWorking } from '../sim/aging';
import type { SimContext } from '../sim/quality';
import { worldwide } from '../world/history';
import { historyFilms } from '../world/records';
import type { SaveWorld } from '../save/save';
import type { MadeFilm, PlaySave } from './state';
import { freshHeadline, moneyText } from './text';

/** The player's id in records and links. */
export const YOU = 'player';

export interface PlayerCharacter {
  /** Set when playing as someone from the database. */
  personId?: string;
  name: string;
  birthYear?: number;
  gender?: string;
  /** What they did before (words only). */
  background?: string;
  /** Their picture as a data URL, when the player chose one. */
  photo?: string;
  since: GameDate;
  /** Who had the job before. */
  succeeded?: string;
}

export type PersonKind = 'actor' | 'director' | 'executive';
export interface Someone { id: string; kind: PersonKind; name: string; gender: string; birthYear: number; debutYear: number; bio: string; portrait?: string | undefined; job: string }

const fullName = (n: { first: string; last: string; billing?: string | undefined }) => n.billing ?? `${n.first} ${n.last}`;

/** Whether someone in executives.json is in the business that year. */
export const execWorking = (x: Executive, year: number) => x.debutYear <= year && (x.retireYear ?? x.birthYear + 85) >= year;
/** Their job at a studio that year, the top one if they had two. */
export const jobIn = (x: Executive, year: number) => [...x.jobs].reverse().find((j) => j.from <= year && (j.to ?? 9999) >= year);
/** When several took over the same year, the biggest title counts. */
const rankOf = (title: string) => (/vice/i.test(title) ? 4 : /chair|chief exec|\bCEO\b/i.test(title) ? 0 : /president|\bhead\b/i.test(title) ? 1 : 2);
/** Who runs a studio that year: the one who took the job last. */
export function headOf(db: Database, studioId: string, year: number): { person: Executive; title: string; from: number } | undefined {
  return Object.values(db.executives).filter((x) => execWorking(x, year) && x.roles.includes('executive'))
    .flatMap((person) => { const j = jobIn(person, year); return j?.studioId === studioId ? [{ person, title: j.title, from: j.from }] : []; })
    .sort((a, b) => b.from - a.from || rankOf(a.title) - rankOf(b.title) || (a.person.id < b.person.id ? -1 : 1))[0];
}

/** Everyone you could be in a year: adults who are alive and working. */
export function playableAs(ctx: SimContext, year: number): Someone[] {
  const out: Someone[] = [];
  const add = (p: { id: string; name: { first: string; last: string; billing?: string | undefined }; gender: string; birthYear: number; debutYear: number; bio: string; portrait?: string | undefined }, kind: PersonKind, job: string) => {
    if (year - p.birthYear >= 18) out.push({ id: p.id, kind, name: fullName(p.name), gender: p.gender, birthYear: p.birthYear, debutYear: p.debutYear, bio: p.bio, portrait: p.portrait, job });
  };
  for (const a of Object.values(ctx.db.actors)) if (isWorking(ctx.cfg, a, year, 0)) add(a, 'actor', 'Actor');
  for (const d of Object.values(ctx.db.directors)) if (isWorking(ctx.cfg, d, year, 0)) add(d, 'director', 'Director');
  for (const x of Object.values(ctx.db.executives)) if (execWorking(x, year)) {
    const j = jobIn(x, year);
    add(x, 'executive', j ? `${j.title}, ${ctx.db.studios[j.studioId]?.shortName ?? ''}` : 'Producer');
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** The database with the player's own person off the market. Cached, because calendars are cached per database. */
const without = new WeakMap<Database, Map<string, Database>>();
export function offMarket(ctx: SimContext, id: string | undefined): SimContext {
  if (!id || !(ctx.db.actors[id] ?? ctx.db.directors[id])) return ctx;
  if ((ctx.db.actors[id] ?? ctx.db.directors[id])!.attachedTo?.length === 0) return ctx;
  const byId = without.get(ctx.db) ?? without.set(ctx.db, new Map()).get(ctx.db)!;
  let db = byId.get(id);
  if (!db) {
    const a = ctx.db.actors[id], d = ctx.db.directors[id];
    db = { ...ctx.db, ...(a ? { actors: { ...ctx.db.actors, [id]: { ...a, attachedTo: [] } } } : {}), ...(d ? { directors: { ...ctx.db.directors, [id]: { ...d, attachedTo: [] } } } : {}) };
    byId.set(id, db);
  }
  return { ...ctx, db };
}

/** A name for anybody: a person, a studio, or the player. */
export function anyName(db: Database, player: PlayerCharacter | undefined, id: string): string {
  if (player && (id === YOU || id === player.personId)) return player.name;
  const p = db.actors[id] ?? db.directors[id] ?? db.executives[id];
  return p ? fullName(p.name) : db.studios[id]?.name ?? (id === YOU ? 'The studio head' : 'an independent');
}

const say = (ctx: SimContext, play: PlaySave, key: string, seed: string, vars: Record<string, string | number>) =>
  freshHeadline(ctx.db, new Rng(`${play.saveSeed}:you:${seed}`), key, { who: play.player!.name, studio: ctx.db.studios[play.studioId]!.name, ...vars }, new Set());

/** Day one. */
export const appointed = (ctx: SimContext, play: PlaySave) =>
  say(ctx, play, play.player!.succeeded ? 'you_succeed' : 'you_appointed', 'start', { old: play.player!.succeeded ?? '', background: (play.player!.background ?? '').toLowerCase() });

/** A run that ended far above or below what it cost puts the studio head's name in the paper. */
export function runNews(ctx: SimContext, play: PlaySave, f: MadeFilm): string | undefined {
  if (!play.player) return undefined;
  const key = f.roi >= 2.5 ? 'you_smash' : f.roi <= 0.5 ? 'you_flop' : undefined;
  return key && say(ctx, play, key, f.id ?? f.title, { title: f.title, gross: moneyText(f.worldwide), n: play.films.length });
}

/** The first week of January: how last year went, by the ledger. */
export function yearNews(ctx: SimContext, play: PlaySave, profit: number, year: number): string | undefined {
  if (!play.player || !play.films.some((f) => f.release.year === year)) return undefined;
  const years = year - play.player.since.year + 1;
  return say(ctx, play, profit >= 0 ? 'you_good_year' : 'you_bad_year', `year${year}`, { year, amount: moneyText(Math.abs(profit)), years });
}

export interface PlayerCareer {
  years: number;
  films: number; hits: number; flops: number; gross: number;
  best?: MadeFilm | undefined; worst?: MadeFilm | undefined;
  /** Work before this job, newest first. */
  before: { film: FilmRecord; as: string }[];
  beforeGross: number;
}
export function playerCareer(ctx: SimContext, play: PlaySave, world: SaveWorld): PlayerCareer {
  const byRoi = [...play.films].sort((a, b) => b.profit - a.profit);
  const id = play.player?.personId;
  const before = id ? historyFilms(ctx.db, world, play.startYear).flatMap((film) => {
    const as = [...film.credits.filter((c) => c.personId === id).map((c) => c.role.replace('_', '-')), ...(ctx.db.films[film.id]?.producers?.includes(id) ? ['producer'] : [])];
    return as.length ? [{ film, as: [...new Set(as)].join(', ') }] : [];
  }).sort((a, b) => b.film.year - a.film.year || b.film.week - a.film.week) : [];
  return {
    years: play.player ? play.date.year - play.player.since.year : play.date.year - play.startYear,
    films: play.films.length, hits: play.films.filter((f) => f.roi >= 1.5).length, flops: play.films.filter((f) => f.profit < 0).length,
    gross: play.films.reduce((s, f) => s + f.worldwide, 0), best: byRoi[0], worst: byRoi.length > 1 ? byRoi.at(-1) : undefined,
    before, beforeGross: before.reduce((s, x) => s + worldwide(x.film), 0),
  };
}
