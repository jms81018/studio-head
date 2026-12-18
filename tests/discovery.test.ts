import { describe, expect, it } from 'vitest';
import { defaultBalance as cfg, initialRange, narrowRange, placeRange, reveal, Rng, type DiscoveredStats } from '../engine';

describe('hidden stat discovery', () => {
  it('always contains the true value and stays inside 1-100', () => {
    const rng = new Rng(1);
    for (let truth = 1; truth <= 100; truth++) {
      for (const width of [0, 10, 30, 60, 99]) {
        const r = placeRange(rng, truth, width);
        expect(r.lo).toBeLessThanOrEqual(truth);
        expect(r.hi).toBeGreaterThanOrEqual(truth);
        expect(r.lo).toBeGreaterThanOrEqual(1);
        expect(r.hi).toBeLessThanOrEqual(100);
        expect(r.hi - r.lo).toBe(width);
      }
    }
  });

  it('does not center the range on the truth: the midpoint is useless as a guess', () => {
    // Mid-scale values with a 30-wide range, which has room on both sides.
    const positions: number[] = [];
    let midErr = 0;
    for (let i = 0; i < 4000; i++) {
      const truth = 35 + (i % 31);
      const r = initialRange(cfg, 'save-a', `test:actor.p${i}`, 'ego', truth, 30);
      positions.push((truth - r.lo) / (r.hi - r.lo));
      midErr += Math.abs((r.lo + r.hi) / 2 - truth);
    }
    const mean = positions.reduce((s, p) => s + p, 0) / positions.length;
    const sd = Math.sqrt(positions.reduce((s, p) => s + (p - mean) ** 2, 0) / positions.length);
    // Uniform on [0,1] has mean 0.5 and sd ≈ 0.289. Centered ranges would give sd ≈ 0.
    expect(mean).toBeCloseTo(0.5, 1);
    expect(sd).toBeGreaterThan(0.25);
    // Guessing the midpoint is off by ~width/4 on average.
    expect(midErr / 4000).toBeGreaterThan(6.5);
  });

  it('with the default 60-wide starting range, the midpoint is still a poor guess', () => {
    let midErr = 0;
    for (let i = 0; i < 4000; i++) {
      const truth = 1 + (i % 100);
      const r = initialRange(cfg, 'save-b', `test:actor.p${i}`, 'ego', truth);
      midErr += Math.abs((r.lo + r.hi) / 2 - truth);
    }
    expect(midErr / 4000).toBeGreaterThan(10);
  });

  it('is stable per save and differs between saves', () => {
    const a1 = initialRange(cfg, 'save-a', 'base:actor.x', 'ego', 50);
    const a2 = initialRange(cfg, 'save-a', 'base:actor.x', 'ego', 50);
    expect(a1).toEqual(a2);
    const many = new Set(Array.from({ length: 20 }, (_, i) => initialRange(cfg, `save-${i}`, 'base:actor.x', 'ego', 50).lo));
    expect(many.size).toBeGreaterThan(5);
  });

  it('narrowing stays inside the old range, keeps the truth, and is not centered either', () => {
    const rng = new Rng(9);
    let off = 0;
    for (let i = 0; i < 2000; i++) {
      const truth = rng.int(20, 80);
      const start = placeRange(rng, truth, 60);
      const n = narrowRange(rng, start, truth, 20);
      expect(n.lo).toBeGreaterThanOrEqual(start.lo);
      expect(n.hi).toBeLessThanOrEqual(start.hi);
      expect(n.lo).toBeLessThanOrEqual(truth);
      expect(n.hi).toBeGreaterThanOrEqual(truth);
      expect(n.hi - n.lo).toBe(20);
      off += Math.abs((n.lo + n.hi) / 2 - truth);
    }
    expect(off / 2000).toBeGreaterThan(3);
  });

  it('records reveals in the save table and narrows step by step down to the exact value', () => {
    const disc: DiscoveredStats = {};
    const rng = new Rng(3);
    const widths = [40, 20, 8, 0];
    let prev = initialRange(cfg, 's', 'base:actor.y', 'leakRisk', 73);
    for (const w of widths) {
      const r = reveal(cfg, disc, rng, 's', 'base:actor.y', 'leakRisk', 73, w);
      expect(r.lo).toBeGreaterThanOrEqual(prev.lo);
      expect(r.hi).toBeLessThanOrEqual(prev.hi);
      prev = r;
    }
    expect(disc['base:actor.y']!.leakRisk).toEqual({ lo: 73, hi: 73 });
  });
});
