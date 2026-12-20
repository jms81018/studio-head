/**
 * The safety net (step 8a): a credit line with interest, one board bailout, and bankruptcy.
 * Pure: the weekly game and the headless studio runner both call `financeWeek` after a week's money
 * has moved. With no debt and cash at or above zero it changes nothing.
 */
import type { BalanceConfig } from '../config';
import { convertMoney } from './economy';
import type { NetLevel } from '../play/difficulty';

export interface FinanceState {
  /** Owed to the bank. */
  debt: number;
  /** The one bailout has been used. */
  bailoutUsed: boolean;
  /** Consecutive weeks with cash below zero and nothing left to draw. */
  weeksBelow: number;
  /** The line was full last week (so the "line used up" memo goes out once). */
  full?: boolean;
}

export type FinanceEvent =
  | { kind: 'draw'; amount: number }
  | { kind: 'repay'; amount: number }
  | { kind: 'interest'; amount: number }
  | { kind: 'full' }
  | { kind: 'bailout'; amount: number }
  | { kind: 'bankrupt' };

export const newFinance = (): FinanceState => ({ debt: 0, bailoutUsed: false, weeksBelow: 0 });

type Tier = 'indie' | 'mini_major' | 'major';

/** The credit limit for a studio of this tier in this year's dollars. */
export function creditLimit(cfg: BalanceConfig, net: NetLevel, tier: Tier, year: number): number {
  const D = cfg.difficulty;
  return Math.round(convertMoney(cfg, D.credit[tier] * D.net[net]!.creditScale, cfg.economy.baseYear, year, 'productionCost'));
}

/** One week of banking. Returns the new cash and state, and what happened. */
export function financeWeek(cfg: BalanceConfig, net: NetLevel, tier: Tier, year: number, cash: number, st: FinanceState): { cash: number; state: FinanceState; events: FinanceEvent[] } {
  const D = cfg.difficulty;
  const N = D.net[net]!;
  const events: FinanceEvent[] = [];
  const state = { ...st };
  if (state.debt > 0) {
    const interest = state.debt * N.interest / 52;
    if (interest > 0) { cash -= interest; events.push({ kind: 'interest', amount: interest }); }
    if (cash > 0) {
      const repay = Math.min(state.debt, cash * D.repayShare);
      cash -= repay; state.debt -= repay;
      if (state.debt < 1) state.debt = 0;
      events.push({ kind: 'repay', amount: repay });
    }
  }
  if (cash < 0) {
    const limit = creditLimit(cfg, net, tier, year);
    const draw = Math.min(-cash, Math.max(0, limit - state.debt));
    if (draw > 0) { cash += draw; state.debt += draw; events.push({ kind: 'draw', amount: draw }); }
    if (cash < 0 && limit > 0 && !state.full) { state.full = true; events.push({ kind: 'full' }); }
    if (cash < 0 && N.bailout && !state.bailoutUsed) {
      // Fresh capital: clears the deficit and leaves a cushion the size of the credit line.
      const amount = -cash + Math.max(limit, creditLimit(cfg, 'standard', tier, year));
      cash += amount; state.bailoutUsed = true;
      events.push({ kind: 'bailout', amount });
    }
  }
  if (state.full && state.debt < creditLimit(cfg, net, tier, year) * 0.9) delete state.full;
  state.weeksBelow = cash < 0 ? state.weeksBelow + 1 : 0;
  if (state.weeksBelow >= D.bankruptWeeks) events.push({ kind: 'bankrupt' });
  return { cash, state, events };
}
