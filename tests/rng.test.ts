import { describe, expect, it } from 'vitest';
import { Rng } from '../engine';

describe('seeded rng', () => {
  it('is deterministic per seed', () => {
    const a = new Rng('studio');
    const b = new Rng('studio');
    const c = new Rng('other');
    const seqA = Array.from({ length: 5 }, () => a.next());
    expect(Array.from({ length: 5 }, () => b.next())).toEqual(seqA);
    expect(Array.from({ length: 5 }, () => c.next())).not.toEqual(seqA);
  });

  it('resumes exactly from a saved state', () => {
    const a = new Rng(42);
    a.next(); a.next();
    const saved = a.state();
    const expected = [a.next(), a.next(), a.next()];
    const b = new Rng(saved);
    expect([b.next(), b.next(), b.next()]).toEqual(expected);
  });

  it('stays in range and looks roughly uniform / normal', () => {
    const r = new Rng(7);
    let sum = 0;
    let sumN = 0;
    let sumN2 = 0;
    const N = 20000;
    for (let i = 0; i < N; i++) {
      const x = r.next();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
      sum += x;
      const n = r.normal(10, 2);
      sumN += n;
      sumN2 += n * n;
      const k = r.int(1, 6);
      expect(k >= 1 && k <= 6).toBe(true);
    }
    expect(sum / N).toBeCloseTo(0.5, 1);
    const mean = sumN / N;
    expect(mean).toBeCloseTo(10, 0);
    expect(Math.sqrt(sumN2 / N - mean * mean)).toBeCloseTo(2, 0);
  });
});
