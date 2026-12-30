/** "Cast the rest": the casting director fills the open parts within a budget. A draft for the player to change. */
import type { Script } from '../model/production';
import type { CastSlot } from '../model/production';
import type { SimContext } from '../sim/quality';
import { characterSuit, feeScaleFor, isLeadRole, scriptParts, takesRole, type Part } from '../sim/parts';
import type { ActorOption } from './desk';
import type { GameDate } from '../model/world';

/** What this person asks for this part of this film. */
export const partFee = (ctx: SimContext, o: ActorOption, part: Part, parts: readonly Part[]): number =>
  Math.round(o.fees[part.role] * feeScaleFor(ctx, part.role, parts.map((p) => p.role), o.stats.draw ?? 0, o.standing));

/** Why this person can't take this part (undefined = they can). */
export function partProblem(ctx: SimContext, o: ActorOption, part: Part): string | undefined {
  const b = isLeadRole(part.role) ? o.busy : part.role === 'supporting' ? o.busySupporting : o.busySmall;
  if (b) return `busy on ‘${b.title}’`;
  if (!takesRole(ctx, o.stats.draw ?? 0, part.role, o.standing)) return "won't take a part this small";
  return undefined;
}

export const slotFor = (part: Part, personId: string): CastSlot => ({ personId, role: part.role, partId: part.id, as: part.character.name });

/** How the casting director goes about it. Uses only what the player can see. */
export type CastingStyle = 'stars' | 'balanced' | 'rising' | 'character';
export const CASTING_STYLES: readonly { id: CastingStyle; name: string; note: string }[] = [
  { id: 'balanced', name: 'Balanced', note: 'One name to sell the picture, and good fits around them.' },
  { id: 'stars', name: 'Stars', note: 'Big names in the leads. Expensive.' },
  { id: 'rising', name: 'Rising talent', note: 'Young, cheap and better than they are famous.' },
  { id: 'character', name: 'Character actors', note: 'The best fit for every part. Fame ignored.' },
];

/** What the casting director knows about the known characters in the script. */
export interface CastingNotes {
  parts: readonly Part[];
  /** People already remembered as another known character. */
  taken?: (personId: string, characterId: string) => boolean;
  /** Who had the part last, when people liked them in it. */
  last?: (personId: string, characterId: string) => boolean;
}

export interface CastingDraft {
  /** One per part, locked picks included; null where the money ran out or nobody was free. Cameos are left to the player. */
  cast: (CastSlot | null)[];
  /** The new picks' fees. */
  spent: number;
}

/** "Mrs. Hale" is a woman and "Mr. Hale" a man, even where the part could be anyone's: the casting director reads the name. */
const titled = (name: string): 'female' | 'male' | undefined => (/^(Mrs|Ms|Miss|Lady|Aunt|Sister)\b/.test(name) ? 'female' : /^(Mr|Sir|Lord|Uncle|Father)\b/.test(name) ? 'male' : undefined);
const misread = (o: ActorOption, part: Part): number => { const t = titled(part.character.name); return t && o.actor.gender !== t && o.actor.gender !== 'nonbinary' ? 40 : 0; };

/** Extra points for someone in a part, on top of fit and looks. */
type Taste = (o: ActorOption, part: Part) => number;

/** Everyone who could play each part, scored but for money. Finding the right price asks the same question many times over. */
type Rated = Map<number, { o: ActorOption; score: number; fee: number }[]>;

/** Fees as they weigh on the choice: points of fit per share of the parts' money. */
function pick(ctx: SimContext, parts: readonly Part[], options: readonly ActorOption[], locked: readonly (CastSlot | null)[], year: number, price: number, taste?: Taste, rated: Rated = new Map()): CastingDraft {
  const used = new Set(locked.flatMap((c) => (c ? [c.personId] : [])));
  const w = ctx.cfg.quality.cast.groupWeights;
  const value = ctx.cfg.casting.fill.starValue;
  let spent = 0;
  const cast = parts.map((part, i) => {
    const have = locked[i];
    if (have) return have;
    if (part.optional) return null;
    let best: ActorOption | undefined, bestScore = -Infinity, bestFee = 0;
    let list = rated.get(i);
    if (!list) {
      list = [];
      for (const o of options) {
        if (partProblem(ctx, o, part)) continue;
        const suit = characterSuit(ctx, o.actor, part.character, year);
        // Someone near the part's age and type, even while that is only for show.
        const looks = -Math.min(12, suit.ageGap) - (suit.rewrite ? 6 : 0) - misread(o, part) + (suit.type ? 3 : 0);
        const star = taste ? taste(o, part) : isLeadRole(part.role) ? value * ((o.stats.draw ?? 0) - 50) * (part.role === 'co_lead' ? 0.5 : 1) : 0;
        list.push({ o, score: w[part.role] * (o.fit + looks + star), fee: partFee(ctx, o, part, parts) });
      }
      rated.set(i, list);
    }
    for (const x of list) {
      const score = x.score - price * x.fee;
      if (score > bestScore && !used.has(x.o.actor.id)) { best = x.o; bestScore = score; bestFee = x.fee; }
    }
    if (!best) return null;
    used.add(best.actor.id);
    spent += bestFee;
    return slotFor(part, best.actor.id);
  });
  return { cast, spent };
}

/**
 * The player's "Cast the rest": fill the open parts in a style. The budget is a ceiling, not a target: each pick has to be worth
 * its fee. `seen` counts how often each person was already suggested for this film, so asking again brings new faces.
 */
