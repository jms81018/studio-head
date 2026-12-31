/**
 * Who plays whom, and what people make of it (docs/proposals/what-if.md, W4): a hidden match between an actor and a part,
 * screen tests that hint at it, fans' first reaction to a casting, and their verdict once the film is out.
 * The match and the fans' effect on the opening are off until the owner has seen them measured
 * (casting.match.enabled, characters.fans.enabled). Everything uses its own dice.
 */
import { billedAs } from '../model/entities';
import { absWeek } from '../ai/bots';
import type { CastSlot, Script } from '../model/production';
import { Rng } from '../rng/rng';
import { characterSuit, scriptParts } from '../sim/parts';
import { castFit, type SimContext } from '../sim/quality';
import type { FilmResult } from '../sim/film';
import type { SaveWorld } from '../save/save';
import { clamp } from '../sim/util';
import { characterProfile, partsWith, poolCharacter } from './characters';
import type { PlaySave, Production } from './state';

/** What fans made of someone in a part, −100 to 100, after a film with both. */
export interface Verdict { characterId: string; personId: string; value: number; week: number; title: string }
/** Fans on the day a character's casting is announced. */
export interface FanTake {
  characterId: string; personId: string;
  /** −100 to 100. */
  score: number;
  mood: 'love' | 'warm' | 'split' | 'backlash';
  /** Who they last saw in the part, when it is somebody else. */
  instead?: string;
  why: string;
  /** Hype points, once the effect is on. */
  points: number;
}

const roleKey = (script: Pick<Script, 'id'>, slot: Pick<CastSlot, 'partId' | 'characterId'>) => slot.characterId ?? (slot.partId ? `${script.id}:${slot.partId}` : undefined);

// ─── The hidden match ───────────────────────────────────────────────────────

/** How right this person is for this part, in quality points around 0. The same for the whole save, and nobody's history counts. */
export function matchOf(ctx: SimContext, play: Pick<PlaySave, 'saveSeed'>, key: string, personId: string): number {
  const sd = ctx.cfg.casting.match.sd;
  return clamp(new Rng(`${play.saveSeed}:match:${key}:${personId}`).normal(0, sd), -2.5 * sd, 2.5 * sd);
}

/** Every match in a cast, for the film's plan. Undefined while the rule is off. */
export function castMatches(ctx: SimContext, play: Pick<PlaySave, 'saveSeed'>, script: Pick<Script, 'id'>, cast: readonly CastSlot[]): { match?: Record<string, number> } {
  if (!ctx.cfg.casting.match.enabled) return {};
  return { match: Object.fromEntries(cast.flatMap((c) => { const k = roleKey(script, c); return k ? [[c.personId, matchOf(ctx, play, k, c.personId)]] : []; })) };
}

export type TestWord = 'a natural' | 'promising' | 'fine' | 'not quite right' | 'wrong for it';
const word = (v: number, sd: number): TestWord => (v > sd ? 'a natural' : v > 0.35 * sd ? 'promising' : v > -0.35 * sd ? 'fine' : v > -sd ? 'not quite right' : 'wrong for it');

/** What a screen test said, if one was made. It reads the match with some error, the same however often you look. */
export function screenTest(ctx: SimContext, play: PlaySave, script: Pick<Script, 'id'>, slot: Pick<CastSlot, 'partId' | 'characterId'>, personId: string): TestWord | undefined {
  const k = roleKey(script, slot);
  if (!ctx.cfg.casting.match.enabled || !k || !play.screenTests?.includes(`${script.id}|${k}|${personId}`)) return undefined;
  const { sd, testSd } = ctx.cfg.casting.match;
  return word(matchOf(ctx, play, k, personId) + new Rng(`${play.saveSeed}:test:${k}:${personId}`).normal(0, testSd), sd);
}
export const testsLeft = (ctx: SimContext, play: PlaySave, script: Pick<Script, 'id'>): number =>
  Math.max(0, ctx.cfg.casting.match.tests - (play.screenTests ?? []).filter((t) => t.startsWith(`${script.id}|`)).length);
export function holdScreenTest(ctx: SimContext, play: PlaySave, script: Pick<Script, 'id'>, slot: Pick<CastSlot, 'partId' | 'characterId'>, personId: string): PlaySave {
  const k = roleKey(script, slot);
  const id = `${script.id}|${k}|${personId}`;
  if (!k || !ctx.cfg.casting.match.enabled || play.screenTests?.includes(id)) return play;
  if (!testsLeft(ctx, play, script)) throw new Error('No screen tests left for this film.');
  return { ...play, screenTests: [...(play.screenTests ?? []), id].slice(-60) };
}

// ─── Fans, before and after ─────────────────────────────────────────────────

/** Who last played a character on screen, and how that went down (−100 to 100). */
export function lastPortrayal(ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>, characterId: string): { personId: string; value: number; films: number } | undefined {
  const seen = characterProfile(ctx, play, world, characterId)?.films.filter((f) => f.role !== 'cameo') ?? [];
  const last = seen.at(-1);
  if (!last?.personId) return undefined;
  const said = (play.verdicts ?? []).filter((v) => v.characterId === characterId && v.personId === last.personId).at(-1);
  return { personId: last.personId, value: said?.value ?? verdictOf(last.film.audienceScore), films: seen.filter((f) => f.personId === last.personId).length };
}
export const verdictOf = (audience: number, performance = 60) => Math.round(clamp((audience - 60) * 2 + (performance - 60) * 1.5, -100, 100));

