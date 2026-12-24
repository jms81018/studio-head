import { describe, expect, it } from 'vitest';
import { contextFor, defaultBalance, filmSize, type SimContext } from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const make = (count: number, led: boolean): SimContext => {
  const cfg = structuredClone(defaultBalance); cfg.boxOffice.openingLed.countFees = count;
  const ctx = contextFor(res, cfg);
  return led ? { ...ctx, universe: { startYear: 2008, inventNewcomers: false, rollHidden: false, boxOffice: 'opening_led' } } : ctx;
};
const drama = res.db.genres['base:genre.drama']!, cast = Object.keys(res.db.actors).slice(0, 5).map((personId, i) => ({ personId, role: i ? 'supporting' as const : 'lead' as const }));

describe('how big a film looks', () => {
  it('is the size of its script unless fees are switched on, and never changes in the base game', () => {
    expect(defaultBalance.boxOffice.openingLed.countFees).toBe(0);
    expect(filmSize(make(0, true), drama, 1.2, cast, undefined, { year: 1985, week: 1 })).toBe(1.2);
    expect(filmSize(make(1, false), drama, 1.2, cast, undefined, { year: 1985, week: 1 })).toBe(1.2);
  });

  it('when on, measures the bill against a usual cast, so cheap and dear casts pull opposite ways', () => {
    const at = (n: number) => filmSize(make(1, true), drama, 1.2, cast.slice(0, n), undefined, { year: 2008, week: 1 });
    expect(at(0)).toBeLessThan(1.2);
    expect(at(0)).toBeGreaterThanOrEqual(0.6);
    expect(at(5)).toBeGreaterThan(at(1));
  });
});
