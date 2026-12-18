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
 */
export function actorFee(ctx: SimContext, actor: Actor, role: CastSlot['role'], date: GameDate): number {
  const s = ctx.cfg.salary;
  const now = personStatsAt(ctx.cfg, actor, date, ctx.statChanges);
  const draw = now.stats.draw!;
  const market = actorMarketRate(ctx, draw, now.hidden.ego!, date.year);
  const fromYear = ctx.currencyYears[parseId(actor.id)?.pack ?? 'base'] ?? ctx.cfg.economy.baseYear;
  const peakDraw = Math.max(1, actor.stats.draw);
  const quoted = convertMoney(ctx.cfg, actor.salary.base, fromYear, date.year, 'productionCost') * Math.pow(draw / peakDraw, s.drawExponent);
  return Math.round(clamp(quoted, market * s.clampMin, market * s.clampMax) * s.roleShare[role]);
}

export function directorFee(ctx: SimContext, director: Director, date: GameDate): number {
  const s = ctx.cfg.salary;
  const st = personStatsAt(ctx.cfg, director, date, ctx.statChanges).stats;
  const reputation = (st.vision! + st.craft! + st.commercial!) / 3;
  const market = (s.directorMinFee + (s.directorMaxFee - s.directorMinFee) * Math.pow(reputation / 100, s.directorExponent))
    * priceIndex(ctx.cfg, 'productionCost', date.year) / priceIndex(ctx.cfg, 'productionCost', ctx.cfg.economy.baseYear);
  const fromYear = ctx.currencyYears[parseId(director.id)?.pack ?? 'base'] ?? ctx.cfg.economy.baseYear;
  const quoted = convertMoney(ctx.cfg, director.salary.base, fromYear, date.year, 'productionCost');
  return Math.round(clamp(quoted, market * s.clampMin, market * s.clampMax));
}