/** Fans on this casting, on paper: they know the character, the actor and who had the part before. Nothing hidden is used. */
export function fanTake(ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>, script: Script, slot: CastSlot, others: readonly CastSlot[] = [slot]): FanTake | undefined {
  const id = slot.characterId;
  const actor = ctx.db.actors[slot.personId], genre = ctx.db.genres[script.genre];
  const c = id && poolCharacter(ctx, play, id);
  if (!c || !actor || !genre || slot.role === 'cameo') return undefined;
  const f = ctx.cfg.characters.fans;
  const last = lastPortrayal(ctx, play, world, id);
  const name = (p: string) => { const a = ctx.db.actors[p]; return a ? billedAs(a.name) : 'the last one'; };
  let score: number, why: string, instead: string | undefined;
  if (last?.personId === slot.personId) {
    score = last.value;
    why = last.value >= 0 ? `They liked ${name(slot.personId)} in the part.` : `They haven't forgotten the last one.`;
  } else {
    const part = partsWith(ctx, play, script, { [slot.partId ?? '']: id }).find((p) => p.id === slot.partId) ?? scriptParts(ctx, script)[0]!;
    const s = characterSuit(ctx, actor, part.character, play.date.year);
    const fit = castFit(ctx, actor, genre, { script, studioId: play.studioId, directorId: '', cast: [...others], budget: 0, shootDate: play.date });
    score = clamp((fit - f.fitMid) * f.perFit, -60, 60) - Math.min(40, s.ageGap * f.perYear) + (s.type === true ? f.type : s.type === false ? -f.type : 0);
    why = s.ageGap > 5 ? `They think ${name(slot.personId)} is too ${play.date.year - actor.birthYear < part.character.age.min ? 'young' : 'old'} for it.` : s.type === false ? 'Not how they picture the character.' : score >= 0 ? 'On paper it fits.' : 'They doubt this is the right kind of film for them.';
    // Someone they have already seen in the part, back again.
    const before = (play.verdicts ?? []).filter((v) => v.characterId === id && v.personId === slot.personId).at(-1);
    if (before) { score = (score + 2 * before.value) / 3; why = before.value >= 0 ? `They are glad to have ${name(slot.personId)} back.` : `They remember ${name(slot.personId)} in the part, and not fondly.`; }
    if (last) {
      instead = last.personId;
      // The more they loved the last one, the harder they are to win over. Replacing someone they disliked is a relief.
      const miss = last.value * f.attachment * Math.min(1.5, 0.75 + 0.25 * last.films);
      score -= miss;
      if (before && before.value > 0) { /* keep the welcome */ } else if (miss > 15) why = `They still see ${name(last.personId)} in the part.`;
      else if (miss < -15) why = `Anyone is welcome after ${name(last.personId)}.`;
    }
  }
  score = Math.round(clamp(score, -100, 100));
  const love = (characterProfile(ctx, play, world, id)?.popularity.at(-1)?.value ?? 0) / 100;
  return {
    characterId: id, personId: slot.personId, score, why, ...(instead ? { instead } : {}), points: Math.round((score / 100) * love * f.points * 10) / 10,
    mood: score >= 35 ? 'love' : score >= 0 ? 'warm' : score > -35 ? 'split' : 'backlash',
  };
}

/** The casting fans talk about most: the best-loved character in a real part. */
export function fansOnCast(ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>, script: Script, cast: readonly CastSlot[]): FanTake | undefined {
  const takes = cast.flatMap((c) => fanTake(ctx, play, world, script, c, cast) ?? []);
  return takes.sort((a, b) => Math.abs(b.points) - Math.abs(a.points))[0];
}

/** Opening hype from fans' first reaction. Zero while the effect is off. */
export const fanPoints = (ctx: SimContext, p: Pick<Production, 'fans'>): number => (ctx.cfg.characters.fans.enabled ? p.fans?.points ?? 0 : 0);

/** After opening day: what fans made of each portrayal, and whether they changed their minds. Changes `play`. */
export function noteVerdicts(play: PlaySave, p: Production, result: Pick<FilmResult, 'audienceScore' | 'quality'>): { characterId: string; personId: string; turn: 'won' | 'lost' }[] {
  const week = absWeek(p.release);
  const now = p.cast.flatMap((c): Verdict[] => {
    if (!c.characterId || c.role === 'cameo') return [];
    const perf = result.quality.performances.find((x) => x.personId === c.personId)?.performance;
    return [{ characterId: c.characterId, personId: c.personId, value: verdictOf(result.audienceScore, perf), week, title: p.pitch.script.title }];
  });
  if (now.length) play.verdicts = [...(play.verdicts ?? []).filter((v) => !now.some((n) => n.characterId === v.characterId && n.personId === v.personId)), ...now];
  const f = p.fans;
  const v = f && now.find((x) => x.characterId === f.characterId);
  return !f || !v ? [] : f.score <= -20 && v.value >= 25 ? [{ ...f, turn: 'won' }] : f.score >= 20 && v.value <= -25 ? [{ ...f, turn: 'lost' }] : [];
}
