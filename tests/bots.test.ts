import { describe, expect, it } from 'vitest';
import {
  Actor, defaultBalance, Director, generateTalent, indexStatChanges, personStatsAt, priceIndex, Rng, runStudio, scriptPrice,
  generatePitch, withTalent, type BalanceConfig, type SimContext, type StudioRun,
} from '../engine';
import { loadBase } from './helpers';

const TALENT = { actors: 250, directors: 30, newActorsPerYear: 12, newDirectorsPerYear: 2 };

async function ctx(cfg: BalanceConfig = defaultBalance): Promise<SimContext> {
  const res = await loadBase();
  return { cfg, db: res.db, currencyYears: res.currencyYears };
}

const run = (c: SimContext, skill: 'random' | 'competent' | 'expert', seed: string, startYear = 1985, years = 10) =>
  runStudio(c, new Rng(seed), { studioId: 'base:studio.ninth_circle', skill, startYear, years, generatedTalent: TALENT });

const margin = (runs: StudioRun[]) => {
  const films = runs.flatMap((r) => r.films);
  return films.reduce((s, f) => s + f.profit, 0) / films.reduce((s, f) => s + f.cost, 0);
};

describe('generated talent', () => {
  it('produces valid people with their own id prefix', async () => {
    const c = await ctx();
    const t = generateTalent(c, new Rng('t'), { year: 1990, minAge: 20, maxAge: 60, batch: 'x', actors: 40, directors: 8 });
    expect(t.actors).toHaveLength(40);
    expect(t.directors).toHaveLength(8);
    for (const a of t.actors) {
      expect(Actor.safeParse(a).success).toBe(true);
      expect(a.id.startsWith('gen:actor.')).toBe(true);
      expect(a.debutYear).toBeLessThanOrEqual(1990);
    }
    for (const d of t.directors) expect(Director.safeParse(d).success).toBe(true);
    // Stars are rare.
    const stars = t.actors.filter((a) => a.stats.draw >= 80).length;
    expect(stars).toBeLessThan(t.actors.length * 0.25);
  });

  it('adds people without changing the original database', async () => {
    const c = await ctx();
    const before = Object.keys(c.db.actors).length;
    const t = generateTalent(c, new Rng('t'), { year: 1990, minAge: 20, maxAge: 60, batch: 'x', actors: 5, directors: 1 });
    const c2 = withTalent(c, t);
    expect(Object.keys(c.db.actors)).toHaveLength(before);
    expect(Object.keys(c2.db.actors)).toHaveLength(before + 5);
  });
});

describe('bot studios', () => {
  it('is reproducible from a seed', async () => {
    const c = await ctx();
    const a = run(c, 'competent', 'same', 1985, 4);
    const b = run(c, 'competent', 'same', 1985, 4);
    expect(a.films.map((f) => f.title)).toEqual(b.films.map((f) => f.title));
    expect(a.endCashReal).toBe(b.endCashReal);
  });

  it('never spends money it does not have (no running costs)', async () => {
    const c = await ctx();
    for (const skill of ['random', 'competent', 'expert'] as const) {
      const r = run(c, skill, `cash-${skill}`, 1985, 8);
      for (const y of r.years) expect(y.cash).toBeGreaterThanOrEqual(0);
    }
  });

  it('skill matters: random loses money, sensible bots make better films', async () => {
    const c = await ctx();
    const runs = (skill: 'random' | 'competent' | 'expert') => [0, 1, 2].map((i) => run(c, skill, `skill-${skill}-${i}`, 1985, 8));
    const random = runs('random');
    const competent = runs('competent');
    const expert = runs('expert');
    const q = (rs: StudioRun[]) => { const f = rs.flatMap((r) => r.films); return f.reduce((s, x) => s + x.quality, 0) / f.length; };
    expect(q(competent)).toBeGreaterThan(q(random) + 15);
    expect(q(expert)).toBeGreaterThan(q(competent));
    expect(margin(random)).toBeLessThan(0);
    expect(margin(competent)).toBeGreaterThan(margin(random));
    expect(random.filter((r) => r.broke).length).toBeGreaterThanOrEqual(2);
  });

  it('a late start is tighter but still workable', async () => {
    const c = await ctx();
    const early = [0, 1, 2].map((i) => run(c, 'competent', `era-${i}`, 1985, 8));
    const late = [0, 1, 2].map((i) => run(c, 'competent', `era-${i}`, 2015, 8));
    expect(margin(late)).toBeLessThan(margin(early));
    expect(late.filter((r) => r.broke).length).toBe(0);
    // Home video and TV matter less after the DVD boom.
    const share = (rs: StudioRun[]) => { const f = rs.flatMap((r) => r.films); return f.reduce((s, x) => s + x.ancillary, 0) / f.reduce((s, x) => s + x.revenue, 0); };
    expect(share(late)).toBeLessThan(share(early));
  });

  it('running costs come out of every year', async () => {
    const cfg = structuredClone(defaultBalance);
    cfg.studioSim.overheadPerYear.mini_major = 5_000_000;
    const c = await ctx(cfg);
    const with_ = run(c, 'competent', 'oh', 1985, 3);
    const without = run(await ctx(), 'competent', 'oh', 1985, 3);
    expect(with_.years[0]!.profit).toBeLessThan(without.years[0]!.profit);
  });
});

describe('experimental economy levers are off by default', () => {
  it('scripts are free unless priceShare is set', async () => {
    const c = await ctx();
    const p = generatePitch(c, new Rng('p'));
    expect(scriptPrice(c, p.script, p.coverage, 1985)).toBe(0);
    const cfg = structuredClone(defaultBalance);
    cfg.pitch.priceShare = Object.fromEntries(Object.keys(cfg.pitch.priceShare).map((k) => [k, 0.1]));
    expect(scriptPrice(await ctx(cfg), p.script, p.coverage, 1985)).toBeGreaterThan(0);
  });

  it('talent market and fee skill weight are off', () => {
    expect(defaultBalance.talentMarket.enabled).toBe(false);
    expect(defaultBalance.salary.skillWeight).toBe(0);
    expect(Object.values(defaultBalance.studioSim.overheadPerYear).every((v) => v === 0)).toBe(true);
  });
});

describe('speed caches stay correct', () => {
  it('price index follows a modified config', () => {
    const cfg = structuredClone(defaultBalance);
    cfg.economy.ticketPrice.keyframes = { ...cfg.economy.ticketPrice.keyframes, '2000': 10 };
    expect(priceIndex(cfg, 'ticketPrice', 2000)).toBeCloseTo(10, 9);
    expect(priceIndex(defaultBalance, 'ticketPrice', 2000)).not.toBe(10);
  });

  it('person stats follow new stat changes', async () => {
    const c = await ctx();
    const dana = c.db.actors['base:actor.dana_whitlock']!;
    const date = { year: 1990, week: 10 };
    const before = personStatsAt(defaultBalance, dana, date).stats.draw!;
    const changes = indexStatChanges([{ personId: dana.id, date: { year: 1989, week: 1 }, stat: 'draw', delta: -10, kind: 'other', reason: 'test' }]);
    expect(personStatsAt(defaultBalance, dana, date, changes).stats.draw!).toBe(before - 10);
    expect(personStatsAt(defaultBalance, dana, date).stats.draw!).toBe(before);
    expect(Object.isFrozen(personStatsAt(defaultBalance, dana, date).stats)).toBe(true);
  });
});
