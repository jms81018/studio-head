/**
 * The character pool: who can be put into a part, who owns them, and what has happened to them.
 * Information only: nothing here changes a film's quality, its takings or its costs.
 * Design: docs/proposals/character-pool.md and rights.md (R1).
 */
import { list } from '../model/pack';
import type { Character } from '../model/entities';
import type { CastSlot, Script } from '../model/production';
import type { FilmRecord } from '../model/world';
import type { SaveWorld } from '../save/save';
import { historyFilms } from '../world/records';
import { worldwide } from '../world/history';
import type { SimContext } from '../sim/quality';
import { scriptParts, type Part, type PartCharacter } from '../sim/parts';
import { clamp } from '../sim/util';
import { absWeek } from '../ai/bots';
import type { PlaySave, Production } from './state';
import { characterFreeYear, filmGrants, grantEnd, onlyFreeVersion, publicYear, rightsOn, traitRights, type TraitRights } from './rights';

export type CharacterStatus = Character['startState']['status'];

/** A character made during a game. It belongs to the player's studio. */
export interface MadeCharacter {
  id: string;
  name: string;
  archetype: Character['archetype'];
  gender?: 'male' | 'female';
  playingAge?: { min: number; max: number };
  traits: string[];
  description: string;
  since: number;
  /** Grown out of a part in one of the studio's films. */
  from?: { filmId: string; as: string };
}
/** What a film did to a character. */
export interface CharacterEvent { characterId: string; status: CharacterStatus; week: number; filmId: string; title: string }
export interface CharactersState { made: MadeCharacter[]; events: CharacterEvent[]; next: number }

const NONE: CharactersState = { made: [], events: [], next: 1 };
export const charactersOf = (play: PlaySave): CharactersState => play.characters ?? NONE;

/** One shape for characters from packs and from this game. */
export interface PoolCharacter {
  id: string;
  name: string;
  archetype: Character['archetype'];
  gender: 'male' | 'female' | 'any';
  playingAge: { min: number; max: number };
  traits: string[];
  description: string;
  /** The comic, film or book they come from. Undefined for someone made up on the spot. */
  source?: { id: string; name: string };
  made?: MadeCharacter;
}

export const ARCHETYPE_NAMES: Record<Character['archetype'], string> = {
  hero: 'Hero', villain: 'Villain', antihero: 'Antihero', sidekick: 'Sidekick', mentor: 'Mentor', love_interest: 'Love interest', comic_relief: 'Comic relief', other: 'Character',
};

export function poolCharacter(ctx: SimContext, play: PlaySave, id: string): PoolCharacter | undefined {
  const c = ctx.db.characters[id];
  if (c) {
    const src = ctx.db.properties[c.propertyId ?? ''] ?? ctx.db.franchises[c.franchiseId ?? ''];
    return {
      id, name: c.name, archetype: c.archetype, gender: c.gender ?? 'any', playingAge: c.playingAge ?? { min: 18, max: 80 }, traits: c.traits, description: c.description,
      ...(src ? { source: { id: src.id, name: src.name } } : {}),
    };
  }
  const m = charactersOf(play).made.find((x) => x.id === id);
  return m && { id, name: m.name, archetype: m.archetype, gender: m.gender ?? 'any', playingAge: m.playingAge ?? { min: 18, max: 80 }, traits: m.traits, description: m.description, made: m };
}

/** Everybody there is, except those whose first appearance is still to come. */
export const characterPool = (ctx: SimContext, play: PlaySave): PoolCharacter[] =>
  [...Object.values(ctx.db.characters).filter((c) => (c.firstAppearance ?? 0) <= play.date.year).map((c) => c.id), ...charactersOf(play).made.map((m) => m.id)]
    .map((id) => poolCharacter(ctx, play, id)!).sort((a, b) => a.name.localeCompare(b.name));

// ─── Rights ─────────────────────────────────────────────────────────────────

