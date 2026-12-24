import { describe, expect, it } from 'vitest';
import {
  combinePackSources, computeBoxOffice, contextFor, defaultBalance, distributorCut, frontLoad, loadPacks, memoryPackSource, normalCrowding, Rng, seasonFactor, studioRevenue, typicalMarketing,
  type BoxOfficeInputs, type SimContext,
} from '../engine';
import { fsPackSource } from '../platform/node/fsPackSource';
import { starDiscount } from '../tools/import/stats';
import { loadBase, PACKS_DIR } from './helpers';

const base = await loadBase();
const plain = contextFor(base, defaultBalance);
const led: SimContext = { ...plain, universe: { startYear: 2008, inventNewcomers: false, rollHidden: false, boxOffice: 'opening_led' } };
const film = (ctx: SimContext, genre: string, more: Partial<BoxOfficeInputs> = {}) => {
  const g = ctx.db.genres[`base:genre.${genre}`]!;
  const year = more.year ?? 2008;
  const usual = normalCrowding(ctx, seasonFactor(ctx, 20));
  return computeBoxOffice(ctx, {
    year, week: 20, genre: g, criticScore: 60, audienceScore: 65, leadDraw: 50, franchiseFanbase: 0, fanReactionPct: 0, hypePct: 0, inspired: false,
    marketingSpend: typicalMarketing(ctx, g, year), budgetRatio: 1, distribution: { domestic: 70, international: 70 }, crowdingBefore: usual, crowdingAfter: usual, ...more,
  }, new Rng('same'));
};

describe('the opening-led box office', () => {
  it('is off unless a universe asks for it', async () => {
    expect(base.universe?.rules).toBeUndefined();
    expect(frontLoad(plain, 2008)).toBe(1);
    // Size plays no part in the base game.
    expect(film(plain, 'action', { scope: 3 })).toEqual(film(plain, 'action'));
    expect(film(plain, 'action').factors.front).toBeUndefined();
    const pack = { 'pack.json': { id: 'alt', name: 'Alt', version: '1.0.0', formatVersion: 1, dependencies: ['base'], universe: { startYear: 2008, boxOffice: 'opening_led' } } };
    const res = await loadPacks(combinePackSources(fsPackSource(PACKS_DIR), memoryPackSource({ alt: pack })), { universe: 'alt' });
    expect(frontLoad(contextFor(res, defaultBalance), 2008)).toBeGreaterThan(1.5);
  });
  it('moves money to the first weekend without changing an ordinary film\'s total', () => {
    const a = film(plain, 'action'), b = film(led, 'action');
    expect(b.openingWeekend / a.openingWeekend).toBeGreaterThan(1.3);
    expect(Math.abs(b.domestic / a.domestic - 1)).toBeLessThan(0.06); // quality counts a little less, that is all
    expect(b.legs).toBeLessThan(a.legs);
    expect(b.weekly.reduce((s, x) => s + x, 0) / b.domestic).toBeCloseTo(1, 2);
  });
  it('helps big productions, and leaves less to stars and reviews', () => {
    expect(film(led, 'action', { scope: 3 }).domestic).toBeGreaterThan(1.5 * film(led, 'action').domestic);
    expect(film(led, 'action', { scope: 0.5 }).domestic).toBe(film(led, 'action').domestic);
    const lift = (ctx: SimContext, x: Partial<BoxOfficeInputs>) => film(ctx, 'comedy', x).domestic / film(ctx, 'comedy').domestic;
    expect(lift(led, { leadDraw: 90 })).toBeLessThan(lift(plain, { leadDraw: 90 }));
    expect(lift(led, { audienceScore: 85, criticScore: 80 })).toBeLessThan(lift(plain, { audienceScore: 85, criticScore: 80 }));
  });
  it('prices the biggest stars lower in an imported world', () => {
    expect([10, 40, 60, 80, 95].map((d) => Math.round(100 * starDiscount(d)))).toEqual([100, 100, 80, 60, 60]);
  });
});

describe("the distributor's cut", () => {
  it('is paid only by companies whose films another studio releases', () => {
    for (const s of Object.values(base.db.studios)) expect(distributorCut(plain, s)).toBe(0);
    const cut = distributorCut(plain, { producer: { releasedBy: 'base:studio.silver_harbor', owns: true } });
    expect(cut).toBe(0.08);
    expect(distributorCut(plain, { producer: { owns: true } })).toBe(0);
    expect(studioRevenue(plain, 50e6, 40e6, 2008, cut).total).toBeCloseTo(studioRevenue(plain, 50e6, 40e6, 2008).total * 0.92, 0);
  });
});
