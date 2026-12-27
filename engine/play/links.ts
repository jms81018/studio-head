/**
 * Stories that run through films and shows (docs/proposals/television.md, T2): one timeline of everything a character has been in,
 * what one title hands to the next, and a season's big moments. What carries over is always shown; its effect on openings and
 * premieres is off until the owner has seen it measured (tv.links.enabled).
 */
import { absWeek, fromAbsWeek } from '../ai/bots';
import type { SaveWorld } from '../save/save';
import { historyFilms } from '../world/records';
import { worldwide } from '../world/history';
import type { SimContext } from '../sim/quality';
import { clamp } from '../sim/util';
import { canonOf, promisesKeptBy, type StoryPromise } from './canon';
import { showLock } from './rightsDeals';
import { characterPool, charactersOf, characterStatus, poolCharacter, type PoolCharacter } from './characters';
import { lastPortrayal } from './portrayal';
import type { PlaySave, Production } from './state';
import { sharesUniverse } from './shared';
import { liveShows, regularFee, seasonOf, type Season, type Show } from './tv';

export type Homework = 'alone' | 'better' | 'essential';
export const HOMEWORK: Record<Homework, string> = { alone: 'Stands alone', better: 'Better if you’ve seen the last one', essential: 'You need to have seen it' };
export type MomentKind = 'guest' | 'crossover' | 'death' | 'cliffhanger' | 'leads_into';
export const MOMENTS: Record<MomentKind, string> = { guest: 'A guest from our films', crossover: 'Crossover week', death: 'A death', cliffhanger: 'Cliffhanger ending', leads_into: 'Leads into a film' };
export interface Moment {
  kind: MomentKind;
  /** The episode it is in. */
  ep: number;
  /** A character (guest, death), another show (crossover) or a film in production (leads into). */
  who?: string; with?: string;
  /** The guest's actor, and what they were paid. */
  personId?: string; fee?: number;
  done?: true;
}

export interface Entry {
  id: string; kind: 'film' | 'season'; title: string; week: number; characters: string[];
  state: 'out' | 'running' | 'coming';
  /** How well liked (−1 to 1) and how widely seen (0 to 1), once it is out. */
  liked?: number; seen?: number;
}

const castOf = (s: Show) => Object.values(s.characters ?? {});
const avg = (x: Season) => x.level.reduce((a, b) => a + b, 0) / Math.max(1, x.level.length);
const seasonEnd = (s: Season) => s.start + s.order + 1;

/** Everything with a pool character in it, oldest first. */
export function timeline(ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>): Entry[] {
  const now = absWeek(play.date), out: Entry[] = [];
  const book = historyFilms(ctx.db, world, play.startYear);
  const top = new Map<number, number>();
  for (const f of book) top.set(f.year, Math.max(top.get(f.year) ?? 1, worldwide(f)));
  const made = new Map(charactersOf(play).made.flatMap((m) => (m.from ? [[`${m.from.filmId}|${m.from.as}`, m.id] as const] : [])));
  for (const f of book) {
    const characters = f.credits.flatMap((c) => { const id = c.characterId ?? made.get(`${f.id}|${c.as}`); return id && c.role !== 'cameo' ? [id] : []; });
    const week = absWeek({ year: f.year, week: f.week });
    if (characters.length && week <= now) out.push({ id: f.id, kind: 'film', title: f.title, week, characters: [...new Set(characters)], state: 'out', liked: clamp((f.audienceScore - 60) / 25, -1, 1), seen: Math.sqrt(worldwide(f) / top.get(f.year)!) });
  }
  for (const p of play.slate) {
    const characters = p.cast.flatMap((c) => (c.characterId && c.role !== 'cameo' ? [c.characterId] : []));
    if (!p.result && characters.length) out.push({ id: p.id, kind: 'film', title: p.pitch.script.title, week: absWeek(p.release), characters, state: 'coming' });
  }
  for (const s of play.tv?.shows ?? []) {
    for (const x of s.seasons) {
      const characters = x.who ?? castOf(s);
      if (!x.order || !characters.length) continue;
      const last = x === seasonOf(s), running = last && s.state === 'air', coming = last && s.state === 'ordered';
      out.push({ id: `${s.id}.${x.n}`, kind: 'season', title: `${s.title}, season ${x.n}`, week: x.start, characters, state: coming ? 'coming' : running ? 'running' : 'out',
        ...(x.level.length ? { liked: clamp((x.quality - 60) / 25, -1, 1), seen: clamp(avg(x) * 0.5, 0, 1) } : {}) });
    }
  }
  return out.sort((a, b) => a.week - b.week || a.id.localeCompare(b.id));
}

