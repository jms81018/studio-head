import { describe, expect, it } from 'vitest';
import {
  absWeek, advanceWeek, characterLock, characterPool, contextFor, defaultBalance, dressCast, freeVersion, freeYearOf, gameContext, goingPublic, greenlight, playContext, propertyFreeYear, readSaveFile,
  rightsMap, rightsNews, rightsNote, simplePlan, startGame, studioCalendar, toSaveFile, type FilmChoices, type Game,
} from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const base = contextFor(res, defaultBalance);
const start = (studio: string, year = 1985, o: { characterRights?: 'on' | 'off'; publicDomain?: 'follow' | 'freeze' } = {}) => startGame(base, `base:studio.${studio}`, year, 'rights', undefined, o);
const ctxOf = (g: Game) => playContext(gameContext(base, g.world), g.play);
const run = (g: Game, weeks: number) => { for (let i = 0; i < weeks; i++) g = advanceWeek(gameContext(base, g.world), g).game; return g; };
/** The same game, on another date. */
const at = (g: Game, year: number, week: number): Game => ({ ...g, play: { ...g.play, date: { year, week } } });
const comet = res.db.properties['base:property.comet_girl']!;
const pip = res.db.properties['base:property.pip_the_bear']!;
const memos = (g: Game) => g.play.inbox.filter((i) => i.kind === 'rights');

describe('the public domain', () => {
  it('follows the US terms, with the gap the 1998 extension made', () => {
    const free = (y: number) => freeYearOf(base, y);
    expect([1909, 1922, 1923, 1926, 1928, 1938, 1939].map(free)).toEqual([1985, 1998, 2019, 2022, 2024, 2034, 2035]);
    for (let y = 1999; y <= 2018; y++) expect(Array.from({ length: 80 }, (_, i) => 1890 + i).map(free)).not.toContain(y);
  });
  it('takes a pack’s own date over the rule', () => {
    expect(propertyFreeYear(base, { ...pip, publicFrom: 1990 })).toBe(1990);
  });
  it('frees the first version only', () => {
    const g = at(start('sable_finch'), 2024, 1), ctx = ctxOf(g), id = 'base:character.pip_bear';
    expect(characterLock(ctx, g.play, id)).toBeUndefined();
    expect(rightsNote(ctx, g.play, id)).toBe('Public domain');
    const v = freeVersion(ctx, g.play, id)!;
    expect(v.can.map((t) => t.year)).toEqual([1928]);
    expect(v.not.map((t) => [t.year, t.freeFrom])).toEqual([[1936, 2032], [1941, 2037]]);
    expect(characterLock(ctxOf(at(g, 2023, 52)), at(g, 2023, 52).play, id)).toMatch(/owns them/);
  });
  it('can be frozen at the start date', () => {
    const g = at(start('sable_finch', 1985, { publicDomain: 'freeze' }), 2024, 1);
    expect(characterLock(ctxOf(g), g.play, 'base:character.pip_bear')).toMatch(/owns them/);
    expect(characterLock(ctxOf(g), g.play, 'base:character.toll_keeper')).toBeUndefined();
    expect(goingPublic(ctxOf(g), g.play)).toEqual([]);
    expect(rightsNews(ctxOf(g), g.play).filter((n) => n.kind === 'public')).toEqual([]);
  });
  it('lists what is coming, with what stays owned', () => {
    const g = at(start('sable_finch'), 2020, 1);
    const list = goingPublic(ctxOf(g), g.play);
    expect(list.map((x) => x.year)).toEqual([...list.map((x) => x.year)].sort((a, b) => a - b));
    expect(list.find((x) => x.property.id === pip.id)).toMatchObject({ year: 2024, stillOwned: [{ freeFrom: 2032 }, { freeFrom: 2037 }] });
  });
});