export interface CharacterRights {
  /** A studio, a rights holder, or null when nobody owns them. */
  ownerId: string | null;
  ownerName: string;
  /** Who may make films with them now. Empty: only the owner could grant it. */
  studios: string[];
  free: boolean;
  /** The last year of our own license, when it has one. */
  until?: number;
}

export function characterRights(ctx: SimContext, play: PlaySave, id: string): CharacterRights {
  const { db } = ctx;
  if (charactersOf(play).made.some((m) => m.id === id)) return { ownerId: play.studioId, ownerName: db.studios[play.studioId]!.name, studios: [play.studioId], free: false };
  const c = db.characters[id];
  const property = db.properties[c?.propertyId ?? ''];
  const ownerId = property?.holderId ?? db.franchises[c?.franchiseId ?? '']?.ownerStudioId ?? null;
  const holder = db.rights_holders[ownerId ?? ''];
  const publicFrom = c ? characterFreeYear(ctx, c) : undefined;
  const free = !ownerId || holder?.kind === 'public_domain' || (publicFrom ?? Infinity) <= publicYear(play);
  const grants = property ? filmGrants(ctx, play, property.id).filter((g) => !g.characters || g.characters.includes(id)) : [];
  const mine = grants.filter((g) => g.studioId === play.studioId).map((g) => grantEnd(ctx, play, g)?.year);
  const ends = mine.length && ownerId !== play.studioId && mine.every((y) => y !== undefined) ? Math.max(...mine) : undefined;
  return {
    ownerId, ownerName: db.studios[ownerId ?? '']?.name ?? holder?.name ?? 'Nobody', free,
    studios: [...new Set([...(ownerId && db.studios[ownerId] ? [ownerId] : []), ...grants.map((g) => g.studioId)])], ...(ends ? { until: ends } : {}),
  };
}

/** For a character we may use only because they are public domain: what is free and what is still somebody's. */
export function freeVersion(ctx: SimContext, play: PlaySave, id: string): { can: TraitRights[]; not: TraitRights[] } | undefined {
  const c = ctx.db.characters[id], p = ctx.db.properties[c?.propertyId ?? ''];
  if (!c || !p || !c.versions.length || !onlyFreeVersion(ctx, play, p)) return undefined;
  const all = traitRights(ctx, play, c);
  return { can: all.filter((t) => t.free), not: all.filter((t) => !t.free) };
}

/** Why the player's studio can't use this character (undefined = it can). */
export function characterLock(ctx: SimContext, play: PlaySave, id: string): string | undefined {
  if (!rightsOn(play)) return undefined;
  const r = characterRights(ctx, play, id);
  if (r.free || r.studios.includes(play.studioId)) return undefined;
  const by = r.studios.filter((s) => s !== r.ownerId).map((s) => ctx.db.studios[s]?.shortName ?? s);
  return `${r.ownerName} owns them${by.length ? `; ${by.join(' and ')} ${by.length === 1 ? 'has' : 'have'} the rights` : ''}`;
}

/** What the screens say about a character we can use. */
export function rightsNote(ctx: SimContext, play: PlaySave, id: string): string {
  if (!rightsOn(play)) return 'Free to use';
  const lock = characterLock(ctx, play, id);
  if (lock) return lock;
  const r = characterRights(ctx, play, id);
  const sister = ctx.db.rights_holders[r.ownerId ?? '']?.studioId === play.studioId;
  return r.ownerId === play.studioId || (sister && !r.until) ? 'Ours' : r.free ? 'Public domain' : r.until ? `Licensed until the end of ${r.until}` : 'Licensed to us';
}

// ─── Parts ──────────────────────────────────────────────────────────────────

/** Which pool character plays which part: part id → character id. */
export type PartPicks = Record<string, string>;

const asPart = (c: PoolCharacter, was: PartCharacter): PartCharacter => ({
  name: c.name, type: ARCHETYPE_NAMES[c.archetype], gender: c.gender, age: c.playingAge, traits: c.traits.slice(0, 3).map((t) => t.replaceAll('_', ' ')), suits: c.traits,
  // The part's place in the story stays as written: a hero can be this film's villain.
  ...(was.villain ? { villain: true as const } : {}),
});

