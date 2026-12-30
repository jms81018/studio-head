/**
 * Booking the story: a film as a card of moments, opening to after the credits, each with people in it.
 * See docs/proposals/story.md. Every script arrives with a story already in it, drawn from the script's own id, so
 * nothing is saved until someone changes it. Stage S1: the card is told and saved; only the scored beats
 * (story_beats.json without `storyOnly`) change a film, exactly as they always have.
 */
import { lengthRoom } from './length';
import type { Actor, Director, StoryBeat, StorySegment } from '../model/entities';
import type { CastSlot, Script } from '../model/production';
import type { GameDate } from '../model/world';
import { Rng } from '../rng/rng';
import { personStatsAt } from './aging';
import { beatAllowed } from './beats';
import { isTopRole, scriptParts, type Part } from './parts';
import type { SimContext } from './quality';

export interface StorySlot {
  segment: StorySegment;
  /** Null: left to the script, nothing worth naming. */
  beatId: string | null;
  /** The beat's roles → parts of the script. */
  who: Record<string, string>;
  /** Which of the beat's `ways` it goes. */
  way: number;
}
export type StoryCard = StorySlot[];
export type StoryStyle = 'crowd' | 'critics' | 'shock' | 'series';
type ScriptKey = Pick<Script, 'id' | 'genre' | 'scope' | 'world' | 'title' | 'logline' | 'length'>;

export const SEGMENTS: readonly StorySegment[] = ['opening', 'middle', 'setpiece', 'climax', 'ending', 'credits'];

