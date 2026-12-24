/**
 * What the studio's booked stories leave behind: who stands where with whom, and what audiences were promised
 * (docs/proposals/story.md, S4). Deaths and returns live in play/characters.ts. A script's own untouched draft leaves
 * nothing. Shown only: the fans' reaction is behind story.promises.enabled.
 */
import { absWeek } from '../ai/bots';
import type { StoryBeat } from '../model/entities';
import type { CastSlot } from '../model/production';
import type { SimContext } from '../sim/quality';
import { rolesOf, storyLine, storyParts, type StoryCard } from '../sim/story';
import { characterStatus, charactersOf, poolCharacter } from './characters';
import { fanPoints } from './portrayal';
import type { PlaySave, Production } from './state';

export interface Bond { a: string; b: string; kind: string; week: number; title: string }
export interface StoryPromise {
  id: string;
  /** The film that made it, and the words. */
  filmId: string; title: string; text: string;
  /** Pool characters in that film. Someone kept from it later counts too. */
  characters: string[];
  made: number; due: number;
  state: 'open' | 'kept' | 'broken';
  /** The film that kept it, and when it was settled. */
  by?: string; week?: number;
  /** A broken one, once their next film has opened: no longer held against anybody. */
  forgiven?: true;
}
export interface Canon { bonds: Bond[]; promises: StoryPromise[] }

export const canonOf = (play: PlaySave): Canon => play.canon ?? { bonds: [], promises: [] };
export const openPromises = (play: PlaySave) => canonOf(play).promises.filter((p) => p.state === 'open');

/** Everyone whose return would keep a promise. */
export const promisePeople = (play: PlaySave, p: StoryPromise): string[] =>
  [...new Set([...p.characters, ...charactersOf(play).made.filter((m) => m.from?.filmId.endsWith(`-${p.filmId}`)).map((m) => m.id)])];

/** Open promises this cast would keep. */
export const promisesKeptBy = (play: PlaySave, ids: readonly (string | undefined)[]): StoryPromise[] => {
  const set = new Set(ids);
  return openPromises(play).filter((p) => promisePeople(play, p).some((id) => set.has(id)));
};

/** Hype points from what these people's last films promised. Zero while the reaction is off. */
export function promiseHype(ctx: SimContext, play: PlaySave, ids: readonly (string | undefined)[], week: number): number {
  const c = ctx.cfg.story.promises;
  if (!c.enabled) return 0;
  const set = new Set(ids);
  const { promises } = canonOf(play);
  const kept = promisesKeptBy(play, ids).length > 0;
  if (kept) return c.kept * Math.pow(c.trust, promises.filter((p) => p.state === 'broken' && week - p.week! < 520).length);
  // A broken promise is held against the next film only.
  return promises.some((p) => p.state === 'broken' && !p.forgiven && promisePeople(play, p).some((id) => set.has(id))) ? c.broken : 0;
}

/** Note what a film's booked story leaves, on opening day. Returns the promises it kept. Changes `play`. */
export function noteCanon(ctx: SimContext, play: PlaySave, p: Production): StoryPromise[] {
  const week = absWeek(p.release);
  const title = p.pitch.script.title;
  const ids = p.cast.flatMap((c) => (c.characterId ? [c.characterId] : []));
  const kept = promisesKeptBy(play, ids);
  const was = canonOf(play);
  const bonds = [...was.bonds];
  const back = new Set(ids);
  const promises = was.promises.map((x): StoryPromise => (kept.includes(x) ? { ...x, state: 'kept', by: title, week }
    : x.state === 'broken' && !x.forgiven && promisePeople(play, x).some((id) => back.has(id)) ? { ...x, forgiven: true } : x));
  if (p.story) {
    const by = new Map(p.cast.flatMap((c) => (c.partId && c.characterId ? [[c.partId, c.characterId] as const] : [])));
    const parts = storyParts(ctx, p.pitch.script, p.cast);
    const words: string[] = [];
    for (const s of p.story) {
      const b = s.beatId ? ctx.db.story_beats[s.beatId] : undefined;
      if (!b) continue;
      if (b.promise) words.push(storyLine(ctx, parts, s));
      const named = new Set(rolesOf(b, s.way).map((r) => r.key));
      const [x, y] = (b.leaves?.of ?? []).map((k) => (named.has(k) ? by.get(s.who[k] ?? '') : undefined));
      if (x && y) {
        const at = bonds.findIndex((o) => (o.a === x && o.b === y) || (o.a === y && o.b === x));
        if (at >= 0) bonds.splice(at, 1);
        bonds.push({ a: x, b: y, kind: b.leaves!.kind, week, title });
      }
    }
    if (words.length) promises.push({ id: p.id, filmId: p.id, title, text: words.join('. '), characters: ids, made: week, due: week + ctx.cfg.story.promises.weeks, state: 'open' });
  }
  if (bonds.length || promises.length) play.canon = { bonds, promises };
  return kept;
}