/** The script's parts with the chosen characters in them. The tiers never change, so neither do fees and bookings. */
export function partsWith(ctx: SimContext, play: PlaySave, script: Pick<Script, 'id' | 'genre' | 'scope' | 'world'>, picks: PartPicks = {}): Part[] {
  return scriptParts(ctx, script).map((p) => {
    const c = picks[p.id] ? poolCharacter(ctx, play, picks[p.id]!) : undefined;
    return c ? { ...p, character: asPart(c, p.character), known: c.id } : p;
  });
}

/** A draft cast after a choice changed: every slot carries its part's current character. */
export function dressCast(ctx: SimContext, play: PlaySave, script: Pick<Script, 'id' | 'genre' | 'scope' | 'world'>, cast: readonly (CastSlot | null)[], picks: PartPicks = {}): (CastSlot | null)[] {
  const parts = new Map(partsWith(ctx, play, script, picks).map((p) => [p.id, p]));
  return cast.map((c) => {
    const part = parts.get(c?.partId ?? '');
    if (!c || !part || (!picks[part.id] && !c.characterId)) return c;
    const { characterId: _was, ...rest } = c;
    return { ...rest, as: part.character.name, ...(picks[part.id] ? { characterId: picks[part.id]! } : {}) };
  });
}

/** Characters from two or more sources make it a crossover. */
export function crossoverSources(ctx: SimContext, play: PlaySave, ids: readonly (string | undefined)[]): string[] {
  const names = ids.flatMap((id) => (id ? poolCharacter(ctx, play, id)?.source?.name ?? [] : []));
  const seen = [...new Set(names)];
  return seen.length > 1 ? seen : [];
}

/** Rules a cast must meet before the greenlight. */
export function characterProblems(ctx: SimContext, play: PlaySave, cast: readonly CastSlot[]): string[] {
  const ids = cast.flatMap((c) => (c.characterId ? [c.characterId] : []));
  const out = [...new Set(ids)].flatMap((id) => {
    const c = poolCharacter(ctx, play, id);
    const lock = c && characterLock(ctx, play, id);
    return !c ? ['A chosen character no longer exists.'] : lock ? [`${c.name} isn't ours to use: ${lock}.`] : [];
  });
  if (new Set(ids).size < ids.length) out.push('The same character is in two parts.');
  return out;
}

// ─── Making characters ──────────────────────────────────────────────────────

export type NewCharacter = Omit<MadeCharacter, 'id' | 'since'>;

/** Add a character to this game. The name must be new to the pool. */
export function createCharacter(ctx: SimContext, play: PlaySave, c: NewCharacter): { play: PlaySave; id: string } {
  const name = c.name.trim();
  if (!name) throw new Error('A character needs a name.');
  if (characterPool(ctx, play).some((x) => x.name.toLowerCase() === name.toLowerCase())) throw new Error(`There is already a character called ${name}.`);
  if (c.playingAge && c.playingAge.min > c.playingAge.max) throw new Error('The youngest playing age is above the oldest.');
  const s = charactersOf(play);
  const id = `made:character.c${s.next}`;
  return { id, play: { ...play, characters: { ...s, next: s.next + 1, made: [...s.made, { ...c, name, id, since: play.date.year }] } } };
}

/** A part in one of the studio's films that could join the pool. */
export function promotable(play: PlaySave, film: FilmRecord): string[] {
  if (film.studioId !== play.studioId) return [];
  const have = new Set(charactersOf(play).made.flatMap((m) => (m.from ? [`${m.from.filmId}|${m.from.as}`] : [])));
  return film.credits.flatMap((c) => (c.as && !c.characterId && !have.has(`${film.id}|${c.as}`) ? [c.as] : []));
}

