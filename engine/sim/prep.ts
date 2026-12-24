/**
 * Choices before the shoot (docs/proposals/production.md, P3): where it is shot, how its effects are done, and rehearsal.
 * Off until approved. Leaving a choice alone is today's film; each other way buys something and pays for it.
 */
import type { Genre } from '../model/entities';
import type { Prep } from '../model/production';
import type { SimContext } from './quality';

const rules = (ctx: SimContext) => ctx.cfg.production.depth.prep;
export const prepOn = (ctx: SimContext) => rules(ctx).enabled;

/** Only a film with spectacle in it has effects to argue about. */
export const hasEffects = (ctx: SimContext, genre: Pick<Genre, 'spectacle'>) => genre.spectacle >= rules(ctx).effectsFrom;

export interface PrepEffect {
  /** Of the production budget, on top of it, and none of it shows as a bigger film. */
  cost: number;
  /** Of the cast's and director's fees. */
  feeCost: number;
  /** Weeks added before the shoot and to it. */
  pre: number;
  shoot: number;
  quality: number;
  critics: number;
  audience: number;
  legacy: number;
  /** Chances of one more late stretch and of one more overspend (a share of the budget). */
  late: number;
  over: number;
  /** How much of an actor's inconsistency is taken out, and the better chance for someone cast against type. */
  steadier: number;
  gamble: number;
}

const NONE: PrepEffect = { cost: 0, feeCost: 0, pre: 0, shoot: 0, quality: 0, critics: 0, audience: 0, legacy: 0, late: 0, over: 0, steadier: 0, gamble: 0 };

export function prepEffect(ctx: SimContext, prep: Prep | undefined): PrepEffect {
  if (!prep || !prepOn(ctx)) return NONE;
  const r = rules(ctx), out = { ...NONE };
  for (const part of [prep.where === 'location' ? r.location : undefined, prep.effects ? r[prep.effects] : undefined, prep.rehearse ? r.rehearsal : undefined])
    for (const [k, v] of Object.entries(part ?? {})) out[k as keyof PrepEffect] += v;
  return out;
}

/** What the choices add to the cost of a film. */
export const prepCost = (ctx: SimContext, prep: Prep | undefined, budget: number, fees: number) => {
  const e = prepEffect(ctx, prep);
  return Math.round(e.cost * budget + e.feeCost * fees);
};
