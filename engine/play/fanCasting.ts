/**
 * Fan casting (docs/proposals/fan-casting.md): before a known character is cast, fans push a few names; then the studio
 * chooses, the film opens, and either side can turn out to be wrong.
 * Information only: nothing here changes hype, takings, fees or quality. Fans use only what everybody can see. Its own dice.
 */
import { billedAs } from '../model/entities';
import { absWeek } from '../ai/bots';
import type { CastSlot, Script } from '../model/production';
import type { FilmRecord } from '../model/world';
import { Rng } from '../rng/rng';
import type { SaveWorld } from '../save/save';
import { canHire, personStatsAt } from '../sim/aging';
import type { FilmResult } from '../sim/film';
import { characterSuit, type Part } from '../sim/parts';
import { castFit, type SimContext } from '../sim/quality';
import { clamp } from '../sim/util';
import { alreadySomebody, facesOf, partsWith, poolCharacter, popularityNow, type PartPicks } from './characters';
import { fanTake, lastPortrayal, verdictOf } from './portrayal';
import type { PlaySave, Production } from './state';

/** The one they had · a big name · right on paper · nobody saw it coming. */
export type FanKind = 'last' | 'star' | 'fit' | 'long';
export interface FanPick { personId: string; kind: FanKind; /** Percent of the noise. */ share: number }
/** What the studio's choice was to them: their front-runner, another of their names, somebody who fits, their favorite was busy, or an insult. */
export type FanAnswer = 'front' | 'listed' | 'shrug' | 'busy' | 'angry';
export interface FanCast { characterId: string; picks: FanPick[]; castId: string; answer: FanAnswer }
/** An argument that the film has had its say on. */
export interface FanCall extends FanCast {
  filmId: string;
  title: string;
  week: number;
  /** Whether fans turned out right. Undefined when the film settled nothing. */
  right?: boolean;
  /** Their front-runner has since been a hit elsewhere: told once. */
  away?: true;
}

const rules = (ctx: SimContext) => ctx.cfg.characters.fanCasting;
export const fanCastingOn = (ctx: SimContext) => rules(ctx).enabled;
export const FAN_KIND: Record<FanKind, string> = { last: 'the one they had', star: 'a big name', fit: 'right for it', long: 'a long shot' };
/** Parts fans care about. */
const REAL = ['lead', 'co_lead', 'voice', 'supporting'];

type Doc = Pick<Script, 'id' | 'genre' | 'scope' | 'title'> & Script;

/** The names fans push for this character in this script. The same every time it is asked within a year; undefined when nobody campaigns. */
export function fanPicks(ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>, script: Doc, part: Pick<Part, 'role' | 'character'>, characterId: string): FanPick[] | undefined {
  const c = rules(ctx), genre = ctx.db.genres[script.genre], who = poolCharacter(ctx, play, characterId);
  if (!c.enabled || !genre || !who || !REAL.includes(part.role)) return undefined;
  const loud = popularityNow(ctx, play, world, characterId);
  if (loud < c.from) return undefined;
  const rng = new Rng(`${play.saveSeed}:fancast:${script.id}:${characterId}`), year = play.date.year, day = { year, week: 1 };
  const plan = { script, studioId: play.studioId, directorId: '', cast: [], budget: 0, shootDate: day };
  const faces = facesOf(ctx, play, world);
  // Nobody asks for a face they already know as somebody else.
  const all = Object.values(ctx.db.actors).filter((a) => canHire(ctx.cfg, a, year, script.planId) && !alreadySomebody(faces, a.id, characterId)).sort((a, b) => (a.id < b.id ? -1 : 1)).map((a) => {
    // One roll each for everybody, so one more name in the world doesn't reshuffle the rest of the list's tastes.
    const taste = new Rng(`${play.saveSeed}:fantaste:${characterId}:${a.id}`).normal(0, 1), s = characterSuit(ctx, a, part.character, year);
    return { id: a.id, taste, draw: personStatsAt(ctx.cfg, a, day, ctx.statChanges).stats.draw ?? 0, fit: castFit(ctx, a, genre, plan), gap: s.ageGap, type: s.type === true ? 1 : s.type === false ? -1 : 0, rewrite: s.rewrite };
  });
  const out: { personId: string; kind: FanKind; weight: number }[] = [];
  const add = (x: { id: string } | undefined, kind: FanKind, weight: number) => { if (x && !out.some((o) => o.personId === x.id)) out.push({ personId: x.id, kind, weight: weight * Math.exp(rng.normal(0, c.noise)) }); };
  const best = (l: typeof all, score: (x: (typeof all)[number]) => number) => l.filter((x) => !x.rewrite && !out.some((o) => o.personId === x.id)).sort((a, b) => score(b) - score(a) || (a.id < b.id ? -1 : 1))[0];

  const last = lastPortrayal(ctx, play, world, characterId);
  if (last && last.value >= 0) add(all.find((x) => x.id === last.personId), 'last', 1.4 + last.value / 60);
  // A pack may say who its fans have always wanted.
  for (const id of ctx.db.characters[characterId]?.fanCasts ?? []) { const x = all.find((y) => y.id === id); if (x && out.length < 4) add(x, x.draw >= c.star ? 'star' : 'fit', 1.2); }
  const stars = all.filter((x) => x.draw >= c.star && x.gap <= 3), fits = all.filter((x) => x.gap === 0 && x.type >= 0 && x.draw >= c.unknown / 2);
  const odd = all.filter((x) => x.gap <= 5 && (x.draw < c.unknown || x.type < 0));
  const star = (x: (typeof all)[number]) => 0.6 * x.draw + 0.6 * x.fit + 10 * x.type - 4 * x.gap + 8 * x.taste, fit = (x: (typeof all)[number]) => x.fit + 10 * x.type + 5 * x.taste;
  add(best(stars, star), 'star', 1);
  add(best(fits, fit), 'fit', 0.9);
  if (out.length < 5 && rng.chance(0.5)) add(best(stars, star), 'star', 0.6);
  if (out.length < 5 && rng.chance(0.5)) add(best(fits, fit), 'fit', 0.5);
  if (out.length < 5 && (out.length < 3 || rng.chance(c.longChance))) add(best(odd, (x) => x.taste), 'long', 0.35);
  if (!out.length) return undefined;
  const total = out.reduce((s, x) => s + x.weight, 0);
  out.sort((a, b) => b.weight - a.weight);
  const shares = out.map((x) => Math.round((100 * x.weight) / total));
  shares[0]! += 100 - shares.reduce((a, b) => a + b, 0);
  return out.map((x, i) => ({ personId: x.personId, kind: x.kind, share: shares[i]! }));
}