describe('deadlines', () => {
  const g0 = start('silver_harbor');
  const grant = (g: Game) => rightsMap(ctxOf(g), g.play, g.world.films).find((r) => r.property.id === comet.id)!;
  it('warn at two years, one year, six and three months, then every week of the last month', () => {
    const weeks: number[] = [];
    for (let w = absWeek({ year: 1985, week: 1 }); w < absWeek({ year: 1990, week: 1 }); w++) {
      const g = at(g0, Math.floor(w / 52), (w % 52) + 1);
      for (const n of rightsNews(ctxOf(g), g.play)) if (n.kind === 'warning' && n.property.id === comet.id) weeks.push(n.weeks);
    }
    expect(weeks).toEqual([104, 52, 26, 13, 4, 3, 2, 1]);
    expect(studioCalendar(ctxOf(g0), g0.play, absWeek({ year: 1988, week: 1 }), absWeek({ year: 1989, week: 1 })).filter((e) => e.kind === 'rights')).toMatchObject([{ week: absWeek({ year: 1988, week: 52 }), title: 'Comet Girl' }]);
  });
  it('send the rights back when nothing shoots', () => {
    const before = run(at(g0, 1988, 51), 1), after = run(before, 1);
    expect(characterLock(ctxOf(before), before.play, comet.characters[0]!)).toBeUndefined();
    expect(characterLock(ctxOf(after), after.play, comet.characters[0]!)).toMatch(/owns them/);
    expect(memos(after).some((m) => /lost Comet Girl/.test(m.title) && m.attention)).toBe(true);
    expect(after.world.chronicle.weekly.some((e) => e.text.includes('Comet Girl'))).toBe(true);
    expect(memos(after).every((m) => !/undefined|\{/.test(m.title + m.body))).toBe(true);
  });
  const film = (g: Game): FilmChoices => {
    const ctx = ctxOf(g), c = simplePlan(ctx, g.play)!;
    return { ...c, cast: dressCast(ctx, g.play, c.pitch.script, c.cast, { [c.cast[0]!.partId!]: comet.characters[0]! }).filter((x) => x !== null) };
  };
  it('are saved by starting a shoot, and that survives a save', () => {
    const lit = greenlight(gameContext(base, g0.world), g0, film(g0)).game;
    expect(grant(lit).grants[0]!.end).toEqual({ year: 1988, why: 'unused' });
    const shot = run(lit, defaultBalance.pipeline.preProductionWeeks);
    expect(grant(shot).grants[0]!.end).toEqual({ year: 1991, why: 'unused' });
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(shot.play, res.packs, 't', 'l', shot.world))), res.packs).save.play;
    expect(back.rightsUsed).toEqual(shot.play.rightsUsed);
  });
  it('let a film that is shooting keep its character, and take it from one that isn’t', () => {
    const lit = greenlight(gameContext(base, g0.world), g0, film(g0)).game;
    const p = lit.play.slate[0]!;
    const late = (shootStart: number): Game => ({ ...lit, play: { ...lit.play, date: { year: 1988, week: 52 }, slate: [{ ...p, greenlit: { year: 1988, week: 50 }, release: { year: 1990, week: 10 }, schedule: { shootStart, wrap: shootStart + 10, ready: shootStart + 20 } }] } });
    const jan = absWeek({ year: 1989, week: 1 });
    const who = (g: Game) => run(g, 1).play.slate[0]!.cast[0]!.characterId;
    expect(who(late(jan - 1))).toBe(comet.characters[0]);
    expect(who(late(jan + 3))).toBeUndefined();
  });
});

describe('the map', () => {
  it('shows every work once, and nothing that has ended', () => {
    const g = start('silver_harbor'), rows = rightsMap(ctxOf(g), g.play, g.world.films);
    expect(new Set(rows.map((r) => r.property.id)).size).toBe(rows.length);
    expect(rows.every((r) => r.grants.every((x) => (x.end?.year ?? 9999) >= 1985))).toBe(true);
    expect(rows.filter((r) => r.mine).map((r) => r.property.name)).toEqual(['Comet Girl']);
  });
  it('gives a distributor no right to make the film', () => {
    const g = start('juniper_hill');
    expect(characterLock(ctxOf(g), g.play, 'base:character.sergeant_moth')).toMatch(/owns them/);
  });
});

it('money and films are the same with rights on, off or frozen', () => {
  const play = (o: object) => { let g = start('silver_harbor', 1988, o); g = greenlight(gameContext(base, g.world), g, simplePlan(ctxOf(g), g.play)!).game; return run(g, 80); };
  const [a, b, c] = [play({}), play({ characterRights: 'off' }), play({ publicDomain: 'freeze' })];
  for (const g of [b, c]) { expect(g.play.cash).toBe(a.play.cash); expect(g.world.films).toEqual(a.world.films); }
  expect(memos(a).length).toBeGreaterThan(0);
  expect(memos(b)).toEqual([]);
  expect(characterPool(ctxOf(a), a.play).length).toBe(characterPool(ctxOf(b), b.play).length);
});
