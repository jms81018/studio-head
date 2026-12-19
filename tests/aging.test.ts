import { describe, expect, it } from 'vitest';
import { curveFactor, defaultBalance as cfg, indexStatChanges, personStatsAt, type Actor, type StatChange } from '../engine';
import { loadBase } from './helpers';

const actor = (over: Partial<Actor> = {}): Actor => ({
  id: 'test:actor.x', name: { first: 'X', last: 'Y' }, gender: 'male', birthYear: 1950, debutYear: 1970, nationality: 'US', bio: '',
  career: { curve: 'steady' }, salary: { base: 1 }, genres: {}, tags: [],
  stats: { range: 80, charisma: 80, draw: 80, action: 80, comedy: 80, drama: 80 },
  hidden: { consistency: 50, ego: 50, leakRisk: 50, professionalism: 50 },
  ...over,
});
const at = (a: Actor, year: number, changes: StatChange[] = []) => personStatsAt(cfg, a, { year, week: 1 }, changes);

describe('career curves', () => {
  it('reaches full peak on the plateau and never exceeds it', () => {
    for (const curve of ['early_bloomer', 'steady', 'late_bloomer'] as const) {
      const peak = cfg.aging.curves[curve].peakAge;
      expect(curveFactor(cfg, curve, 'craft', peak, 20)).toBe(1);
      for (let age = 15; age < 95; age++) expect(curveFactor(cfg, curve, 'persona', age, 20)).toBeLessThanOrEqual(1);
    }
  });

  it('early bloomers peak young, late bloomers are stronger in their 40s', () => {
    const early = actor({ career: { curve: 'early_bloomer' } });
    const late = actor({ career: { curve: 'late_bloomer' } });
    expect(at(early, 1975).stats.drama!).toBeGreaterThan(at(late, 1975).stats.drama!); // age 25
    expect(at(late, 1995).stats.draw!).toBeGreaterThan(at(early, 1995).stats.draw!); // age 45: fame fades early for early bloomers
  });

  it("an early bloomer's craft keeps going until the craft decline age", () => {
    const early = actor({ career: { curve: 'early_bloomer' } });
    const start = cfg.aging.declineStartAge.craft!;
    expect(at(early, 1950 + start).stats.drama!).toBe(at(early, 1980).stats.drama!); // age 30 vs the decline age
    expect(at(early, 1950 + start + 10).stats.drama!).toBeLessThan(at(early, 1980).stats.drama!);
  });

  it('physical stats fade faster than craft', () => {
    const a = actor();
    const old = at(a, 2015).stats; // age 65
    expect(old.action!).toBeLessThan(old.drama!);
    expect(80 - old.action!).toBeGreaterThan(20);
  });

  it('physical stats peak by the cap even for late bloomers', () => {
    const late = actor({ career: { curve: 'late_bloomer' } });
    expect(at(late, 1982).stats.action!).toBeGreaterThan(at(late, 1998).stats.action!); // 32 vs 48
  });

  it('honors a per-person peakAge override', () => {
    const a = actor({ career: { curve: 'steady', peakAge: 55 } });
    const b = actor();
    expect(at(a, 2010).stats.drama!).toBeGreaterThan(at(b, 2010).stats.drama!);
  });

  it('never drops below the floor or outside 1-100', () => {
    const a = actor();
    const ancient = at(a, 2045).stats;
    for (const v of Object.values(ancient)) {
      expect(v).toBeGreaterThanOrEqual(Math.round(80 * cfg.aging.floor));
      expect(v).toBeLessThanOrEqual(100);
    }
  });
});

describe('permanent stat changes', () => {
  const a = actor({ career: { curve: 'steady' } });
  const injury: StatChange = { personId: a.id, date: { year: 1985, week: 20 }, stat: 'action', delta: -25, kind: 'injury', reason: 'stunt accident' };
  const scandal: StatChange = { personId: a.id, date: { year: 1986, week: 5 }, stat: 'leakRisk', delta: 15, kind: 'scandal', reason: 'tabloid feud' };
  const comeback: StatChange = { personId: a.id, date: { year: 1990, week: 1 }, stat: 'draw', delta: 20, kind: 'comeback', reason: 'surprise hit' };

  it('apply from their date onward and stay forever', () => {
    const before = personStatsAt(cfg, a, { year: 1985, week: 19 }, [injury]);
    const after = personStatsAt(cfg, a, { year: 1985, week: 20 }, [injury]);
    const later = personStatsAt(cfg, a, { year: 1995, week: 1 }, [injury]);
    const laterNoInjury = personStatsAt(cfg, a, { year: 1995, week: 1 }, []);
    expect(before.stats.action! - after.stats.action!).toBe(25);
    expect(laterNoInjury.stats.action! - later.stats.action!).toBe(25);
  });

  it('can change hidden stats, and stack', () => {
    const s = personStatsAt(cfg, a, { year: 1991, week: 1 }, [injury, scandal, comeback]);
    expect(s.hidden.leakRisk).toBe(65);
    expect(s.stats.draw).toBe(Math.min(100, at(a, 1991).stats.draw! + 20));
  });

  it('ignore other people’s changes and work through an index', () => {
    const other: StatChange = { ...injury, personId: 'test:actor.other' };
    const idx = indexStatChanges([other, comeback, injury]);
    const viaIdx = personStatsAt(cfg, a, { year: 1995, week: 1 }, idx);
    const viaList = personStatsAt(cfg, a, { year: 1995, week: 1 }, [other, comeback, injury]);
    expect(viaIdx).toEqual(viaList);
  });

  it('clamps to 1-100', () => {
    const huge: StatChange = { ...comeback, delta: 500 };
    expect(personStatsAt(cfg, a, { year: 1995, week: 1 }, [huge]).stats.draw).toBe(100);
  });
});

describe('base pack people in 1985', () => {
  it('everyone has sane stats and is working age when they debut', async () => {
    const { db } = await loadBase();
    for (const person of [...Object.values(db.actors), ...Object.values(db.directors)]) {
      // Some people debut after 1985 (the next generation); everyone is at least 16 when they do.
      expect(person.debutYear - person.birthYear).toBeGreaterThanOrEqual(16);
      if (person.debutYear <= 1985) expect(1985 - person.birthYear).toBeLessThanOrEqual(80);
      const s = personStatsAt(cfg, person, { year: 1985, week: 1 });
      for (const v of Object.values(s.stats)) expect(v).toBeGreaterThanOrEqual(1);
    }
  });
});