/** The known character in this script that fans make the most noise about, with their names. */
export function loudest(ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>, script: Script, picks: PartPicks): { characterId: string; part: Part; picks: FanPick[]; noise: number } | undefined {
  const kept = play.development.find((h) => h.pitch.script.id === script.id)?.fans;
  return partsWith(ctx, play, script, picks).flatMap((part) => {
    const characterId = picks[part.id];
    const l = characterId ? kept?.[characterId] ?? fanPicks(ctx, play, world, script, part, characterId) : undefined;
    return characterId && l ? [{ characterId, part, picks: l, noise: popularityNow(ctx, play, world, characterId) }] : [];
  }).sort((a, b) => b.noise - a.noise)[0];
}
/** The names for one part: those already in the papers, or the ones fans would push today. */
export const picksFor = (ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>, script: Script, part: Part, characterId: string): FanPick[] | undefined =>
  play.development.find((h) => h.pitch.script.id === script.id)?.fans?.[characterId] ?? fanPicks(ctx, play, world, script, part, characterId);

// ─── Telling the world ──────────────────────────────────────────────────────

/** Why the characters of a script can't be announced now. */
export function announceProblem(ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>, scriptId: string, picks: PartPicks): string | undefined {
  const h = play.development.find((x) => x.pitch.script.id === scriptId);
  if (!h) return 'Buy the script first: fans can only argue about a film that is ours.';
  if (h.announced !== undefined) return 'Already announced.';
  return loudest(ctx, play, world, h.pitch.script, picks) ? undefined : 'Nobody in it is well known enough for fans to care.';
}
/** Say who the film is about before anybody is cast. The papers follow it for a few weeks. */
export function announceCharacters(ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>, scriptId: string, picks: PartPicks): PlaySave {
  const problem = announceProblem(ctx, play, world, scriptId, picks);
  if (problem) throw new Error(problem);
  return {
    ...play, development: play.development.map((h) => {
      if (h.pitch.script.id !== scriptId) return h;
      const fans = Object.fromEntries(partsWith(ctx, play, h.pitch.script, picks).flatMap((p) => { const id = picks[p.id], l = id && fanPicks(ctx, play, world, h.pitch.script, p, id); return id && l ? [[id, l]] : []; }));
      return { ...h, announced: absWeek(play.date), characters: { ...picks }, fans };
    }),
  };
}

export interface FanNews { key: string; seed: string; vars: Record<string, string>; refs: string[] }
const personOf = (ctx: SimContext, id: string) => { const a = ctx.db.actors[id]; return a ? billedAs(a.name) : 'someone new'; };

/** What fans are saying this week about the scripts we have announced. */
export function campaignNews(ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>, now: number): FanNews[] {
  const c = rules(ctx);
  if (!c.enabled) return [];
  return play.development.flatMap((h): FanNews[] => {
    const age = h.announced === undefined ? -1 : now - h.announced;
    if (![1, 4, 8].includes(age) || !h.characters) return [];
    const l = loudest(ctx, play, world, h.pitch.script, h.characters);
    if (!l || l.noise < (age === 8 ? c.loud : c.news)) return [];
    const front = l.picks[0]!, other = l.picks.find((p) => p.kind === 'long') ?? l.picks[1];
    if (age === 4 && !other) return [];
    return [{
      key: age === 1 ? 'fancast_start' : age === 4 ? 'fancast_push' : 'fancast_wait', seed: `${h.pitch.script.id}:${age}`, refs: [front.personId],
      vars: { title: h.pitch.script.title, character: poolCharacter(ctx, play, l.characterId)!.name, star: personOf(ctx, front.personId), other: personOf(ctx, (other ?? front).personId), share: String(front.share) },
    }];
  });
}

