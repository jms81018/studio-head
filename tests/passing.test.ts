/** People a pack says die in a given week. Made-up people only. */
import { describe, expect, it } from 'vitest';
import { absWeek, actorOptions, advanceWeek, canHire, contextFor, defaultBalance, directorOptions, draftPlan, finishedBefore, gameContext, isWorking, playContext, readSaveFile, startGame, toSaveFile } from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const plain = contextFor(res, structuredClone(defaultBalance));
const star = Object.values(plain.db.actors).filter((a) => isWorking(plain.cfg, a, 1985) && isWorking(plain.cfg, a, 1986)).sort((a, b) => b.stats.draw! - a.stats.draw!)[0]!;
const helm = Object.values(plain.db.directors).find((d) => isWorking(plain.cfg, d, 1985, 0) && isWorking(plain.cfg, d, 1986, 0))!;
const died = { year: 1985, week: 16 };
const ctx = { ...plain, db: { ...plain.db, actors: { ...plain.db.actors, [star.id]: { ...star, died } }, directors: { ...plain.db.directors, [helm.id]: { ...helm, died } } } };
const g0 = startGame(ctx, 'base:studio.silver_harbor', 1985, 'passing');
const on = (week: number, year = 1985) => { const play = { ...g0.play, date: { year, week } }; return { play, c: playContext(gameContext(ctx, g0.world), play) }; };

describe('people who die', () => {
  it('can be hired until the week it happens, and never after', () => {
    for (const [week, year, there] of [[15, 1985, true], [16, 1985, false], [40, 1985, false], [1, 1986, false], [1, 1995, false]] as const) {
      const { play, c } = on(week, year), offer = play.desk.offers[0]!, plan = draftPlan(play, offer.pitch, offer.budgetNeeded);
      expect(actorOptions(c, play, plan).some((o) => o.actor.id === star.id), `${week}/${year}`).toBe(there);
      expect(directorOptions(c, play, plan).some((o) => o.director.id === helm.id)).toBe(there);
      expect(canHire(c.cfg, c.db.actors[star.id]!, year, undefined)).toBe(there);
    }
  });
  it('keep the films they had finished', () => {
    expect(finishedBefore({ died }, absWeek({ year: 1986, week: 1 }))).toBe(true);
    expect(finishedBefore({ died }, absWeek({ year: 1988, week: 1 }))).toBe(false);
    expect(finishedBefore({}, 0)).toBe(false);
  });
  it('make one plain headline, and are not hired by anybody afterwards', () => {
    let g = g0;
    while (absWeek(g.play.date) < absWeek({ year: 1985, week: 30 })) g = advanceWeek(gameContext(ctx, g.world), g).game;
    const said = g.world.chronicle.weekly.filter((e) => e.text.includes('has died'));
    expect(said.filter((e) => e.refs?.includes(star.id))).toHaveLength(1);
    expect(g.play.bookings.filter((b) => [star.id, helm.id].includes(b.personId) && b.from > absWeek(died))).toEqual([]);
    expect(() => readSaveFile(JSON.parse(JSON.stringify(toSaveFile(g.play, res.packs, '', 'test', g.world))), res.packs)).not.toThrow();
  });
  it('costs nothing in a world without them', () => expect(playContext(plain, g0.play).db).toBe(playContext(plain, { ...g0.play, date: { year: 1999, week: 1 } }).db));
});
