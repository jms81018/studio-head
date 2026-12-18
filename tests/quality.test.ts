import { describe, expect, it } from 'vitest';
import {
  budgetNeeded, computeQuality, defaultBalance, Rng, type BalanceConfig, type CastSlot, type FilmPlan, type SimContext,
} from '../engine';
import { loadBase } from './helpers';

const { db, currencyYears } = await loadBase();
const ctxWith = (cfg: BalanceConfig = defaultBalance): SimContext => ({ cfg, db, currencyYears });
const ctx = ctxWith();
const date = { year: 1985, week: 10 };
const A = (s: string) => `base:actor.${s}`;

function plan(opts: { genre?: string; script?: number; director?: string; cast?: CastSlot[]; budgetRatio?: number }): FilmPlan {
  const genre = db.genres[`base:genre.${opts.genre ?? 'drama'}`]!;
  return {
    script: { id: 'test:script.x', title: 'X', genre: genre.id, logline: '', quality: opts.script ?? 60, scope: 1 },
    studioId: 'base:studio.silver_harbor',
    directorId: `base:director.${opts.director ?? 'viktor_allard'}`,
    cast: opts.cast ?? [{ personId: A('agnes_thorley'), role: 'lead' }],
    budget: budgetNeeded(ctx, genre, 1, date.year) * (opts.budgetRatio ?? 1),
    shootDate: date,
  };
}

/** Average quality over many runs (fixed seed, so deterministic). */
function avg(p: FilmPlan, c: SimContext = ctx, runs = 3000) {
  const rng = new Rng('avg');
  let sum = 0;
  for (let i = 0; i < runs; i++) sum += computeQuality(c, p, rng).quality;
  return sum / runs;
}

