/**
 * How big a film looks to the public. The 2008 mod's opening rules were fitted to real films by their whole budget, and a real
 * budget includes the stars. boxOffice.openingLed.countFees says how much of our own fees count the same way (0 = the script's size alone),
 * measured from usualFees, the share of its budget a film usually pays in fees.
 */
import type { Genre } from '../model/entities';
import type { CastSlot } from '../model/production';
import type { GameDate } from '../model/world';
import { openingLed } from './boxoffice';
import { feeScaleOf } from './parts';
import { budgetNeeded, type SimContext } from './quality';
import { actorFee, directorFee } from './salary';

export function filmSize(ctx: SimContext, genre: Genre, scope: number, cast: readonly CastSlot[], directorId: string | undefined, date: GameDate): number {
  const count = openingLed(ctx)?.countFees ?? 0;
  if (!count) return scope;
  const roles = cast.map((c) => c.role), director = directorId ? ctx.db.directors[directorId] : undefined;
  const fees = cast.reduce((s, c) => { const a = ctx.db.actors[c.personId]; return a ? s + actorFee(ctx, a, c.role, date, feeScaleOf(ctx, a, c.role, roles, date)) : s; }, 0) + (director ? directorFee(ctx, director, date) : 0);
  // Against what a film this size usually pays: the usual cast leaves it as it is.
  const usual = openingLed(ctx)!.usualFees * scope;
  return Math.max(scope / 2, scope + count * (fees / Math.max(1, budgetNeeded(ctx, genre, 1, date.year)) - usual));
}