export interface LeadIn { from: Entry; /** −1 to 1: liked, seen and recent. */ strength: number }
/** The last thing audiences saw these characters in, and how much of its audience comes along. */
export function leadIn(ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>, characters: readonly string[], week: number, self?: string, entries = timeline(ctx, play, world)): LeadIn | undefined {
  const who = new Set(characters);
  const seen = entries.filter((e) => e.state !== 'coming' && e.liked !== undefined && e.week < week && e.id !== self && (!self || !e.id.startsWith(`${self}.`)));
  // The same people, or failing that another corner of the same universe, which counts for less.
  const people = seen.filter((e) => e.characters.some((c) => who.has(c))).at(-1);
  const from = people ?? (characters.length ? seen.filter((e) => sharesUniverse(ctx, play, characters, e.characters)).at(-1) : undefined);
  if (!from) return undefined;
  const fade = clamp(1 - (week - from.week) / ctx.cfg.tv.links.fadeWeeks, 0, 1);
  return { from, strength: from.liked! * from.seen! * fade * (people ? 1 : ctx.cfg.tv.links.universe) };
}

/** The setup a season makes for this film: in place, or not yet shown. */
export function setupsFor(play: PlaySave, filmId: string, week: number): { show: Show; ready: boolean }[] {
  return (play.tv?.shows ?? []).flatMap((show) => show.seasons.flatMap((x) => (x.moments ?? []).filter((m) => m.kind === 'leads_into' && m.with === filmId)
    .map((m) => ({ show, ready: !!m.done || (show.state !== 'over' && show.state !== 'passed' && x.start + m.ep - 1 <= week) }))));
}

/** What the last title does to a film's opening, in hype points, and why. The points only count while links are on. */
export function filmLink(ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>, p: Pick<Production, 'id' | 'cast' | 'release' | 'homework'>, entries?: Entry[]): { lead: LeadIn; points: number; setups: { show: Show; ready: boolean }[] } | undefined {
  const c = ctx.cfg.tv.links, week = absWeek(p.release);
  const lead = leadIn(ctx, play, world, p.cast.flatMap((x) => (x.characterId ? [x.characterId] : [])), week, p.id, entries);
  const setups = setupsFor(play, p.id, week);
  if (!lead) return undefined;
  const k = c.homework[p.homework ?? 'better']!;
  const broken = setups.some((s) => !s.ready) ? c.broken : 0;
  const paid = setups.length && !broken && lead.strength > 0 ? c.setup : 0;
  return { lead, setups, points: Math.round(clamp(lead.strength * k.gain * c.points - (1 - lead.from.seen!) * k.newcomers + paid - broken, -c.points, c.points) * 10) / 10 };
}
/** The slate with each coming film's link points brought up to date, so the estimates, the hype meter and opening night agree. The same slate while links are off. */
export function linkedSlate(ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>): Production[] {
  if (!ctx.cfg.tv.links.enabled) return play.slate;
  // Reading back through every film and show is slow, so once for the whole slate.
  const entries = play.slate.some((p) => !p.result) ? timeline(ctx, play, world) : [];
  return play.slate.map((p) => {
    if (p.result) return p;
    const { linked: was, ...rest } = p, linked = filmLink(ctx, play, world, p, entries)?.points ?? 0;
    return linked === (was ?? 0) ? p : { ...rest, ...(linked ? { linked } : {}) };
  });
}
/** How much a film leans on the title before it. */
export function setHomework(ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>, filmId: string, homework: Homework): PlaySave {
  const p = play.slate.find((x) => x.id === filmId);
  if (!p || p.result) throw new Error('That film has already opened.');
  if (absWeek(p.release) - absWeek(play.date) < 1) throw new Error('It is too late to change the story.');
  const next = { ...play, slate: play.slate.map((x) => (x.id === filmId ? { ...x, homework } : x)) };
  return { ...next, slate: linkedSlate(ctx, next, world) };
}

/** How a show's first episode of a season is lifted or held back by what came before. 1 while links are off. */
export function premiereLift(ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>, s: Show): number {
  if (!ctx.cfg.tv.links.enabled || !castOf(s).length) return 1;
  const lead = leadIn(ctx, play, world, castOf(s), absWeek(play.date), s.id);
  return 1 + (lead?.strength ?? 0) * ctx.cfg.tv.links.premiere;
}

