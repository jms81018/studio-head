import { describe, expect, it } from 'vitest';
import { contextFor, defaultBalance, difficultyConfig, playContext, presetDifficulty, readSaveFile, scarceRules, startGame, toSaveFile, UniverseRules, withScarceStars } from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const base = contextFor(res, defaultBalance);
/** The base pack's people under a universe's rules. */
const under = (rules: object) => contextFor({ ...res, universe: { ...res.universe!, rules: UniverseRules.parse(rules) } } as never, defaultBalance);
const mod = { startYear: 2008, boxOffice: 'opening_led' };
const on = (c: typeof base) => [c.cfg.cofinance.enabled, c.cfg.festivals.enabled, c.cfg.characters.pull.enabled, c.cfg.rights.deals.enabled, c.cfg.production.depth.scripts.enabled, c.cfg.production.depth.prep.enabled, c.cfg.production.depth.edit.enabled];

describe('systems of the base game', () => {
  it('are on there, and off in other universes unless they ask', () => {
    expect(on(base)).toEqual(Array(7).fill(true));
    expect(on(under(mod))).toEqual(Array(7).fill(false));
    expect(on(under({ ...mod, systems: ['cofinance', 'production_depth'] }))).toEqual([true, false, false, false, true, true, true]);
    // What rivals do is for everyone.
    expect(under(mod).cfg.rivalCasting.directorGenre && under(mod).cfg.boxOffice.rivalStudios!.producersAsBefore).toBe(true);
    expect(on(base)).toEqual(Array(7).fill(true));
  });
  it('are named after switches that exist', () => {
    for (const path of Object.values(defaultBalance.universes.systems).flat()) expect(typeof path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], defaultBalance), path).toBe('boolean');
  });
});

describe('scarce stars', () => {
  const start = (c: typeof base, stars?: 'usual' | 'scarce', preset: 'normal' | 'hard' = 'hard') => {
    const { stars: _, ...d } = presetDifficulty(defaultBalance, preset);
    return startGame(c, 'base:studio.ninth_circle', 2008, 'scarce', undefined, { difficulty: { ...d, ...(stars ? { stars } : {}) } });
  };
  it('are only for packs that need them, on Hard', () => {
    expect(scarceRules(base)).toBeUndefined();
    expect(scarceRules(under({ ...mod, startYear: 2005 }))).toBeUndefined();
    expect(scarceRules(under(mod))).toMatchObject({ above: 50, keep: 0.5, fees: 0.6 });
    expect(scarceRules(under({ startYear: 1990, scarceStars: { above: 60, keep: 0.4, fees: 1 } }))).toEqual({ above: 60, keep: 0.4, fees: 1 });
    expect(['easy', 'normal', 'hard'].map((p) => presetDifficulty(defaultBalance, p as 'easy').stars)).toEqual([undefined, undefined, 'scarce']);
    expect(withScarceStars(base)).toBe(base);
  });
  it('halve what is above 50, keep the order, and cut once however often they are applied', () => {
    const c = under(mod), g = start(c, 'scarce'), once = playContext(c, g.play), twice = playContext(once, g.play);
    for (const [id, a] of Object.entries(c.db.actors)) {
      const b = once.db.actors[id]!, d = a.stats.draw;
      expect(b.stats).toEqual({ ...a.stats, draw: d > 50 ? Math.round(50 + (d - 50) / 2) : d });
      expect(b.salary.base).toBe(Math.round((a.salary.base * 0.6) / 1000) * 1000);
    }
    const d0 = Object.values(c.db.directors).find((d) => d.stats.craft > 60)!;
    expect(once.db.directors[d0.id]!.stats.craft).toBe(Math.round(50 + (d0.stats.craft - 50) / 2));
    expect(twice.db.actors).toEqual(once.db.actors);
  });
  it('leave saves from before it, and Normal, as they were', () => {
    const c = under(mod), old = start(c);
    expect(playContext(c, old.play).db.actors).toEqual(c.db.actors);
    expect(playContext(c, start(c, undefined, 'normal').play).db.actors).toEqual(c.db.actors);
    const g = start(c, 'scarce'), back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(g.play, res.packs, 't', 'l', g.world))), res.packs).save.play;
    expect(back.settings?.difficulty?.stars).toBe('scarce');
  });
});

it('difficulty settings count once, however often they are applied', () => {
  const hard = presetDifficulty(defaultBalance, 'hard'), once = difficultyConfig(defaultBalance, hard);
  expect(difficultyConfig(once, hard)).toBe(once);
  expect(difficultyConfig({ ...once }, hard).boxOffice.releasesPerWeek).toBe(once.boxOffice.releasesPerWeek);
});
