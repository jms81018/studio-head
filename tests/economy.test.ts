import { describe, expect, it } from 'vitest';
import { convertMoney, defaultBalance as cfg, priceIndex } from '../engine';

describe('price indices (each year’s dollars)', () => {
  it('is 1.0 in the base year', () => {
    expect(priceIndex(cfg, 'ticketPrice', 1985)).toBeCloseTo(1);
    expect(priceIndex(cfg, 'productionCost', 1985)).toBeCloseTo(1);
  });

  it('rises every year from 1950 to 2080', () => {
    for (const kind of ['ticketPrice', 'productionCost'] as const) {
      for (let y = 1950; y < 2080; y++) expect(priceIndex(cfg, kind, y + 1)).toBeGreaterThan(priceIndex(cfg, kind, y));
    }
  });

  it('a $30M 1985 blockbuster costs roughly $150–200M in 2015', () => {
    const cost = convertMoney(cfg, 30e6, 1985, 2015, 'productionCost');
    expect(cost).toBeGreaterThan(140e6);
    expect(cost).toBeLessThan(210e6);
  });

  it('ticket prices grow slower than production costs', () => {
    expect(priceIndex(cfg, 'ticketPrice', 2015)).toBeLessThan(priceIndex(cfg, 'productionCost', 2015));
  });

  it('round-trips', () => {
    const there = convertMoney(cfg, 1e6, 1985, 2031, 'ticketPrice');
    expect(convertMoney(cfg, there, 2031, 1985, 'ticketPrice')).toBeCloseTo(1e6, 0);
  });
});
