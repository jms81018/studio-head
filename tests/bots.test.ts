import { describe, expect, it } from 'vitest';
import {
  Actor, actorFee, computeBoxOffice, defaultBalance, Director, directorFee, experience, generateTalent, indexStatChanges, personStatsAt, priceIndex, Rng, runStudio, scriptPrice,
  generatePitch, withTalent, absWeek, bestGreenlightDelay, fromAbsWeek, releaseWindow, windowValue, type BalanceConfig, type Genre, type SimContext, type StudioRun,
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

describe('greenlight timing', () => {
  it('a skilled bot holds a script so its release window reaches a better season, and never worse', async () => {
    const c = await ctx();
    const script = { genre: 'base:genre.action', scope: 1.4 } as Parameters<typeof releaseWindow>[1];
    let held = 0;
    for (let week = 1; week <= 52; week++) {
      const now = absWeek({ year: 1990, week });
      const d = bestGreenlightDelay(c, script, now, 8, 4);
      expect(d).toBeGreaterThanOrEqual(0);
      expect(d).toBeLessThanOrEqual(8);
      const value = (n: number) => windowValue(c, releaseWindow(c, script, fromAbsWeek(n)), 4);
      expect(value(now + d)).toBeGreaterThanOrEqual(value(now) - 1e-9);
      if (d > 0) held++;
    }
    // Some greenlight weeks are worth holding, most are not.
    expect(held).toBeGreaterThan(0);
    expect(held).toBeLessThan(52);
    // A bot that tries more weeks values a window more (best of 12 ≥ best of 4 ≥ the average week).
    const w = releaseWindow(c, script, { year: 1990, week: 10 });
    expect(windowValue(c, w, 12)).toBeGreaterThanOrEqual(windowValue(c, w, 4));
    expect(windowValue(c, w, 4)).toBeGreaterThanOrEqual(windowValue(c, w, 1) - 1e-9);
  });
});

describe('star pool by start year', () => {
  // A 2015 start must have a normal mix of stars, names and unknowns, not a retired hand-made cast.
  const mix = async (year: number) => {
    const c = await ctx();
    const g = generateTalent(c, new Rng(`pool${year}`), { year, minAge: 18, maxAge: 70, batch: `p${year}`, actors: 280, directors: 0 });
    const actors = [...Object.values(c.db.actors), ...g.actors].filter((a) => a.debutYear <= year && year - a.birthYear <= 80);
    const draw = (a: Actor) => personStatsAt(defaultBalance, a, { year, week: 1 }).stats.draw!;
    return { stars: actors.filter((a) => draw(a) >= 75).length, names: actors.filter((a) => draw(a) >= 55 && draw(a) < 75).length, total: actors.length };
  };
  it('2015 has about as many stars and name actors as 1985', async () => {
    const early = await mix(1985);
    const late = await mix(2015);
    expect(late.total).toBeGreaterThan(250);
    expect(late.stars).toBeGreaterThanOrEqual(Math.max(5, early.stars * 0.5));
    expect(late.stars).toBeLessThanOrEqual(early.stars * 2.5);
    expect(late.names).toBeGreaterThanOrEqual(early.names * 0.6);
  });
});

describe('quality costs money', () => {
  it('better-reviewed scripts cost more, and all-zero shares make scripts free', async () => {
    const c = await ctx();
    const p = generatePitch(c, new Rng('p'));
    const at = (grade: string) => scriptPrice(c, p.script, grade, 1985);
    expect(at('A')).toBeGreaterThan(at('B'));
    expect(at('B')).toBeGreaterThan(at('C'));
    expect(at('F')).toBeGreaterThan(0);
    const cfg = structuredClone(defaultBalance);
    cfg.pitch.priceShare = Object.fromEntries(Object.keys(cfg.pitch.priceShare).map((k) => [k, 0]));
    expect(scriptPrice(await ctx(cfg), p.script, p.coverage, 1985)).toBe(0);
  });

  it('bigger studios cost more to run; the talent market experiment stays off', () => {
    const o = defaultBalance.studioSim.overheadPerYear;
    expect(o.major).toBeGreaterThan(o.mini_major);
    expect(o.mini_major).toBeGreaterThan(o.indie);
    expect(defaultBalance.talentMarket.enabled).toBe(false);
  });
});

describe('cheap skill', () => {
  it('a skilled newcomer costs less than an established actor with the same stats', async () => {
    const c = await ctx();
    const best = (a: Actor) => Math.max(a.stats.action ?? 0, a.stats.comedy ?? 0, a.stats.drama ?? 0);
    const vet = Object.values(c.db.actors).find((a) => a.debutYear <= 1975 && best(a) > (a.stats.draw ?? 0) + 10)!;
    expect(vet).toBeDefined();
    const date = { year: 1985, week: 10 };
    const rookie = { ...vet, id: 'test:actor.rookie', debutYear: 1984 };
    const db = { ...c.db, actors: { ...c.db.actors, [rookie.id]: rookie } };
    const c2 = { ...c, db };
    expect(actorFee(c2, rookie, 'lead', date)).toBeLessThan(actorFee(c2, vet, 'lead', date));
    expect(experience(defaultBalance.salary.experienceYears, 1984, 1985)).toBeLessThan(0.2);
  });

  it('an unproven director is priced below a proven one of equal ability', async () => {
    const c = await ctx();
    const date = { year: 1985, week: 10 };
    const proven = (d: Director) => {
      const st = personStatsAt(defaultBalance, d, date).stats;
      return (st.vision! + st.craft! + st.actorDirection! + st.commercial!) / 4;
    };
    const vet = Object.values(c.db.directors).find((d) => d.debutYear <= 1975 && proven(d) > defaultBalance.salary.unprovenReputation + 15)!;
    expect(vet).toBeDefined();
    const rookie = { ...vet, id: 'test:director.rookie', debutYear: 1985 };
    expect(directorFee(c, rookie, date)).toBeLessThan(directorFee(c, vet, date));
  });
});

describe('genre risk', () => {
  const inputs = (genre: Genre, audienceScore: number) => ({
    year: 1985, week: 20, genre, criticScore: audienceScore, audienceScore, leadDraw: 55, franchiseFanbase: 0, fanReactionPct: 0,
    hypePct: 0, inspired: false, marketingSpend: 5_000_000, budgetRatio: 1, distribution: { domestic: 70, international: 70 },
    crowdingBefore: 0, crowdingAfter: 0,
  });
  const median = (c: SimContext, genre: Genre, aud: number) => {
    const xs = Array.from({ length: 301 }, (_, i) => computeBoxOffice(c, inputs(genre, aud), new Rng(`g${i}`)).domestic).sort((a, b) => a - b);
    return xs[150]!;
  };

  it('spectacle has a fatter top end than drama when the film is loved', async () => {
    const c = await ctx();
    const action = c.db.genres['base:genre.action']!;
    const drama = c.db.genres['base:genre.drama']!;
    // How much a great film beats a middling one: much more for spectacle.
    const lift = (g: Genre) => median(c, g, 90) / median(c, g, 60);
    expect(lift(action)).toBeGreaterThan(lift(drama) * 1.3);
    expect(action.volatility).toBeGreaterThan(drama.volatility);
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