// ─── Characters in shows ────────────────────────────────────────────────────

/** Who can be a regular's character: ours to use, alive and not in another running show. */
export function showCharacters(ctx: SimContext, play: PlaySave): PoolCharacter[] {
  const used = new Set(liveShows(play).flatMap(castOf));
  return characterPool(ctx, play).filter((c) => !used.has(c.id) && !showLock(ctx, play, c.id) && characterStatus(ctx, play, c.id).status !== 'dead');
}

// ─── A season's moments ─────────────────────────────────────────────────────

export interface MomentOption { kind: MomentKind; who?: string; with?: string; label: string; personId?: string; fee?: number }
/** What could still happen this season. */
export function momentOptions(ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>, s: Show): MomentOption[] {
  const x = seasonOf(s);
  if (!x?.order || (s.state !== 'ordered' && s.state !== 'air')) return [];
  const booked = x.moments ?? [], mine = new Set(castOf(s)), out: MomentOption[] = [];
  if (booked.length >= ctx.cfg.tv.moments.max || x.level.length >= x.order - 1) return [];
  const has = (k: MomentKind) => booked.some((m) => m.kind === k);
  const name = (id: string) => poolCharacter(ctx, play, id)?.name ?? 'Someone';
  if (!has('guest')) for (const c of characterPool(ctx, play)) {
    if (mine.has(c.id) || showLock(ctx, play, c.id) || characterStatus(ctx, play, c.id).status === 'dead') continue;
    const personId = lastPortrayal(ctx, play, world, c.id)?.personId;
    if (personId && ctx.db.actors[personId] && !s.regulars.includes(personId)) out.push({ kind: 'guest', who: c.id, personId, fee: Math.round(regularFee(ctx, personId, play.date) * ctx.cfg.tv.moments.guestFee), label: `${c.name} visits` });
  }
  if (!has('crossover')) for (const o of liveShows(play)) {
    const y = seasonOf(o)!;
    if (o.id !== s.id && (o.state === 'air' || o.state === 'ordered') && !(y.moments ?? []).some((m) => m.kind === 'crossover') && overlap(x, y)) out.push({ kind: 'crossover', with: o.id, label: `One story with ‘${o.title}’` });
  }
  if (!has('death')) for (const [personId, id] of Object.entries(s.characters ?? {})) if (personId !== s.regulars[0]) out.push({ kind: 'death', who: id, personId, label: `${name(id)} dies` });
  if (!has('cliffhanger') && mine.size && !s.ending) out.push({ kind: 'cliffhanger', label: 'End the season on an open question' });
  if (!has('leads_into')) for (const p of play.slate) if (!p.result && p.cast.some((c) => c.characterId && mine.has(c.characterId))) out.push({ kind: 'leads_into', with: p.id, label: `Set up ‘${p.pitch.script.title}’` });
  return out;
}
/** The first week both seasons are on the air from now on. */
function overlap(a: Season, b: Season): number | undefined {
  const from = Math.max(a.start + a.level.length + 1, b.start + b.level.length + 1), to = Math.min(a.start + a.order, b.start + b.order) - 1;
  return from < to ? from : undefined;
}