// ─── The choice, and how it ends ────────────────────────────────────────────

/** What fans make of who got the part, against the names they pushed. */
export function fanAnswer(ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>, script: Script, slot: CastSlot, picks: readonly FanPick[], frontBusy: boolean): FanAnswer {
  if (picks[0]?.personId === slot.personId) return 'front';
  if (picks.some((p) => p.personId === slot.personId)) return 'listed';
  if ((fanTake(ctx, play, world, script, slot)?.score ?? 0) >= 0) return 'shrug';
  return frontBusy ? 'busy' : 'angry';
}

/** The argument about a film's cast, as it stands. `before` keeps the names when somebody is replaced later. */
export function fanCastOf(ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>, script: Script, cast: readonly CastSlot[], before?: FanCast): FanCast | undefined {
  if (!rules(ctx).enabled) return undefined;
  const picked = Object.fromEntries(cast.flatMap((c) => (c.characterId && c.partId ? [[c.partId, c.characterId]] : [])));
  const l = before ? { characterId: before.characterId, picks: before.picks } : loudest(ctx, play, world, script, picked);
  const slot = l && cast.find((c) => c.characterId === l.characterId);
  if (!l || !slot) return undefined;
  const now = absWeek(play.date), front = l.picks[0]!.personId;
  const busy = play.bookings.some((b) => b.personId === front && b.from <= now && b.to > now && !b.hold && b.studioId !== play.studioId);
  return { characterId: l.characterId, picks: l.picks, castId: slot.personId, answer: fanAnswer(ctx, play, world, script, slot, l.picks, busy) };
}

const heeded = (a: FanAnswer) => a === 'front' || a === 'listed';
/** After opening day: who was right. Changes `play`. */
export function settleFanCast(ctx: SimContext, play: PlaySave, p: Production, result: Pick<FilmResult, 'audienceScore' | 'quality'>): FanCall | undefined {
  const f = p.fanCast;
  if (!f) return undefined;
  const v = verdictOf(result.audienceScore, result.quality.performances.find((x) => x.personId === f.castId)?.performance), c = rules(ctx);
  const worked = v >= c.settles ? true : v <= -c.settles ? false : undefined;
  const call: FanCall = { ...f, filmId: p.id, title: p.pitch.script.title, week: absWeek(p.release), ...(worked === undefined ? {} : { right: worked === heeded(f.answer) }) };
  play.fanCalls = [...(play.fanCalls ?? []), call].slice(-80);
  return call;
}
export const callKey = (c: FanCall): string | undefined => (c.right === undefined ? undefined : `fancast_${heeded(c.answer) ? 'heeded' : 'ignored'}_${c.right ? 'right' : 'wrong'}`);

/** How often fans have been right about our castings. */
export function fanRecord(play: Pick<PlaySave, 'fanCalls'>): { right: number; settled: number; all: number } {
  const l = play.fanCalls ?? [], s = l.filter((c) => c.right !== undefined);
  return { right: s.filter((c) => c.right).length, settled: s.length, all: l.length };
}

/** Somebody fans wanted and didn't get has a hit elsewhere this week. Changes `play`; at most one a week. */
export function gotAway(ctx: SimContext, play: PlaySave, opened: readonly FilmRecord[], now: number): FanNews | undefined {
  const c = rules(ctx);
  if (!c.enabled || !play.fanCalls?.length) return undefined;
  for (const call of play.fanCalls) {
    const front = call.picks[0]!.personId;
    if (call.away || front === call.castId || now - call.week > c.awayWeeks) continue;
    const hit = opened.find((f) => f.audienceScore >= c.awayAudience && f.credits.some((x) => x.personId === front && (x.role === 'lead' || x.role === 'co_lead')));
    if (!hit) continue;
    play.fanCalls = play.fanCalls.map((x) => (x === call ? { ...x, away: true as const } : x));
    return { key: 'fancast_away', seed: `${call.filmId}:away`, refs: [front], vars: { star: personOf(ctx, front), title: hit.title, other: call.title, character: poolCharacter(ctx, play, call.characterId)?.name ?? 'the part' } };
  }
  return undefined;
}

/** Announced parts fans want this person for. */
export function wantedFor(ctx: SimContext, play: PlaySave, personId: string): { character: string; title: string; pick: FanPick }[] {
  return play.development.flatMap((h) => Object.entries(h.fans ?? {}).flatMap(([id, l]) => {
    const pick = l.find((p) => p.personId === personId), character = poolCharacter(ctx, play, id)?.name;
    return pick && character ? [{ character, title: h.pitch.script.title, pick }] : [];
  }));
}