/** Keep someone from one of the studio's films, so they can come back. */
export function promoteCharacter(ctx: SimContext, play: PlaySave, film: FilmRecord, as: string, archetype: Character['archetype'] = 'hero'): { play: PlaySave; id: string } {
  if (!promotable(play, film).includes(as)) throw new Error('Only a part in one of your own films can join the pool.');
  const actor = ctx.db.actors[film.credits.find((c) => c.as === as)!.personId];
  const age = actor ? film.year - actor.birthYear : undefined;
  return createCharacter(ctx, play, {
    name: as, archetype, traits: [], description: `First seen in ‘${film.title}’ (${film.year}).`, from: { filmId: film.id, as },
    ...(actor && actor.gender !== 'nonbinary' ? { gender: actor.gender } : {}), ...(age ? { playingAge: { min: Math.max(0, age - 10), max: age + 15 } } : {}),
  });
}

// ─── What happened to them ──────────────────────────────────────────────────

/** Deaths and returns the player booked, noted when the film opens. The script's own draft kills nobody for good. Changes `play`. */
export function noteCharacterFates(ctx: SimContext, play: PlaySave, p: Production): void {
  if (!p.story) return;
  const by = new Map(p.cast.flatMap((c) => (c.partId && c.characterId ? [[c.partId, c.characterId] as const] : [])));
  if (!by.size) return;
  const fate = new Map<string, CharacterStatus>();
  for (const s of p.story) {
    const b = s.beatId ? ctx.db.story_beats[s.beatId] : undefined;
    if (!b) continue;
    for (const [keys, status] of [[b.returns, 'alive'], [b.dies, 'dead']] as const) {
      for (const k of keys) { const id = by.get(s.who[k] ?? ''); if (id && (b.ways[s.way] ?? '').includes(`{${k}}`)) fate.set(id, status); }
    }
  }
  const s = charactersOf(play);
  const events = [...fate].filter(([id, status]) => status !== characterStatus(ctx, play, id).status)
    .map(([characterId, status]) => ({ characterId, status, week: absWeek(p.release), filmId: p.id, title: p.pitch.script.title }));
  if (events.length) play.characters = { ...s, events: [...s.events, ...events] };
}

export function characterStatus(ctx: SimContext, play: PlaySave, id: string): { status: CharacterStatus; event?: CharacterEvent } {
  const event = charactersOf(play).events.filter((e) => e.characterId === id).at(-1);
  return event ? { status: event.status, event } : { status: ctx.db.characters[id]?.startState.status ?? 'alive' };
}

/** `name` alone is somebody the pack doesn't have. */
export interface Portrayal { film: FilmRecord; personId: string; role: string; name?: string }
export interface CharacterProfile {
  character: PoolCharacter;
  films: Portrayal[];
  /** Everyone who has played them, with the audience's average, best first. */
  players: { personId: string; films: number; audience: number; name?: string }[];
  /** Shown only: what audiences make of them, by year. The last entry is now. */
  popularity: { year: number; value: number }[];
  status: ReturnType<typeof characterStatus>;
}

const topCache = new WeakMap<readonly FilmRecord[], Map<number, number>>();
const yearTops = (films: readonly FilmRecord[]) => {
  let m = topCache.get(films);
  if (!m) {
    topCache.set(films, (m = new Map()));
    for (const f of films) m.set(f.year, Math.max(m.get(f.year) ?? 1, worldwide(f)));
  }
  return m;
};
const roleCache = new WeakMap<readonly FilmRecord[], Map<string, Portrayal[]>>();
const byCharacter = (films: readonly FilmRecord[]) => {
  let m = roleCache.get(films);
  if (!m) {
    roleCache.set(films, (m = new Map()));
    for (const film of films) for (const c of film.credits) if (c.characterId) m.set(c.characterId, [...(m.get(c.characterId) ?? []), { film, personId: c.personId, role: c.role }]);
  }
  return m;
};

/** Films with them before the start, played by people the pack doesn't have. */
const playedByOthers = (ctx: SimContext, book: readonly FilmRecord[], id: string): Portrayal[] => {
  const l = ctx.db.characters[id]?.playedBy ?? [];
  if (!l.length) return [];
  const by = new Map(l.map((x) => [x.filmId, x]));
  return book.flatMap((film) => { const x = by.get(film.id); return x ? [{ film, personId: '', role: x.role ?? 'supporting', name: x.name }] : []; });
};

