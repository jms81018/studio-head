import type { BalanceConfig } from '../config';

export type PriceKind = 'ticketPrice' | 'productionCost';

/**
 * Price index for a year, relative to economy.baseYear (= 1.0).
 * Log-linear interpolation between keyframes, compounding tailRate outside them.
 */
export function priceIndex(cfg: BalanceConfig, kind: PriceKind, year: number): number {
  const { keyframes, tailRate } = cfg.economy[kind];
  const points = Object.entries(keyframes)
    .map(([y, v]) => [Number(y), v] as const)
    .sort((a, b) => a[0] - b[0]);
  const first = points[0]!;
  const last = points.at(-1)!;
  if (year <= first[0]) return first[1] / Math.pow(1 + tailRate, first[0] - year);
  if (year >= last[0]) return last[1] * Math.pow(1 + tailRate, year - last[0]);
  for (let i = 1; i < points.length; i++) {
    const [y1, v1] = points[i]!;
    if (year <= y1) {
      const [y0, v0] = points[i - 1]!;
      const t = (year - y0) / (y1 - y0);
      return Math.exp(Math.log(v0) + t * (Math.log(v1) - Math.log(v0)));
    }
  }
  return last[1];
}

/** Convert an amount from one year's dollars to another's. */
export function convertMoney(cfg: BalanceConfig, amount: number, fromYear: number, toYear: number, kind: PriceKind): number {
  if (fromYear === toYear) return amount;
  return (amount * priceIndex(cfg, kind, toYear)) / priceIndex(cfg, kind, fromYear);
}
