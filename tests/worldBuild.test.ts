import { describe, expect, it } from 'vitest';
import {
  absWeek, advanceWeek, buildWorld, createWorldBuilder, defaultBalance, gameContext, loadPacks, personStatsAt, isWorking, retireAge,
  indexStatChanges, readSaveFile, restoreSave, saveToText, startGame, toSaveFile, weekendChart, type SimContext,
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
    // Newcomers arrived every January, topping up the pack's own debuts, and debut that year.
    expect(built.world.people.actors.length).toBeGreaterThanOrEqual(30);
    for (const a of built.world.people.actors) expect(a.debutYear).toBe(Number(a.id.match(/y(\d{4})_/)![1]));
  });

  it('is the same past for the same seed, and a different one for another', () => {
    const again = buildWorld(base, 1995, 'wb');
    expect(again.world.films.map((f) => f.title)).toEqual(built.world.films.map((f) => f.title));
    const other = buildWorld(base, 1995, 'other');
    expect(other.world.films.map((f) => f.title)).not.toEqual(built.world.films.map((f) => f.title));
  }, 120_000);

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

  it('the first chart only shows films the history book knows', () => {
    for (const [year, past] of [[1985, undefined], [1995, built]] as const) {
      const g = startGame(base, 'base:studio.ninth_circle', year, 'chart', past);
      const known = new Set([...g.world.films.map((f) => f.id), ...Object.keys(res.db.films)]);
      const chart = weekendChart(gameContext(base, g.world), g);
      expect(chart.length).toBeGreaterThan(5);
      expect(chart.filter((r) => !known.has(r.filmId))).toEqual([]);
    }
  });

  it('newcomers start with little fame, and earn it', () => {
    const ctx = { ...gameContext(base, built.world), statChanges: indexStatChanges(built.statChanges) };
    const atDebut = built.world.people.actors.map((a) => personStatsAt(ctx.cfg, a, { year: a.debutYear, week: 26 }, ctx.statChanges).stats.draw!);
    expect(Math.max(...atDebut)).toBeLessThan(35);
    // Rival hits and flops moved some careers.
    expect(built.statChanges.some((c) => c.stat === 'draw' && c.sourceId?.startsWith('bg:'))).toBe(true);
  });

  it('a 2015 start has a normal mix of stars, names and unknowns, and a stable pool', () => {
    const late = buildWorld(base, 2015, 'mix');
    const ctx = { ...gameContext(base, late.world), statChanges: indexStatChanges(late.statChanges) };
    const mix = (year: number) => {
      const t = { star: 0, name: 0, other: 0 };
      for (const a of Object.values(ctx.db.actors)) {
        if (!isWorking(ctx.cfg, a, year)) continue;
        const d = personStatsAt(ctx.cfg, a, { year, week: 10 }, ctx.statChanges).stats.draw ?? 0;
        t[d >= 75 ? 'star' : d >= 55 ? 'name' : 'other']++;
      }
      return { ...t, n: t.star + t.name + t.other };
    };
    const t = mix(2015);
    expect(t.star).toBeGreaterThanOrEqual(15);
    expect(t.star / t.n).toBeLessThan(0.11);
    expect(t.name / t.n).toBeGreaterThan(0.1);
    expect(t.other / t.n).toBeGreaterThan(0.6);
    // People retire, so the pool levels off instead of growing for ever.
    expect(t.n / mix(2005).n).toBeLessThan(1.2);
  }, 120_000);
});

describe('retirement', () => {
  const actors = Object.values(res.db.actors);
  it('every actor gets a fixed retirement age within the configured range', () => {
    const r = defaultBalance.retirement;
    for (const a of actors) {
      const age = retireAge(defaultBalance, a);
      expect(age).toBe(retireAge(defaultBalance, a));
      expect(age).toBeLessThanOrEqual(r.actorMaxAge);
      if (!a.ext?.profile && !a.career.retireAge) expect(age).toBeGreaterThanOrEqual(r.lowDraw != null ? 30 : r.actorMinAge);
    }
    const ages = actors.filter((a) => !a.ext?.profile).map((a) => retireAge(defaultBalance, a));
    const mean = ages.reduce((x, y) => x + y, 0) / ages.length;
    expect(mean).toBeGreaterThan(55);
    expect(mean).toBeLessThan(68);
  });
  it('a retireAge in the data wins, and retired people are not working', () => {
    const a = actors.find((x) => !x.ext?.profile)!;
    const fixed = { ...a, career: { ...a.career, retireAge: 40 } };
    expect(retireAge(defaultBalance, fixed)).toBe(40);
    expect(isWorking(defaultBalance, fixed, a.birthYear + 39)).toBe(a.debutYear <= a.birthYear + 39);
    expect(isWorking(defaultBalance, fixed, a.birthYear + 40)).toBe(false);
  });
});
