/**
 * Shared universes the player builds (docs/proposals/what-if.md, W7): join characters' worlds or split them, plan phases ahead, and settle
 * a character's fate off screen. A pack's own universes are where things start. Belonging together only counts through play/links.ts,
 * whose effect is off until the owner has seen it measured.
 */
import { absWeek } from '../ai/bots';
import type { SimContext } from '../sim/quality';
import { canonOf } from './canon';
import { characterLock, characterPool, charactersOf, characterStatus, poolCharacter } from './characters';
import type { PlaySave } from './state';

/** Something planned: a title and a year, and the film or show it became. */
export interface PhaseEntry { title: string; year: number; madeAs?: string }
export interface Phase { name: string; entries: PhaseEntry[] }
export interface OwnUniverse { id: string; name: string; /** Properties, franchises, or single characters of our own. */ worlds: string[]; phases: Phase[] }
export interface UniversesState { own: OwnUniverse[]; next: number; /** Worlds taken out of their pack's universe. */ apart: string[] }

const stateOf = (play: PlaySave): UniversesState => play.universes ?? { own: [], next: 1, apart: [] };

/** The world a character comes from: their book, comic or franchise, or just themselves. */
export const worldOf = (ctx: SimContext, play: PlaySave, characterId: string): string => poolCharacter(ctx, play, characterId)?.source?.id ?? characterId;
export const worldName = (ctx: SimContext, play: PlaySave, id: string): string => ctx.db.properties[id]?.name ?? ctx.db.franchises[id]?.name ?? poolCharacter(ctx, play, id)?.name ?? id;

export interface UniverseView { id: string; name: string; worlds: string[]; phases: Phase[]; own: boolean }
/** Every universe as it stands: the pack's, less what we took out, and ours. */
export function universesNow(ctx: SimContext, play: PlaySave): UniverseView[] {
  const s = stateOf(play), taken = new Set([...s.apart, ...s.own.flatMap((u) => u.worlds)]);
  return [
    ...s.own.map((u) => ({ ...u, own: true })),
    ...Object.values(ctx.db.universes).map((u) => ({ id: u.id, name: u.name, worlds: [...u.properties, ...u.franchises].filter((w) => !taken.has(w)), phases: [], own: false })).filter((u) => u.worlds.length > 1),
  ];
}
export const universeOfWorld = (ctx: SimContext, play: PlaySave, world: string): UniverseView | undefined => universesNow(ctx, play).find((u) => u.worlds.includes(world));
/** Are these people's worlds joined? Everyone's own world counts. */
export function sharesUniverse(ctx: SimContext, play: PlaySave, a: readonly string[], b: readonly string[]): boolean {
  const all = universesNow(ctx, play), of = (ids: readonly string[]) => new Set(ids.flatMap((id) => { const w = worldOf(ctx, play, id); return all.find((u) => u.worlds.includes(w))?.id ?? w; }));
  const x = of(a);
  return [...of(b)].some((u) => x.has(u));
}

/** Worlds we may join: every one with a character we can use. */
export function joinableWorlds(ctx: SimContext, play: PlaySave): { id: string; name: string; universe?: string }[] {
  const ids = new Set(characterPool(ctx, play).filter((c) => !characterLock(ctx, play, c.id)).map((c) => worldOf(ctx, play, c.id)));
  return [...ids].map((id) => { const u = universeOfWorld(ctx, play, id)?.id; return { id, name: worldName(ctx, play, id), ...(u ? { universe: u } : {}) }; }).sort((a, b) => a.name.localeCompare(b.name));
}

const log = (play: PlaySave, title: string, now: string): PlaySave => ({ ...play, decisions: [...(play.decisions ?? []), { week: absWeek(play.date), by: 'you', do: 'universe', filmId: '', title, now }] });
const allowed = (ctx: SimContext, play: PlaySave, worlds: readonly string[]) => { const may = new Set(joinableWorlds(ctx, play).map((w) => w.id)); if (worlds.some((w) => !may.has(w))) throw new Error('We don’t have the rights to all of them.'); };
const put = (play: PlaySave, own: OwnUniverse[], apart = stateOf(play).apart, next = stateOf(play).next): PlaySave => ({ ...play, universes: { own, apart, next } });

