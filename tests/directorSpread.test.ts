import { beforeAll, describe, expect, it } from 'vitest';
import { defaultBalance, generateTalent, Rng, type SimContext } from '../engine';
import { loadBase } from './helpers';

let base: SimContext;
beforeAll(async () => { const res = await loadBase(); base = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears }; });
const people = (enabled: boolean) => {
  const cfg = { ...defaultBalance, talent: { ...defaultBalance.talent, directorSpread: { ...defaultBalance.talent.directorSpread, enabled } } };
  return generateTalent({ ...base, cfg }, new Rng('spread'), { year: 2000, minAge: 28, maxAge: 40, batch: 't', actors: 5, directors: 200, debutNow: true });
};

describe('newcomer director specialties', () => {
  it('changes only the genre points: names, stats, fees and actors stay the same', () => {
    const a = people(false), b = people(true);
    expect(b.actors).toEqual(a.actors);
    expect(b.directors.map((d) => ({ ...d, genres: {} }))).toEqual(a.directors.map((d) => ({ ...d, genres: {} })));
  });

  it("gives newcomers about the pack draft's spread: strong genres, weak ones, all nine set", () => {
    const pts = defaultBalance.quality.director.genreAffinityPoints;
    const gaps = people(true).directors.map((d) => {
      const v = Object.values(d.genres);
      expect(v.length).toBe(Object.keys(base.db.genres).length);
      expect(v.filter((x) => x >= 18).length).toBeGreaterThanOrEqual(1);
      expect(v.filter((x) => x <= -11).length).toBe(2);
      return (Math.max(...v) - Math.min(...v)) * pts;
    });
    const mean = gaps.reduce((s, x) => s + x, 0) / gaps.length;
    expect(mean).toBeGreaterThan(17); expect(mean).toBeLessThan(21);
  });
});