export function characterProfile(ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>, id: string): CharacterProfile | undefined {
  const character = poolCharacter(ctx, play, id);
  if (!character) return undefined;
  const book = historyFilms(ctx.db, world, play.startYear);
  const from = character.made?.from;
  const first = from && book.find((f) => f.id === from.filmId);
  const was = first?.credits.find((c) => c.as === from!.as);
  const films = [...(first && was ? [{ film: first, personId: was.personId, role: was.role }] : []), ...(byCharacter(book).get(id) ?? []), ...playedByOthers(ctx, book, id)]
    .filter((x) => x.film.year <= play.date.year).sort((a, b) => a.film.year - b.film.year || a.film.week - b.film.week);
  const by = new Map<string, number[]>();
  const names = new Map(films.flatMap((x) => (x.name ? [[x.name, x.name] as const] : [])));
  for (const x of films) { const k = x.name ?? x.personId; by.set(k, [...(by.get(k) ?? []), x.film.audienceScore]); }
  const players = [...by].map(([k, l]) => ({ personId: names.has(k) ? '' : k, ...(names.has(k) ? { name: k } : {}), films: l.length, audience: Math.round(l.reduce((a, b) => a + b, 0) / l.length) })).sort((a, b) => b.audience - a.audience);

  // Pack popularity is where they stand when the game opens; films since then move it.
  const k = ctx.cfg.characters.popularity;
  const start = character.made ? character.made.from ? first!.year : character.made.since : play.startYear;
  let value = character.made ? 0 : ctx.db.characters[id]!.popularity;
  const tops = yearTops(book);
  const popularity: { year: number; value: number }[] = [];
  for (let year = start; year <= play.date.year; year++) {
    const seen = films.filter((x) => x.film.year === year);
    for (const { film, role } of seen) {
      const reach = Math.sqrt(worldwide(film) / (tops.get(year) ?? 1)) * (role === 'cameo' ? k.cameoShare : 1);
      const carried = role === 'lead' || role === 'co_lead' || role === 'voice';
      const move = (film.audienceScore - k.likedAt) * k.perPoint * reach + (carried && film.audienceScore >= k.likedAt ? k.hit * reach : 0);
      value = clamp(value + (move > 0 ? move * (1 - value / 100) : move), 0, 100);
    }
    if (!seen.length && year > start) value = Math.max(Math.min(value, k.fadeFloor), value - k.fadePerYear);
    popularity.push({ year, value: Math.round(value) });
  }
  return { character, films, players, popularity, status: characterStatus(ctx, play, id) };
}

const known = new WeakMap<readonly FilmRecord[], Map<string, Set<string>>>();
/** The known characters each person is remembered as (real parts, not cameos): a face people already have a name for. */
export function facesOf(ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>): Map<string, Set<string>> {
  const book = historyFilms(ctx.db, world, play.startYear);
  let m = known.get(book);
  if (!m) {
    known.set(book, (m = new Map()));
    for (const f of book) for (const c of f.credits) if (c.characterId && (c.role === 'lead' || c.role === 'co_lead' || c.role === 'supporting')) m.set(c.personId, (m.get(c.personId) ?? new Set()).add(c.characterId));
  }
  return m;
}
/** Would people see somebody else's character in them? */
export const alreadySomebody = (faces: ReturnType<typeof facesOf>, personId: string, characterId: string): boolean => { const s = faces.get(personId); return !!s?.size && !s.has(characterId); };

export const popularityNow = (ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>, id: string) => characterProfile(ctx, play, world, id)?.popularity.at(-1)?.value ?? 0;

/** Trait suggestions for the form: what the pack's characters use. */
export const knownTraits = (ctx: SimContext): string[] => [...new Set(Object.values(ctx.db.characters).flatMap((c) => c.traits))].sort();
/** An unused invented name, for the form's dice. */
export const nameIdeas = (ctx: SimContext, gender: 'male' | 'female') => ({ first: list(ctx.db, `names.first.${gender}`), last: list(ctx.db, 'names.last') });