/** Start a universe of our own from two or more worlds. They leave whatever they were in. */
export function connectWorlds(ctx: SimContext, play: PlaySave, name: string, worlds: readonly string[]): PlaySave {
  const n = name.trim(), ids = [...new Set(worlds)], s = stateOf(play);
  if (!n) throw new Error('Give the universe a name.');
  if (universesNow(ctx, play).some((u) => u.name.toLowerCase() === n.toLowerCase())) throw new Error(`There is already a universe called ${n}.`);
  if (ids.length < 2) throw new Error('Pick at least two worlds to join.');
  allowed(ctx, play, ids);
  const own = s.own.map((u) => ({ ...u, worlds: u.worlds.filter((w) => !ids.includes(w)) }));
  return log(put(play, [...own, { id: `made:universe.u${s.next}`, name: n, worlds: ids, phases: [] }], s.apart, s.next + 1), n, `joins ${ids.map((w) => worldName(ctx, play, w)).join(', ')}`);
}
const mine = (play: PlaySave, id: string) => { const u = stateOf(play).own.find((x) => x.id === id); if (!u) throw new Error('That universe isn’t ours to change.'); return u; };
const change = (play: PlaySave, id: string, f: (u: OwnUniverse) => OwnUniverse): PlaySave => { mine(play, id); return put(play, stateOf(play).own.map((u) => (u.id === id ? f(u) : u))); };
export function addWorld(ctx: SimContext, play: PlaySave, id: string, world: string): PlaySave {
  const u = mine(play, id);
  allowed(ctx, play, [world]);
  if (u.worlds.includes(world)) throw new Error('It is in there already.');
  return log(put(play, stateOf(play).own.map((x) => ({ ...x, worlds: x.id === id ? [...x.worlds, world] : x.worlds.filter((w) => w !== world) }))), u.name, `joins ${worldName(ctx, play, world)}`);
}
/** Take one world out: it goes its own way. */
export function splitWorld(ctx: SimContext, play: PlaySave, world: string): PlaySave {
  const u = universeOfWorld(ctx, play, world), s = stateOf(play);
  if (!u) throw new Error('It already stands alone.');
  allowed(ctx, play, [world]);
  return log(put(play, s.own.map((x) => ({ ...x, worlds: x.worlds.filter((w) => w !== world) })), [...new Set([...s.apart, world])]), u.name, `lets ${worldName(ctx, play, world)} go its own way`);
}

// ─── Phases: a plan, never an obligation ────────────────────────────────────

export const addPhase = (play: PlaySave, id: string, name: string): PlaySave => change(play, id, (u) => ({ ...u, phases: [...u.phases, { name: name.trim() || `Phase ${u.phases.length + 1}`, entries: [] }] }));
const phase = (play: PlaySave, id: string, i: number, f: (e: PhaseEntry[]) => PhaseEntry[]): PlaySave => change(play, id, (u) => {
  if (!u.phases[i]) throw new Error('No such phase.');
  return { ...u, phases: u.phases.map((p, j) => (j === i ? { ...p, entries: f(p.entries) } : p)) };
});
export function planEntry(play: PlaySave, id: string, i: number, e: PhaseEntry): PlaySave {
  if (!e.title.trim()) throw new Error('Give it a title, even a working one.');
  if (e.madeAs && stateOf(play).own.some((u) => u.phases.some((p) => p.entries.some((x) => x.madeAs === e.madeAs)))) throw new Error('It is in a phase already.');
  return phase(play, id, i, (l) => [...l, { ...e, title: e.title.trim() }]);
}
export const dropEntry = (play: PlaySave, id: string, i: number, at: number): PlaySave => phase(play, id, i, (l) => l.filter((_, j) => j !== at));
export const moveEntry = (play: PlaySave, id: string, i: number, at: number, by: 1 | -1): PlaySave => phase(play, id, i, (l) => {
  if (!l[at] || !l[at + by]) return l;
  const out = [...l]; [out[at], out[at + by]] = [out[at + by]!, out[at]!];
  return out;
});
/** Say which film or show a planned entry became. */
export const linkEntry = (play: PlaySave, id: string, i: number, at: number, madeAs: string): PlaySave => phase(play, id, i, (l) => l.map((e, j) => (j === at ? { ...e, madeAs } : e)));

export interface EntryState { state: 'idea' | 'coming' | 'out' | 'gone' | 'late'; year?: number }
/** Where a planned entry stands. */
export function entryState(play: PlaySave, e: PhaseEntry): EntryState {
  if (!e.madeAs) return { state: e.year < play.date.year ? 'late' : 'idea' };
  const p = play.slate.find((x) => x.id === e.madeAs), done = play.films.find((x) => x.id === e.madeAs), s = play.tv?.shows.find((x) => x.id === e.madeAs);
  if (s) return { state: s.made ? 'out' : s.state === 'over' ? 'gone' : 'coming' };
  return p && !p.result ? { state: 'coming', year: p.release.year } : p || done ? { state: 'out' } : { state: 'gone' };
}

// ─── Kill or save ───────────────────────────────────────────────────────────

/** Announce a character's fate without a film or a show to tell it. Audiences feel cheated: it stands as a promise broken. */
export function settleFate(ctx: SimContext, play: PlaySave, characterId: string, status: 'alive' | 'dead'): PlaySave {
  const c = poolCharacter(ctx, play, characterId), lock = c && characterLock(ctx, play, characterId);
  if (!c || lock) throw new Error(lock ? `${c.name} isn’t ours: ${lock}.` : 'No such character.');
  if (characterStatus(ctx, play, characterId).status === status) throw new Error(`${c.name} is ${status} already.`);
  const s = charactersOf(play), week = absWeek(play.date), title = 'an announcement', canon = canonOf(play);
  const text = status === 'dead' ? `${c.name} was written out off screen` : `${c.name}’s death was taken back off screen`;
  return log({
    ...play, characters: { ...s, events: [...s.events, { characterId, status, week, filmId: '', title }] },
    canon: { ...canon, promises: [...canon.promises, { id: `fate.${characterId}.${week}`, filmId: '', title: c.name, text, characters: [characterId], made: week, due: week, state: 'broken', week }] },
  }, c.name, status === 'dead' ? 'is written out off screen' : 'is alive after all');
}
