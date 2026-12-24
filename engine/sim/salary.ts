import { parseId } from '../model/common';
import type { Actor, Director } from '../model/entities';
import type { CastSlot } from '../model/production';
import type { GameDate } from '../model/world';
import { personStatsAt } from './aging';
import { convertMoney, priceIndex } from './economy';
import type { SimContext } from './quality';
import { clamp } from './util';

/**
 * Market rate for an actor with this draw, in the given year's dollars.
 * Rises steeply with draw so stars are always expensive.
 */
export function actorMarketRate(ctx: SimContext, draw: number, ego: number, year: number): number {
  const s = ctx.cfg.salary;
  const base = s.minFee + (s.maxFee - s.minFee) * Math.pow(clamp(draw, 0, 100) / 100, s.drawExponent);
  const egoFactor = 1 + s.egoPremium * (ego - 50) / 50;
  return base * egoFactor * priceIndex(ctx.cfg, 'productionCost', year) / priceIndex(ctx.cfg, 'productionCost', ctx.cfg.economy.baseYear);
}

/**
 * What an actor asks for a role right now: their quoted fee (from data, moved with their
 * draw since peak), clamped to the market rate for their current draw, times the role share.
 * `scale`: feeScaleFor the whole cast (sim/parts.ts), 1 for today's three-person casts.
 */
export function actorFee(ctx: SimContext, actor: Actor, role: CastSlot['role'], date: GameDate, scale = 1): number {
  const s = ctx.cfg.salary;
  const agreed = ctx.deals?.[actor.id];
  if (agreed !== undefined) return Math.round(agreed * s.roleShare[role] * scale);
  const now = personStatsAt(ctx.cfg, actor, date, ctx.statChanges);
  const basis = feeBasis(ctx, now.stats, experience(ctx.cfg.salary.experienceYears, actor.debutYear, date.year));
  const market = actorMarketRate(ctx, basis, now.hidden.ego!, date.year);
  const fromYear = ctx.currencyYears[parseId(actor.id)?.pack ?? 'base'] ?? ctx.cfg.economy.baseYear;
  const peakBasis = Math.max(1, feeBasis(ctx, actor.stats, 1));
  const quoted = convertMoney(ctx.cfg, actor.salary.base, fromYear, date.year, 'productionCost') * Math.pow(basis / peakBasis, s.drawExponent);
  return Math.round(clamp(quoted, market * s.clampMin, market * s.clampMax) * s.roleShare[role] * scale * (ctx.loans?.[actor.id] ?? 1));
}

/**
 * How established someone is, 0–1: years since debut over the years it takes the business
 * to know what they're worth. Unproven people are priced on fame, not skill. That is where
 * cheap skill comes from: a brilliant newcomer costs what an unknown costs.
 */
export function experience(years: number, debutYear: number, year: number): number {
  return years <= 0 ? 1 : clamp((year - debutYear) / years, 0, 1);
}

/**
 * What an actor's price is based on: their draw, blended with their best acting stat by
 * salary.skillWeight, and only as far as their track record (experience 0–1) lets the market see it.
 */
export function feeBasis(ctx: SimContext, stats: Readonly<Record<string, number>>, exp = 1): number {
  const w = ctx.cfg.salary.skillWeight * exp;
  const draw = stats.draw ?? 0;
  if (w === 0) return draw;
  const skill = Math.max(stats.action ?? 0, stats.comedy ?? 0, stats.drama ?? 0);
  return draw * (1 - w) + skill * w;
}

export function directorFee(ctx: SimContext, director: Director, date: GameDate): number {
  const agreed = ctx.deals?.[director.id];
  if (agreed !== undefined) return agreed;
  const s = ctx.cfg.salary;
  const st = personStatsAt(ctx.cfg, director, date, ctx.statChanges).stats;
  // Priced on what they deliver on screen and at the box office, as far as their track record shows it.
  const proven = (st.vision! + st.craft! + st.actorDirection! + st.commercial!) / 4;
  const reputation = s.unprovenReputation + (proven - s.unprovenReputation) * experience(s.directorExperienceYears, director.debutYear, date.year);
  const market = (s.directorMinFee + (s.directorMaxFee - s.directorMinFee) * Math.pow(reputation / 100, s.directorExponent))
    * priceIndex(ctx.cfg, 'productionCost', date.year) / priceIndex(ctx.cfg, 'productionCost', ctx.cfg.economy.baseYear);
  const fromYear = ctx.currencyYears[parseId(director.id)?.pack ?? 'base'] ?? ctx.cfg.economy.baseYear;
  const quoted = convertMoney(ctx.cfg, director.salary.base, fromYear, date.year, 'productionCost');
  return Math.round(clamp(quoted, market * s.clampMin, market * s.clampMax) * (ctx.loans?.[director.id] ?? 1));
}