/** What kind of story it is ("heist"), from its words or, failing that, its genre. Some are no kind in particular. */
export function storyKind(ctx: SimContext, script: ScriptKey): { key: string; name: string } | null {
  const all = Object.values(ctx.db.story_kinds);
  const text = ` ${script.title} ${script.logline} `.toLowerCase().replace(/[^\p{L}\p{N}'-]+/gu, ' ');
  const said = all.filter((k) => k.genres.includes(script.genre) && k.words.some((w) => text.includes(` ${w.toLowerCase()} `)));
  if (said.length) return said[0]!;
  const rng = new Rng(`${script.id}:kind`);
  const own = all.filter((k) => k.genres.includes(script.genre));
  return own.length && rng.chance(ctx.cfg.story.kindShare) ? rng.pick(own) : null;
}

/** The empty card for a film this size. */
export function storyShape(ctx: SimContext, scope: number): StorySegment[] {
  const row = ctx.cfg.story.sizes.find((r) => scope < r.below) ?? ctx.cfg.story.sizes.at(-1)!;
  return SEGMENTS.flatMap((s) => Array<StorySegment>(row[s]).fill(s));
}

/** The people a story can use: everyone in the script, plus the cameos someone has been cast in. */
export function storyParts(ctx: SimContext, script: ScriptKey, cast: readonly (CastSlot | null)[] = []): Part[] {
  // A character chosen from the pool goes by their own name; the draft's choices stay the same.
  return scriptParts(ctx, script).filter((p) => !p.optional || cast.some((c) => c?.partId === p.id))
    .map((p) => { const c = cast.find((x) => x?.partId === p.id && x.characterId && x.as); return c ? { ...p, character: { ...p.character, name: c.as! } } : p; });
}

/** Where a beat belongs: made for this kind of story, at home, fits any film, or a gamble here. */
export function beatHome(beat: StoryBeat, genreId: string, kind: string | null): 'kind' | 'home' | 'any' | 'gamble' {
  if (kind && beat.kinds.includes(kind)) return 'kind';
  if (beat.home.includes(genreId)) return 'home';
  return beat.home.length || beat.kinds.length ? 'gamble' : 'any';
}

/** The roles one way of telling a beat names. */
export const rolesOf = (beat: StoryBeat, way: number) => beat.roles.filter((r) => (beat.ways[way] ?? '').includes(`{${r.key}}`));

const isRomance = (b: StoryBeat) => b.category === 'romance';

/** Who has died before each slot. */
function deadBefore(ctx: SimContext, card: StoryCard, at: number): Map<string, number> {
  const dead = new Map<string, number>();
  card.slice(0, at).forEach((s, i) => {
    const b = s.beatId ? ctx.db.story_beats[s.beatId] : undefined;
    if (!b) return;
    for (const k of b.returns) if (s.who[k]) dead.delete(s.who[k]!);
    for (const k of b.dies) if (s.who[k]) dead.set(s.who[k]!, i);
  });
  return dead;
}

/** The one standing against the lead: whoever is written that way, else the biggest part below the lead. */
export function antagonist(parts: readonly Part[]): Part | undefined {
  const others = parts.filter((p) => !isTopRole(p.role));
  return others.find((p) => p.character.villain) ?? parts.find((p, i) => i > 0 && p.character.villain) ?? others.find((p) => p.role === 'supporting') ?? others[0];
}

/** Fill a beat's roles from the people available at that point. Null when it can't be done. */
export function castBeat(ctx: SimContext, parts: readonly Part[], card: StoryCard, at: number, beat: StoryBeat, way: number, rng: Rng): Record<string, string> | null {
  const dead = deadBefore(ctx, card, at);
  const foe = antagonist(parts);
  const who: Record<string, string> = {};
  // A couple stays a couple.
  const pair = isRomance(beat) ? card.slice(0, at).reverse().find((s) => s.beatId && isRomance(ctx.db.story_beats[s.beatId]!) && s.who.a && s.who.b)?.who : undefined;
  for (const r of rolesOf(beat, way)) {
    const free = parts.filter((p) => !Object.values(who).includes(p.id) && (!dead.has(p.id) || beat.returns.includes(r.key)) && (!r.adult || p.character.age.min >= 18));
    const pick = (l: readonly Part[]) => (l.length ? l[Math.min(l.length - 1, Math.floor(rng.next() ** 1.6 * l.length))] : undefined);
    const couple = pair && free.find((p) => p.id === pair[r.key]);
    const p = couple
      ?? (r.want === 'cameo' ? pick(free.filter((x) => x.role === 'cameo'))
        : r.want === 'hero' ? free.find((x) => isTopRole(x.role)) ?? pick(free.filter((x) => x !== foe)) ?? free[0]
          : r.want === 'villain' ? free.find((x) => x === foe) ?? pick(free.filter((x) => !isTopRole(x.role)))
            : r.want === 'support' ? pick(free.filter((x) => (x.role === 'supporting' || x.role === 'ensemble') && x !== foe)) ?? pick(free.filter((x) => !isTopRole(x.role)))
              : pick(free.filter((x) => x !== foe && (r.want !== 'other' || !isTopRole(x.role)))) ?? pick(free));
    if (!p) return null;
    who[r.key] = p.id;
  }
  return who;
}

export interface StoryProblem { at: number; text: string }

/** What doesn't add up on a card, in plain words. Empty means it can be filmed. */
export function storyProblems(ctx: SimContext, script: ScriptKey, card: StoryCard, parts: readonly Part[]): StoryProblem[] {
  const out: StoryProblem[] = [];
  const name = new Map(parts.map((p) => [p.id, p.character.name]));
  const seen = new Set<string>();
  card.forEach((s, at) => {
    if (!s.beatId) return;
    const b = ctx.db.story_beats[s.beatId];
    const say = (text: string) => out.push({ at, text });
    if (!b) return say('This moment is no longer in any content pack');
    if (!b.segments.includes(s.segment)) say(`${b.name} doesn't belong here`);
    const no = beatAllowed(b, script.genre, false);
    if (no) say(`${b.name}: ${no}`);
    if (seen.has(b.id)) say(`${b.name} is already in the film`);
    seen.add(b.id);
    if (b.ways.length && !b.ways[s.way]) say(`${b.name}: choose how it goes`);
    const dead = deadBefore(ctx, card, at);
    const used = new Set<string>();
    for (const r of rolesOf(b, s.way)) {
      const id = s.who[r.key];
      const part = parts.find((p) => p.id === id);
      if (!id || !part) { say(`${b.name}: someone has to be chosen`); continue; }
      if (used.has(id)) say(`${name.get(id)} can't be two people in one scene`);
      used.add(id);
      if (dead.has(id) && !b.returns.includes(r.key)) say(`${name.get(id)} is already dead by then`);
      if (r.adult && part.character.age.min < 18) say(`${name.get(id)} is too young for this`);
    }
  });
  return out;
}

/** A slot as a sentence: "Marshal Quill dies saving Wren." */
export function storyLine(ctx: SimContext, parts: readonly Part[], slot: StorySlot): string {
  const b = slot.beatId ? ctx.db.story_beats[slot.beatId] : undefined;
  if (!b) return '';
  const line = b.ways[slot.way] ?? b.ways[0] ?? b.name;
  return line.replace(/\{(\w)\}/g, (_, k: string) => parts.find((p) => p.id === slot.who[k])?.character.name ?? 'someone');
}

export interface BeatChoice { beat: StoryBeat; home: ReturnType<typeof beatHome>; blocked: string | null }

/** Everything that could go in a slot, best suited first. */
export function beatChoices(ctx: SimContext, script: ScriptKey, card: StoryCard, at: number, parts: readonly Part[]): BeatChoice[] {
  const kind = storyKind(ctx, script)?.key ?? null;
  const order = { kind: 0, home: 1, any: 2, gamble: 3 };
  return Object.values(ctx.db.story_beats).filter((b) => b.segments.includes(card[at]!.segment)).map((beat) => {
    const elsewhere = card.some((s, i) => i !== at && s.beatId === beat.id);
    const blocked = beatAllowed(beat, script.genre, false) ?? (elsewhere ? 'already in the film' : storySlotFor(ctx, script, card, at, beat, parts, 0) ? null : 'nobody left to play it');
    return { beat, home: beatHome(beat, script.genre, kind), blocked };
  }).sort((a, b) => order[a.home] - order[b.home]);
}

/** A beat put in a slot with sensible people, or null when nobody can play it. */
export function storySlotFor(ctx: SimContext, script: ScriptKey, card: StoryCard, at: number, beat: StoryBeat, parts: readonly Part[], roll: number | Rng): StorySlot | null {
  const rng = typeof roll === 'number' ? new Rng(`${script.id}:slot:${at}:${beat.id}:${roll}`) : roll;
  const ways = beat.ways.length ? beat.ways.map((_, i) => i) : [0];
  const first = typeof roll === 'number' ? 0 : rng.int(0, ways.length - 1);
  for (const w of [first, ...ways.filter((x) => x !== first)]) {
    const who = castBeat(ctx, parts, card, at, beat, w, rng);
    if (who) return { segment: card[at]!.segment, beatId: beat.id, who, way: w };
  }
  return null;
}

/** Fill every open slot. `keep` holds the slots that stay as they are. */
export function fillStory(ctx: SimContext, script: ScriptKey, card: StoryCard, parts: readonly Part[], rng: Rng, opts: { keep?: ReadonlySet<number>; style?: StoryStyle; scored?: boolean } = {}): StoryCard {
  const c = ctx.cfg.story;
  const kind = storyKind(ctx, script)?.key ?? null;
  const keep = opts.keep ?? new Set<number>();
  const out = card.map((s, i): StorySlot => (keep.has(i) ? s : { segment: s.segment, beatId: null, who: {}, way: 0 }));
  const beats = Object.values(ctx.db.story_beats);
  let scored = out.filter((s) => s.beatId && !ctx.db.story_beats[s.beatId]?.storyOnly).length;
  for (let at = 0; at < out.length; at++) {
    if (keep.has(at)) continue;
    const s = out[at]!;
    const extra = s.segment === 'middle' && out.findIndex((x) => x.segment === 'middle') !== at;
    if (rng.chance(s.segment === 'credits' ? (opts.style === 'series' ? 0 : c.empty.credits) : extra ? c.empty.middle : 0)) continue;
    const pool = beats.filter((b) => !b.byHand && b.segments.includes(s.segment) && !beatAllowed(b, script.genre, false) && !out.some((x) => x.beatId === b.id)
      && !out.some((x) => x.beatId && (b.fights.includes(x.beatId) || ctx.db.story_beats[x.beatId]!.fights.includes(b.id)))
      && beatHome(b, script.genre, kind) !== 'gamble' && (b.storyOnly || (opts.scored === true && scored < ctx.cfg.beats.free)));
    const weight = (b: StoryBeat) => c.weights[beatHome(b, script.genre, kind)] * (opts.style ? (b.styles.includes(opts.style) ? c.weights.style : 1) : 1);
    for (let tries = 0; tries < 12 && pool.length; tries++) {
      let x = rng.next() * pool.reduce((t, b) => t + weight(b), 0);
      const i = Math.max(0, pool.findIndex((b) => (x -= weight(b)) <= 0));
      const beat = pool.splice(i, 1)[0]!;
      const slot = storySlotFor(ctx, script, out, at, beat, parts, rng);
      if (!slot) continue;
      const before = out[at]!;
      out[at] = slot;
      // Someone who dies here may be needed in a slot that stays.
      if (storyProblems(ctx, script, out, parts).length) { out[at] = before; continue; }
      if (!beat.storyOnly) scored++;
      break;
    }
  }
  return out;
}

/** The story the script arrives with. The same every time; worth nothing either way. */
export function storyDraft(ctx: SimContext, script: ScriptKey): StoryCard {
  const empty = storyShape(ctx, script.scope).map((segment): StorySlot => ({ segment, beatId: null, who: {}, way: 0 }));
  const card = fillStory(ctx, script, empty, storyParts(ctx, script), new Rng(`${script.id}:story`));
  // A long film has room for one more: left open, so the script's own story is worth what it was.
  return lengthRoom(ctx, script) ? withMiddle(card) : card;
}

const middlesOf = (card: StoryCard) => card.flatMap((s, i) => (s.segment === 'middle' ? [i] : []));
const withMiddle = (card: StoryCard): StoryCard => { const at = middlesOf(card).at(-1)! + 1; return [...card.slice(0, at), { segment: 'middle', beatId: null, who: {}, way: 0 }, ...card.slice(at)]; };

/** A booked story after the film's length changed: a slot more in the middle, or one fewer (an empty one if there is one). */
export function refitStory(card: StoryCard, draft: StoryCard): StoryCard {
  const now = middlesOf(card), want = middlesOf(draft).length;
  if (now.length < want) return withMiddle(card);
  if (now.length === want) return card;
  const gone = [...now].reverse().find((i) => !card[i]!.beatId) ?? now.at(-1)!;
  return card.filter((_, i) => i !== gone);
}

/** The beats on a card that count toward the film. */
export const scoredOn = (ctx: SimContext, card: StoryCard): string[] =>
  card.flatMap((s) => (s.beatId && ctx.db.story_beats[s.beatId] && !ctx.db.story_beats[s.beatId]!.storyOnly ? [s.beatId] : []));

/** Is whoever carries the moment up to it? Undefined when it asks nothing, or nobody is cast yet. */
export function storyHint(ctx: SimContext, slot: StorySlot, cast: readonly (CastSlot | null)[], date: GameDate): { actor: Actor; verdict: 'right' | 'fine' | 'stretch' } | undefined {
  const b = slot.beatId ? ctx.db.story_beats[slot.beatId] : undefined;
  const lead = b && rolesOf(b, slot.way)[0];
  const actor = lead && ctx.db.actors[cast.find((c) => c?.partId === slot.who[lead.key])?.personId ?? ''];
  if (!b?.skill || !actor) return undefined;
  const v = personStatsAt(ctx.cfg, actor, date, ctx.statChanges).stats[b.skill] ?? 50;
  return { actor, verdict: v >= ctx.cfg.story.hint.right ? 'right' : v >= ctx.cfg.story.hint.fine ? 'fine' : 'stretch' };
}

/** One change the director would make, in line with what they are best at. */
export function directorPitch(ctx: SimContext, script: ScriptKey, card: StoryCard, parts: readonly Part[], director: Director, date: GameDate, keep: ReadonlySet<number> = new Set()): { at: number; slot: StorySlot; strength: string } | null {
  const st = personStatsAt(ctx.cfg, director, date, ctx.statChanges).stats;
  const best = (['vision', 'craft', 'actors', 'commercial'] as const).reduce((a, b) => ((st[b] ?? 0) > (st[a] ?? 0) ? b : a));
  const likes: Record<typeof best, (b: StoryBeat) => boolean> = {
    vision: (b) => b.styles.includes('critics') || b.styles.includes('shock'), craft: (b) => b.segments.includes('setpiece') || b.skill === 'action',
    actors: (b) => b.skill === 'drama' || b.skill === 'range', commercial: (b) => b.styles.includes('crowd'),
  };
  const rng = new Rng(`${script.id}:pitch:${director.id}`);
  const kind = storyKind(ctx, script)?.key ?? null;
  const options = card.flatMap((s, at) => (keep.has(at) || s.segment === 'credits' ? [] : Object.values(ctx.db.story_beats)
    .filter((b) => b.storyOnly && !b.byHand && b.segments.includes(s.segment) && likes[best](b) && !beatAllowed(b, script.genre, false) && !card.some((x) => x.beatId === b.id) && beatHome(b, script.genre, kind) !== 'gamble' && !card.some((x, k) => k !== at && x.beatId && (b.fights.includes(x.beatId) || ctx.db.story_beats[x.beatId]?.fights.includes(b.id))))
    .map((b) => ({ at, b }))));
  for (let i = 0; i < 12 && options.length; i++) {
    const { at, b } = options.splice(rng.int(0, options.length - 1), 1)[0]!;
    const slot = storySlotFor(ctx, script, card, at, b, parts, rng);
    if (slot && !storyProblems(ctx, script, card.map((s, k) => (k === at ? slot : s)), parts).length) return { at, slot, strength: best };
  }
  return null;
}
