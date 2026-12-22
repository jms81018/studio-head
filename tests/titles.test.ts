import { expect, it } from 'vitest';
import { defaultBalance, generateTitle, Rng, type SimContext } from '../engine';
import { loadBase } from './helpers';

it('neither the history book nor the generator uses a title a real film already has', async () => {
  const res = await loadBase();
  const ctx: SimContext = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears };
  const bare = (t: string) => t.toLowerCase().replace(/^(the|a|an) /, '');
  const taken = new Set(['Witness', 'Verdict', 'Midnight Express', 'Frequency', 'Getaway'].map(bare));
  expect(Object.values(res.db.films).filter((f) => taken.has(bare(f.title)))).toEqual([]);
  const rng = new Rng('titles');
  let twisted = 0;
  for (let i = 0; i < 20000; i++) {
    const t = generateTitle(ctx, rng, rng.pick(Object.values(res.db.genres)));
    expect(taken.has(bare(t)), t).toBe(false);
    if (/^(the )?(witness|verdict|frequency) \w/i.test(t)) twisted++;
  }
  expect(twisted).toBeGreaterThan(0);
});