/** Reminders, and promises whose time is up. One waiting on a film already in production is given until it opens. Changes `play`. */
export function promisesWeek(ctx: SimContext, play: PlaySave): { reminded: StoryPromise[]; broken: StoryPromise[] } {
  const now = absWeek(play.date);
  const reminded: StoryPromise[] = [], broken: StoryPromise[] = [];
  for (const p of openPromises(play)) {
    const people = new Set(promisePeople(play, p));
    const coming = play.slate.some((f) => !f.result && f.cast.some((c) => c.characterId && people.has(c.characterId)));
    if (now === p.due - ctx.cfg.story.promises.remindWeeks && !coming) reminded.push(p);
    if (now >= p.due && !coming) broken.push(p);
  }
  if (broken.length) play.canon = { ...canonOf(play), promises: canonOf(play).promises.map((p) => (broken.includes(p) ? { ...p, state: 'broken' as const, week: now } : p)) };
  return { reminded, broken };
}

/** Where a character stands with others: the pack's start, then whatever our films changed. */
export function bondsOf(ctx: SimContext, play: PlaySave, id: string): { with: string; name: string; kind: string; title?: string }[] {
  const out = new Map<string, { with: string; name: string; kind: string; title?: string }>();
  const put = (o: string, kind: string, title?: string) => { const c = poolCharacter(ctx, play, o); if (c) out.set(o, { with: o, name: c.name, kind, ...(title ? { title } : {}) }); };
  for (const c of Object.values(ctx.db.characters)) for (const r of c.startState.relationships) {
    if (c.id === id) put(r.characterId, r.kind); else if (r.characterId === id && !out.has(c.id)) put(c.id, r.kind);
  }
  for (const b of canonOf(play).bonds) { if (b.a === id) put(b.b, b.kind, b.title); if (b.b === id) put(b.a, b.kind, b.title); }
  return [...out.values()];
}

const NO_ROLES = { roles: [], ways: [] } as unknown as StoryBeat;
/** The dead need a way back: which chosen characters died, and aren't brought back in this story. An untouched script (no `story`) brings nobody back. */
export function deadProblems(ctx: SimContext, play: PlaySave, cast: readonly (CastSlot | null)[], story?: StoryCard): { characterId: string; text: string }[] {
  return cast.flatMap((c) => {
    const st = c?.characterId ? characterStatus(ctx, play, c.characterId) : undefined;
    if (!c?.partId || st?.status !== 'dead') return [];
    // The first moment they are in has to be the one that brings them back.
    const first = story?.find((s) => rolesOf(ctx.db.story_beats[s.beatId ?? ''] ?? NO_ROLES, s.way).some((r) => s.who[r.key] === c.partId));
    const back = ctx.db.story_beats[first?.beatId ?? '']?.returns.some((k) => first!.who[k] === c.partId);
    const name = poolCharacter(ctx, play, c.characterId!)?.name ?? 'This character';
    return back ? [] : [{ characterId: c.characterId!, text: `${name} is dead${st.event ? ` since ‘${st.event.title}’` : ''}. Book their return in the Story step, or change the character.` }];
  });
}

/** Everything that adds hype points to a film's opening: the campaign's swing, and what its people's last film promised. */
export const openingPoints = (ctx: SimContext, play: PlaySave, p: Pick<Production, 'campaign' | 'cast' | 'release' | 'fans' | 'linked'>): number =>
  (p.campaign?.swing ?? 0) + (p.linked ?? 0) + fanPoints(ctx, p) + promiseHype(ctx, play, p.cast.map((c) => c.characterId), absWeek(p.release));
