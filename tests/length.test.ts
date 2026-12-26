import { describe, expect, it } from 'vitest';
import {
  absWeek, advanceWeek, contextFor, defaultBalance, earliestRelease, filmMinutes, gameContext, greenlight, lengthCost, lengthPoints, lengthShowings, playContext, readSaveFile, refitStory,
  scriptNeeds, simplePlan, startGame, storyDraft, toSaveFile, trackingFor, usualMinutes, withLength, type FilmChoices, type Game, type Script,
} from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const on = contextFor(res, { ...defaultBalance, length: { ...defaultBalance.length, enabled: true } }), off = contextFor(res, { ...defaultBalance, length: { ...defaultBalance.length, enabled: false } });
const s0 = startGame(on, 'base:studio.silver_harbor', 1985, 'length'), pc = playContext(on, s0.play), plan = simplePlan(pc, s0.play)!;
const script = (genre: string, scope = 1): Script => ({ id: 'x', title: 'X', genre: `base:genre.${genre}`, logline: '', quality: 60, scope });
const finish = (ctx: typeof on, g: Game) => { for (let i = 0; i < 90 && !g.play.films.length; i++) g = advanceWeek(gameContext(ctx, g.world), g).game; return g; };
/** The plan at another length, at the budget it then needs. */
const at = (c: FilmChoices, minutes: number): FilmChoices => {
  const s = withLength(pc, c.pitch.script, minutes, 1985);
  return { ...c, pitch: { ...c.pitch, script: s }, budget: c.budget * lengthCost(pc, s), release: { year: 1986, week: 40 } };
};

describe('how long a film runs', () => {
  it('ships switched on', () => expect(defaultBalance.length.enabled).toBe(true));

  it('the usual length is the same game as none at all', () => {
    const usual = usualMinutes(pc, plan.pitch.script, 1985);
    expect(withLength(pc, plan.pitch.script, usual, 1985)).toEqual(plan.pitch.script);
    const a = finish(on, greenlight(on, s0, plan).game), b = finish(off, greenlight(off, s0, plan).game);
    const bare = (g: Game) => JSON.stringify({ play: g.play, films: g.world.films }).replace(/"minutes":\d+,?/g, '');
    expect(bare(a)).toBe(bare(b));
    expect(a.play.films[0]!.minutes).toBe(usual);
    expect(b.play.films[0]!.minutes).toBeUndefined();
  });

  it('longer costs more, shoots longer and opens smaller; a film already chosen is untouched when switched off', () => {
    const long = at(plan, 180), s = long.pitch.script, genre = on.db.genres[s.genre]!;
    expect(scriptNeeds(pc, genre, s, 1985)).toBeGreaterThan(scriptNeeds(pc, genre, plan.pitch.script, 1985) * 1.1);
    expect(absWeek(earliestRelease(pc, s0.play, s))).toBeGreaterThan(absWeek(earliestRelease(pc, s0.play, plan.pitch.script)));
    const track = (c: FilmChoices) => { const { game, production } = greenlight(on, s0, c); return trackingFor(playContext(on, game.play), game.play, production).opening; };
    expect(track(long)).toBeLessThan(track(at(plan, usualMinutes(pc, plan.pitch.script, 1985))));
    expect(lengthShowings(off, s)).toBeUndefined(); expect(lengthCost(off, s)).toBe(1); expect(lengthPoints(off, s, 50)).toEqual({ audience: 0, critics: 0 });
  });

  it('ten minutes either way play as the usual length, and only the minutes beyond that count', () => {
    const s = script('thriller'), usual = usualMinutes(pc, s, 1985), by = (d: number) => withLength(pc, s, usual + d, 1985);
    for (const d of [-10, -5, 5, 10]) {
      expect(by(d).length?.minutes).toBe(usual + d);
      expect([lengthCost(pc, by(d)), lengthShowings(pc, by(d)), lengthPoints(pc, by(d), 50)]).toEqual([1, undefined, { audience: 0, critics: 0 }]);
    }
    const bare = contextFor(res, { ...on.cfg, length: { ...on.cfg.length, grace: 0 } });
    for (const d of [-25, 15, 40]) expect([lengthCost(pc, by(d)), lengthPoints(pc, by(d), 50)]).toEqual([lengthCost(bare, by(d - Math.sign(d) * 10)), lengthPoints(bare, by(d - Math.sign(d) * 10), 50)]);
  });

  it('a short film gains a little on the opening at most, and feels thin', () => {
    const s = withLength(pc, script('thriller'), 75, 1985);
    expect(lengthShowings(pc, s)!.open).toBeLessThanOrEqual(1.03);
    expect(lengthPoints(pc, s, 90).audience).toBeLessThan(-2); expect(lengthPoints(pc, s, 90).critics).toBeLessThan(-2);
  });

  it('three hours sink a comedy and suit an epic, and a good film is forgiven', () => {
    const points = (genre: string, q: number) => lengthPoints(pc, withLength(pc, script(genre), 180, 1985), q);
    expect(points('comedy', 62).audience).toBeCloseTo(-4.2);
    expect(points('comedy', 80).audience).toBeCloseTo(-2.1);
    expect(points('fantasy', 62).audience).toBeGreaterThan(-1.5);
    expect(points('fantasy', 80)).toMatchObject({ critics: 4 }); expect(points('fantasy', 80).audience).toBeGreaterThan(3);
    expect(points('comedy', 80).critics).toBe(0);
    expect(points('drama', 45).audience).toBeLessThan(points('drama', 80).audience);
  });

  it('a long film has room for one more moment, and a booked story follows the length', () => {
    const s = plan.pitch.script, long = withLength(pc, s, usualMinutes(pc, s, 1985) + 35, 1985), a = storyDraft(pc, s), b = storyDraft(pc, long);
    expect(b).toHaveLength(a.length + 1);
    expect(b.filter((x) => x.beatId)).toEqual(a.filter((x) => x.beatId));
    expect(refitStory(a, b)).toEqual(b);
    expect(refitStory(b, a)).toEqual(a);
    expect(refitStory(a, a)).toBe(a);
  });

  it('is kept in the save and in the history book, and shows up in the result', () => {
    const { game } = greenlight(on, s0, at(plan, 180));
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(game.play, res.packs, '2026-01-01', 'x', game.world))), res.packs);
    expect(back.save.play.slate[0]!.pitch.script.length).toEqual(game.play.slate[0]!.pitch.script.length);
    const done = finish(on, game);
    expect(done.play.films[0]!.minutes).toBe(180);
    expect(done.world.films.find((f) => f.source === 'player')!.minutes).toBe(180);
  });

  it('never makes up a real film’s running time', () => {
    const f = { id: 'x:film.y', genre: 'base:genre.drama', year: 1990, source: 'pack' as const };
    expect(filmMinutes(on, f)).toBe(filmMinutes(on, f));
    expect(filmMinutes({ ...on, universe: {} as never }, f)).toBeUndefined();
    expect(filmMinutes({ ...on, universe: {} as never }, { ...f, minutes: 131 })).toBe(131);
  });
});