/** Book a moment into the running or coming season. */
export function bookMoment(ctx: SimContext, src: PlaySave, world: Pick<SaveWorld, 'films'>, showId: string, o: Pick<MomentOption, 'kind' | 'who' | 'with'>): PlaySave {
  const s = liveShows(src).find((x) => x.id === showId);
  const pick = s && momentOptions(ctx, src, world, s).find((m) => m.kind === o.kind && m.who === o.who && m.with === o.with);
  if (!s || !pick) throw new Error('That can’t be booked this season.');
  const x = seasonOf(s)!, left = x.order - x.level.length;
  const at = (y: Season, week: number) => clamp(week - y.start + 1, y.level.length + 1, y.order);
  const ep = pick.kind === 'cliffhanger' || pick.kind === 'leads_into' ? x.order : x.level.length + Math.max(1, Math.round(left * (pick.kind === 'death' ? 0.75 : 0.5)));
  const add = (id: string, m: Moment, play: PlaySave): PlaySave => ({ ...play, tv: { ...play.tv!, shows: play.tv!.shows.map((y) => (y.id !== id ? y : { ...y, seasons: y.seasons.map((z, i) => (i === y.seasons.length - 1 ? { ...z, moments: [...(z.moments ?? []), m] } : z)) })) } });
  const { label: _l, ...rest } = pick;
  if (pick.kind !== 'crossover') return add(s.id, { ...rest, ep }, src);
  const other = liveShows(src).find((y) => y.id === pick.with)!, y = seasonOf(other)!, week = overlap(x, y)! + 1;
  return add(other.id, { kind: 'crossover', with: s.id, ep: at(y, week) }, add(s.id, { ...rest, ep: at(x, week) }, src));
}
export function dropMoment(src: PlaySave, showId: string, kind: MomentKind): PlaySave {
  const s = liveShows(src).find((x) => x.id === showId), m = s && seasonOf(s)?.moments?.find((x) => x.kind === kind && !x.done);
  if (!s || !m) throw new Error('That has already aired.');
  const without = (id: string, play: PlaySave): PlaySave => ({ ...play, tv: { ...play.tv!, shows: play.tv!.shows.map((y) => (y.id !== id ? y : { ...y, seasons: y.seasons.map((z, i) => (i === y.seasons.length - 1 ? { ...z, moments: (z.moments ?? []).filter((q) => q.kind !== kind || q.done) } : z)) })) } });
  return kind === 'crossover' ? without(m.with!, without(showId, src)) : without(showId, src);
}

export const momentText = (ctx: SimContext, play: PlaySave, m: Moment): string => {
  const who = m.who ? poolCharacter(ctx, play, m.who)?.name ?? 'Someone' : '';
  const film = play.slate.find((p) => p.id === m.with)?.pitch.script.title ?? play.films.find((f) => f.id === m.with)?.title ?? 'a film';
  const show = play.tv?.shows.find((s) => s.id === m.with)?.title ?? 'another show';
  return { guest: `${who} visits`, crossover: `Crossover with ‘${show}’`, death: `${who} dies`, cliffhanger: 'Cliffhanger', leads_into: `Leads into ‘${film}’` }[m.kind];
};

/** Moments in the episode just aired: what they leave behind. Changes `play` and the show. Returns the lift to its viewers and what it cost. */
export function airMoments(ctx: SimContext, play: PlaySave, s: Show): { lift: number; cost: number; aired: Moment[] } {
  const x = seasonOf(s)!, now = absWeek(play.date), c = ctx.cfg.tv.moments;
  const aired = (x.moments ?? []).filter((m) => m.ep === x.level.length + 1 && !m.done);
  let lift = 1, cost = 0;
  for (const m of aired) {
    m.done = true;
    lift *= 1 + (c.lift[m.kind] ?? 0);
    cost += m.fee ?? 0;
    if (m.kind === 'death' && m.who) {
      const st = charactersOf(play);
      play.characters = { ...st, events: [...st.events, { characterId: m.who, status: 'dead', week: now, filmId: s.id, title: s.title }] };
    }
    if (m.kind === 'cliffhanger') {
      const canon = canonOf(play);
      play.canon = { ...canon, promises: [...canon.promises, { id: `${s.id}.${x.n}`, filmId: s.id, title: s.title, text: `Season ${x.n} ended on an open question`, characters: castOf(s), made: now, due: now + ctx.cfg.story.promises.weeks, state: 'open' }] };
    }
  }
  return { lift, cost, aired };
}

/** A season starting with these characters keeps what was promised about them. Changes `play`. */
export function keepPromises(play: PlaySave, s: Show): StoryPromise[] {
  const kept = promisesKeptBy(play, castOf(s));
  if (kept.length) play.canon = { ...canonOf(play), promises: canonOf(play).promises.map((p) => (kept.includes(p) ? { ...p, state: 'kept' as const, by: s.title, week: absWeek(play.date) } : p)) };
  return kept;
}

/** What needs a decision: setups that come too late for their film. */
export function timelineProblems(ctx: SimContext, play: PlaySave): { filmId: string; showId: string; text: string }[] {
  return play.slate.filter((p) => !p.result).flatMap((p) => setupsFor(play, p.id, absWeek(p.release)).filter((x) => !x.ready).map(({ show }) => ({
    filmId: p.id, showId: show.id, text: show.state === 'over' || show.state === 'passed' ? `‘${show.title}’ is off the air before it could set up ‘${p.pitch.script.title}’.`
      : `‘${p.pitch.script.title}’ opens before ‘${show.title}’ sets it up (${fromAbsWeek(seasonEnd(seasonOf(show)!)).year}). Move the film, or drop the setup.` })));
}