export function castInStyle(
  ctx: SimContext, script: Pick<Script, 'id' | 'genre' | 'scope' | 'world'>, options: readonly ActorOption[], locked: readonly (CastSlot | null)[],
  budget: number, filmBudget: number, date: GameDate, style: CastingStyle, seen: ReadonlyMap<string, number> = new Map(), notes?: CastingNotes,
): CastingDraft {
  const f = ctx.cfg.casting.fill;
  const st = f.styles[style]!;
  const taste: Taste = (o, part) => {
    const draw = o.stats.draw ?? 0;
    const lead = isLeadRole(part.role);
    const fame = lead ? (part.role === 'co_lead' ? st.coLeadDraw : st.leadDraw) * (Math.min(draw, st.nameDraw) - 50) : -f.aListPenalty * Math.max(0, draw - f.aList);
    // One name sells the picture; two are an extravagance.
    const extravagant = part.role === 'lead' || part.role === 'voice' ? st.overName * Math.max(0, draw - st.nameDraw) * 0.6 : 0;
    // Nobody that big is asked to play a part this small.
    const limit = part.role === 'lead' || part.role === 'voice' || (part.role === 'co_lead' && style === 'stars') ? undefined : f.standing[part.role];
    const tooBig = limit === undefined ? 0 : f.standing.penalty * 100 * Math.max(0, o.standing - limit);
    // Written for a woman, a man, or someone young: offer that, and anyone else only when nobody is left. The player can still
    // cast against it by hand.
    const suit = characterSuit(ctx, o.actor, part.character, date.year);
    const wrong = (suit.rewrite || misread(o, part) ? 200 : 0) + Math.min(30, suit.ageGap);
    // Everybody has a picture of a known character: age and type count for more, and nobody wants another hero's face.
    const k = part.known, n = f.known;
    const known = !k ? 0 : (suit.type === true ? n.type : suit.type === false ? -n.type : 0) - n.perYear * Math.min(20, suit.ageGap) - (notes?.taken?.(o.actor.id, k) ? n.taken : 0) + (notes?.last?.(o.actor.id, k) ? n.last : 0);
    return fame - extravagant - tooBig - wrong + known + st.perYear * Math.max(0, st.youngAge - o.age) + st.upside * Math.max(0, o.fit - draw) - f.repeatPenalty * (seen.get(o.actor.id) ?? 0);
  };
  const parts = notes?.parts ?? scriptParts(ctx, script);
  const rated: Rated = new Map();
  const at = (price: number) => pick(ctx, parts, options, locked, date.year, price, taste, rated);
  let lo = (f.costWeight * st.cost * 100) / Math.max(1, filmBudget), hi = lo;
  let best = at(hi);
  for (let i = 0; i < 24 && best.spent > budget; i++) { lo = hi; hi *= 2; best = at(hi); }
  if (best.spent > budget) return trim(ctx, parts, options, locked, best, budget);
  // The lightest hand on money that still fits.
  if (hi > lo) for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; const t = at(mid); if (t.spent <= budget) { hi = mid; best = t; } else lo = mid; }
  return best;
}

/**
 * The balance bots' picker. Fill every open part (cameos aside) for at most `budget`, keeping the locked picks. Uses only what the
 * player can see: fit, draw, age, type and fees. The dearest suitable cast that fits the money.
 */
export function castTheRest(
  ctx: SimContext, script: Pick<Script, 'id' | 'genre' | 'scope' | 'world'>, options: readonly ActorOption[],
  locked: readonly (CastSlot | null)[], budget: number, date: GameDate,
): CastingDraft {
  const parts = scriptParts(ctx, script);
  const rated: Rated = new Map();
  const at = (price: number) => pick(ctx, parts, options, locked, date.year, price, undefined, rated);
  let best = at(0);
  if (best.spent <= budget) return best;
  // Find the lowest weight on money that brings the bill inside the budget.
  let lo = 0, hi = 1e-6;
  let fits = at(hi);
  for (let i = 0; i < 24 && fits.spent > budget; i++) { lo = hi; hi *= 4; fits = at(hi); }
  if (fits.spent <= budget) {
    best = fits;
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) / 2;
      const t = at(mid);
      if (t.spent <= budget) { hi = mid; if (t.spent > best.spent) best = t; } else lo = mid;
    }
    return best;
  }
  return trim(ctx, parts, options, locked, fits, budget);
}

/** Even the cheapest cast is too dear: fill from the top until the money runs out. */
function trim(ctx: SimContext, parts: readonly Part[], options: readonly ActorOption[], locked: readonly (CastSlot | null)[], full: CastingDraft, budget: number): CastingDraft {
  let left = budget;
  const cast = full.cast.map((slot, i) => {
    if (!slot || locked[i]) return slot;
    const fee = partFee(ctx, options.find((o) => o.actor.id === slot.personId)!, parts[i]!, parts);
    if (fee > left) return null;
    left -= fee;
    return slot;
  });
  return { cast, spent: budget - left };
}

/** A sensible budget for the open parts, and the least and most worth offering. */
export function castingBudgets(
  ctx: SimContext, script: Pick<Script, 'id' | 'genre' | 'scope' | 'world'>, options: readonly ActorOption[], locked: readonly (CastSlot | null)[], filmBudget: number, date: GameDate,
  style?: CastingStyle, notes?: CastingNotes,
): { least: number; usual: number; most: number } {
  const parts = notes?.parts ?? scriptParts(ctx, script);
  const at = (price: number) => pick(ctx, parts, options, locked, date.year, price).spent;
  // With a style, the usual budget is what that style would spend if left alone, with a little room to swap.
  const usual = style ? 1.1 * castInStyle(ctx, script, options, locked, Infinity, filmBudget, date, style, undefined, notes).spent : at((ctx.cfg.casting.fill.costWeight * 100) / Math.max(1, filmBudget));
  const least = Math.min(usual, at(1));
  return { least, usual, most: Math.max(usual, at(0)) };
}
