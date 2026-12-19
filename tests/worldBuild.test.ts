import { describe, expect, it } from 'vitest';
import {
  absWeek, advanceWeek, buildWorld, createWorldBuilder, defaultBalance, gameContext, loadPacks, personStatsAt, ageAt,
  readSaveFile, restoreSave, saveToText, startGame, toSaveFile, type SimContext,
} from '../engine';
import { fsPackSource } from '../platform/node/fsPackSource';

const res = await loadPacks(fsPackSource(new URL('../packs', import.meta.url).pathname));
const base: SimContext = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears };

describe('later start years', () => {
  const built = buildWorld(base, 1995, 'wb');

  it('plays every year from 1985 to the year before the start, for all twelve studios', () => {
    const years = new Set(built.world.films.map((f) => f.year));
    for (let y = 1985; y <= 1994; y++) expect(years.has(y)).toBe(true);
    expect(years.has(1995)).toBe(false);
    const studios = new Set(built.world.films.map((f) => f.studioId));
    expect(studios.size).toBe(Object.keys(res.db.studios).length);
    expect([...studios].some((s) => s.startsWith('world:'))).toBe(false);
    // Newcomers arrived every January.
    expect(built.world.people.actors.length).toBeGreaterThanOrEqual(10 * 9);
  });

  it('is the same past for the same seed, and a different one for another', () => {
    const again = buildWorld(base, 1995, 'wb');
    expect(again.world.films.map((f) => f.title)).toEqual(built.world.films.map((f) => f.title));
    const other = buildWorld(base, 1995, 'other');
    expect(other.world.films.map((f) => f.title)).not.toEqual(built.world.films.map((f) => f.title));
  });

  it('1985 has nothing to build', () => {
    const b = createWorldBuilder(base, 1985, 'x');
    expect(b.step(1)).toBe(true);
    expect(b.result().world.films).toEqual([]);
  });

  it('reports progress while it works', () => {
    const b = createWorldBuilder(base, 1987, 'p');
    expect(b.progress()).toBe(0);
    b.step(30);
    expect(b.progress()).toBeGreaterThan(0.2);
    expect(b.progress()).toBeLessThan(1);
    while (!b.step(30));
    expect(b.progress()).toBe(1);
  });

  it('starts the player in March of the chosen year with the built past, and keeps playing', () => {
    let g = startGame(base, 'base:studio.ninth_circle', 1995, 'wb', built);
    expect(g.play.date).toEqual({ year: 1995, week: 10 });
    expect(g.play.startYear).toBe(1995);
    const before = g.world.films.length;
    for (let i = 0; i < 8; i++) g = advanceWeek(gameContext(base, g.world), g).game;
    expect(g.world.films.length).toBeGreaterThan(before);
    // The player's own studio has a history from the years before.
    expect(g.world.films.some((f) => f.studioId === 'base:studio.ninth_circle' && f.year < 1995)).toBe(true);
  });

  it('survives a save and load', () => {
    const g = startGame(base, 'base:studio.ninth_circle', 1995, 'wb', built);
    const file = readSaveFile(JSON.parse(saveToText(toSaveFile(g.play, res.packs, '2026-01-01T00:00:00.000Z', 'wb', g.world))), res.packs).save;
    const r = restoreSave(base, file);
    expect(r.history.films.filter((f) => f.year >= 1985 && f.year < 1995).length).toBe(built.world.films.length);
    expect(absWeek(r.play.date)).toBe(absWeek(g.play.date));
  });

  it('a 2015 start has a normal mix of stars, names and unknowns', () => {
    const late = buildWorld(base, 2015, 'mix');
    const ctx = gameContext(base, late.world);
    const t = { star: 0, name: 0, other: 0 };
    for (const a of Object.values(ctx.db.actors)) {
      if (a.debutYear > 2015 || ageAt(a, 2015) < 18 || ageAt(a, 2015) > 75) continue;
      const d = personStatsAt(ctx.cfg, a, { year: 2015, week: 10 }, ctx.statChanges).stats.draw ?? 0;
      t[d >= 75 ? 'star' : d >= 55 ? 'name' : 'other']++;
    }
    const n = t.star + t.name + t.other;
    expect(t.star).toBeGreaterThanOrEqual(15); // 1985 has 15
    expect(t.star / n).toBeLessThan(0.1);
    expect(t.name / n).toBeGreaterThan(0.08);
    expect(t.other / n).toBeGreaterThan(0.6);
  }, 30_000);
});