describe('quality model', () => {
  it('is deterministic for a seed and stays within 1-100', () => {
    const p = plan({});
    const a = computeQuality(ctx, p, new Rng(5));
    const b = computeQuality(ctx, p, new Rng(5));
    expect(a).toEqual(b);
    const rng = new Rng(1);
    for (let i = 0; i < 2000; i++) {
      const q = computeQuality(ctx, plan({ script: i % 100 + 1, budgetRatio: (i % 7) / 3 }), rng).quality;
      expect(q).toBeGreaterThanOrEqual(1);
      expect(q).toBeLessThanOrEqual(100);
    }
  });

  it('the breakdown adds up to the final quality', () => {
    const rng = new Rng(2);
    for (let i = 0; i < 200; i++) {
      const b = computeQuality(ctx, plan({ script: 20 + (i % 70) }), rng);
      const sum = b.story + b.castEffect + b.budgetEffect + b.noise + b.eventEffect;
      expect(b.quality).toBe(Math.round(Math.min(100, Math.max(1, sum))));
    }
  });

  it('a better script makes a better film, all else equal', () => {
    expect(avg(plan({ script: 85 }))).toBeGreaterThan(avg(plan({ script: 55 })) + 15);
  });

  it('a bad director costs a great script more than a great director gains a bad one', () => {
    const greatScriptGreatDir = avg(plan({ script: 88, director: 'viktor_allard' }));
    const greatScriptWeakDir = avg(plan({ script: 88, director: 'teddy_brennan' }));
    const badScriptWeakDir = avg(plan({ script: 28, director: 'teddy_brennan' }));
    const badScriptGreatDir = avg(plan({ script: 28, director: 'viktor_allard' }));
    expect(greatScriptWeakDir).toBeLessThan(greatScriptGreatDir - 10);
    expect(badScriptGreatDir).toBeGreaterThan(badScriptWeakDir + 8);
    // But a rescued bad script never reaches a botched great one.
    expect(badScriptGreatDir).toBeLessThan(greatScriptWeakDir - 15);
  });

  it('stars barely lift a bad script’s quality (they sell tickets instead)', () => {
    const stars = avg(plan({ genre: 'romance', script: 28, director: 'teddy_brennan', cast: [{ personId: A('sterling_ashby'), role: 'lead' }, { personId: A('tamsin_greer'), role: 'lead' }] }));
    const nobodies = avg(plan({ genre: 'romance', script: 28, director: 'teddy_brennan', cast: [{ personId: A('gus_halvorsen'), role: 'lead' }, { personId: A('celeste_duvall'), role: 'lead' }] }));
    expect(stars - nobodies).toBeGreaterThan(0);
    expect(stars - nobodies).toBeLessThan(4);
  });

  it('draw has no effect on quality', () => {
    const base = db.actors[A('sterling_ashby')]!;
    const famous = { ...base, stats: { ...base.stats, draw: 100 } };
    const unknown = { ...base, stats: { ...base.stats, draw: 1 } };
    const p = plan({ genre: 'romance', cast: [{ personId: base.id, role: 'lead' }] });
    const q1 = computeQuality({ ...ctx, db: { ...db, actors: { ...db.actors, [base.id]: famous } } }, p, new Rng(3));
    const q2 = computeQuality({ ...ctx, db: { ...db, actors: { ...db.actors, [base.id]: unknown } } }, p, new Rng(3));
    expect(q1.quality).toBe(q2.quality);
  });

  it('miscasting hurts', () => {
    const star = avg(plan({ genre: 'action', director: 'rosa_kincaid', cast: [{ personId: A('cole_brannigan'), role: 'lead' }] }));
    const miscast = avg(plan({ genre: 'action', director: 'rosa_kincaid', cast: [{ personId: A('agnes_thorley'), role: 'lead' }] }));
    expect(miscast).toBeLessThan(star - 2);
  });

  it('underfunding hurts spectacle genres more; extra money helps only a little', () => {
    const actionFull = avg(plan({ genre: 'action', director: 'rosa_kincaid', cast: [{ personId: A('cole_brannigan'), role: 'lead' }] }));
    const actionHalf = avg(plan({ genre: 'action', director: 'rosa_kincaid', cast: [{ personId: A('cole_brannigan'), role: 'lead' }], budgetRatio: 0.5 }));
    const actionDouble = avg(plan({ genre: 'action', director: 'rosa_kincaid', cast: [{ personId: A('cole_brannigan'), role: 'lead' }], budgetRatio: 2 }));
    const dramaFull = avg(plan({}));
    const dramaHalf = avg(plan({ budgetRatio: 0.5 }));
    expect(actionFull - actionHalf).toBeGreaterThan(2 * (dramaFull - dramaHalf));
    expect(actionDouble - actionFull).toBeGreaterThan(2);
    expect(actionDouble - actionFull).toBeLessThan(actionFull - actionHalf);
  });

  it('risky people (high ego, low professionalism) cause more troubled productions', () => {
    const count = (p: FilmPlan) => {
      const rng = new Rng('trouble');
      let n = 0;
      for (let i = 0; i < 20000; i++) if (computeQuality(ctx, p, rng).event === 'troubled') n++;
      return n / 20000;
    };
    const calm = count(plan({ genre: 'drama', director: 'rosa_kincaid', cast: [{ personId: A('rosalind_adeyemi'), role: 'lead' }] }));
    const risky = count(plan({ genre: 'comedy', director: 'rosa_kincaid', cast: [{ personId: A('mickey_szabo'), role: 'lead' }, { personId: A('buck_stoddard'), role: 'lead' }] }));
    expect(risky).toBeGreaterThan(calm * 1.5);
  });

  it('reads its weights from the config (e.g. no drag → a weak director cannot hurt the script)', () => {
    const cfg = structuredClone(defaultBalance);
    cfg.quality.director.dragShare = 0;
    cfg.quality.noiseSd = 0;
    cfg.quality.director.inconsistencySd = 0;
    cfg.quality.cast.inconsistencySd = 0;
    cfg.quality.events.magicChance = 0;
    cfg.quality.events.troubledBaseChance = 0;
    cfg.quality.events.troubledRiskChance = 0;
    const b = computeQuality(ctxWith(cfg), plan({ script: 88, director: 'teddy_brennan', cast: [] }), new Rng(1));
    expect(b.story).toBe(88);
    expect(b.quality).toBe(88);
  });
});
