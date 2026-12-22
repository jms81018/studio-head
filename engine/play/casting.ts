/** "Cast the rest": the casting director fills the open parts within a budget. A draft for the player to change. */
import type { Script } from '../model/production';
import type { CastSlot } from '../model/production';
import type { SimContext } from '../sim/quality';
import { characterSuit, feeScaleFor, isLeadRole, scriptParts, takesRole, type Part } from '../sim/parts';
import type { ActorOption } from './desk';
import type { GameDate } from '../model/world';

/** What this person asks for this part of this film. */
export const partFee = (ctx: SimContext, o: ActorOption, part: Part, parts: readonly Part[]): number =>
  Math.round(o.fees[part.role] * feeScaleFor(ctx, part.role, parts.map((p) => p.role), o.stats.draw ?? 0));

/** Why this person can't take this part (undefined = they can). */
export function partProblem(ctx: SimContext, o: ActorOption, part: Part): string | undefined {
  const b = isLeadRole(part.role) ? o.busy : part.role === 'supporting' ? o.busySupporting : o.busySmall;
  if (b) return `busy on ‘${b.title}’`;
  if (!takesRole(ctx, o.stats.draw ?? 0, part.role)) return "won't take a part this small";
  return undefined;
}

export const slotFor = (part: Part, personId: string): CastSlot => ({ personId, role: part.role, partId: part.id, as: part.character.name });

export interface CastingDraft {
  /** One per part, locked picks included; null where the money ran out or nobody was free. Cameos are left to the player. */
  cast: (CastSlot | null)[];
  /** The new picks' fees. */
  spent: number;
}

/** Fees as they weigh on the choice: points of fit per share of the parts' money. */
function pick(ctx: SimContext, parts: readonly Part[], options: readonly ActorOption[], locked: readonly (CastSlot | null)[], year: number, price: number): CastingDraft {
  const used = new Set(locked.flatMap((c) => (c ? [c.personId] : [])));
  const w = ctx.cfg.quality.cast.groupWeights;
  const value = ctx.cfg.casting.fill.starValue;
  let spent = 0;
  const cast = parts.map((part, i) => {
    const have = locked[i];
    if (have) return have;
    if (part.optional) return null;
    let best: ActorOption | undefined, bestScore = -Infinity, bestFee = 0;
    for (const o of options) {
      if (used.has(o.actor.id) || partProblem(ctx, o, part)) continue;
      const fee = partFee(ctx, o, part, parts);
      const suit = characterSuit(ctx, o.actor, part.character, year);
      // Someone near the part's age and type, even while that is only for show.
      const looks = -Math.min(12, suit.ageGap) - (suit.rewrite ? 6 : 0) + (suit.type ? 3 : 0);
      const star = isLeadRole(part.role) ? value * ((o.stats.draw ?? 0) - 50) * (part.role === 'co_lead' ? 0.5 : 1) : 0;
      const score = w[part.role] * (o.fit + looks + star) - price * fee;
      if (score > bestScore) { best = o; bestScore = score; bestFee = fee; }
    }
    if (!best) return null;
    used.add(best.actor.id);
    spent += bestFee;
    return slotFor(part, best.actor.id);
  });
  return { cast, spent };
}

/**
 * Fill every open part (cameos aside) for at most `budget`, keeping the locked picks. Uses only what the
 * player can see: fit, draw, age, type and fees. The dearest suitable cast that fits the money.
 */
export function castTheRest(
  ctx: SimContext, script: Pick<Script, 'id' | 'genre' | 'scope'>, options: readonly ActorOption[],
  locked: readonly (CastSlot | null)[], budget: number, date: GameDate,
): CastingDraft {
  const parts = scriptParts(ctx, script);
  const at = (price: number) => pick(ctx, parts, options, locked, date.year, price);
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
  // Even the cheapest cast is too dear: fill from the top until the money runs out.
  let left = budget;
  const cast = fits.cast.map((slot, i) => {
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
  ctx: SimContext, script: Pick<Script, 'id' | 'genre' | 'scope'>, options: readonly ActorOption[], locked: readonly (CastSlot | null)[], filmBudget: number, date: GameDate,
): { least: number; usual: number; most: number } {
  const parts = scriptParts(ctx, script);
  const at = (price: number) => pick(ctx, parts, options, locked, date.year, price).spent;
  const usual = at((ctx.cfg.casting.fill.costWeight * 100) / Math.max(1, filmBudget));
  const least = Math.min(usual, at(1));
  return { least, usual, most: Math.max(usual, at(0)) };
}
