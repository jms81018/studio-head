import { describe, expect, it } from 'vitest';
import {
  advanceWeek, castMatches, characterPool, contextFor, defaultBalance, dressCast, fanTake, gameContext, greenlight, holdScreenTest, lastPortrayal, matchOf, noteVerdicts, playContext, readSaveFile,
  screenTest, simplePlan, startGame, testsLeft, toSaveFile, type FilmChoices, type Game,
} from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const cfg = (match: boolean, fans = false) => ({ ...defaultBalance, casting: { ...defaultBalance.casting, match: { ...defaultBalance.casting.match, enabled: match } }, characters: { ...defaultBalance.characters, pull: { ...defaultBalance.characters.pull, enabled: false }, fans: { ...defaultBalance.characters.fans, enabled: fans } } });
const base = contextFor(res, cfg(false)), on = contextFor(res, cfg(true)), loud = contextFor(res, cfg(false, true));
const JACK = 'base:character.jack_harrow', COLE = 'base:actor.cole_brannigan';
const g0 = startGame(base, 'base:studio.ninth_circle', 1985, 'portrayal', undefined, { characterRights: 'off' });
const ctxOf = (g: Game, b = base) => playContext(gameContext(b, g.world), g.play);
const plan = simplePlan(ctxOf(g0), g0.play)!;
const as = (c: FilmChoices, id: string, who?: string): FilmChoices => ({
  ...c, cast: dressCast(ctxOf(g0), g0.play, c.pitch.script, c.cast.map((x, i) => (i === 0 && who ? { ...x, personId: who } : x)), { [c.cast[0]!.partId!]: id }).filter((x) => x !== null),
});
const play = (g: Game, c: FilmChoices, b = base) => { let game = greenlight(gameContext(b, g.world), g, c).game; for (let i = 0; i < 90; i++) game = advanceWeek(gameContext(b, game.world), game).game; return game; };
const made = (c: FilmChoices, b = base) => greenlight(gameContext(b, g0.world), g0, c).production;
const other = Object.values(res.db.actors).find((a) => a.id !== COLE && a.id !== plan.cast[0]!.personId && !plan.cast.some((c) => c.personId === a.id))!;

describe('the hidden match', () => {
  it('is off, and then nothing about it exists', () => {
    expect(defaultBalance.casting.match.enabled).toBe(false);
    expect(castMatches(ctxOf(g0), g0.play, plan.pitch.script, plan.cast)).toEqual({});
    expect(screenTest(ctxOf(g0), g0.play, plan.pitch.script, plan.cast[0]!, plan.cast[0]!.personId)).toBeUndefined();
  });
  it('is rolled per save, centred on nothing, and has no answer key', () => {
    const ctx = ctxOf(g0, on);
    const all = Array.from({ length: 4000 }, (_, i) => matchOf(ctx, { saveSeed: `s${i}` }, JACK, COLE));
    expect(Math.abs(all.reduce((a, b) => a + b, 0) / all.length)).toBeLessThan(0.2);
    expect(matchOf(ctx, g0.play, JACK, COLE)).toBe(matchOf(ctx, g0.play, JACK, COLE));
  });
  it('leaves the spread of film quality where it was', () => {
    const { sd } = defaultBalance.casting.match;
    expect(sd).toBeLessThan(defaultBalance.quality.noiseSd);
  });
  it('is hinted at by a few screen tests a film', () => {
    const ctx = ctxOf(g0, on), s = plan.pitch.script, slot = plan.cast[0]!;
    let p = g0.play;
    const people = Object.keys(res.db.actors).slice(0, 4);
    for (const id of people.slice(0, 3)) p = holdScreenTest(ctx, p, s, slot, id);
    expect(people.slice(0, 3).every((id) => screenTest(ctx, p, s, slot, id))).toBe(true);
    expect(testsLeft(ctx, p, s)).toBe(0);
    expect(() => holdScreenTest(ctx, p, s, slot, people[3]!)).toThrow(/No screen tests/);
  });
});

describe('fans', () => {
  it('compare a new face with the last one', () => {
    const ctx = ctxOf(g0), s = plan.pitch.script;
    expect(lastPortrayal(ctx, g0.play, g0.world, JACK)!.personId).toBe(COLE);
    const back = fanTake(ctx, g0.play, g0.world, s, as(plan, JACK, COLE).cast[0]!)!;
    const fresh = fanTake(ctx, g0.play, g0.world, s, as(plan, JACK, other.id).cast[0]!)!;
    expect(back.instead).toBeUndefined();
    expect(fresh.instead).toBe(COLE);
    const hated = { ...g0.play, verdicts: [{ characterId: JACK, personId: COLE, value: -80, week: 0, title: 'x' }] };
    expect(fanTake(ctx, hated, g0.world, s, as(plan, JACK, other.id).cast[0]!)!.score).toBeGreaterThan(fresh.score);
  });
  it('only talk until the effect is switched on', () => {
    const plain = play(g0, plan), cast = play(g0, as(plan, JACK));
    expect(cast.play.cash).toBe(plain.play.cash);
    expect(made(as(plan, JACK)).fans?.characterId).toBe(JACK);
    expect(cast.play.verdicts?.[0]).toMatchObject({ characterId: JACK, personId: plan.cast[0]!.personId });
    expect(readSaveFile(JSON.parse(JSON.stringify(toSaveFile(cast.play, res.packs, 't', 'l', cast.world))), res.packs).save.play!.verdicts).toEqual(cast.play.verdicts);
    const felt = play(g0, as(plan, JACK), loud);
    const points = made(as(plan, JACK)).fans!.points;
    expect(points).not.toBe(0);
    expect(Math.sign(felt.play.films[0]!.openingWeekend - plain.play.films[0]!.openingWeekend)).toBe(Math.sign(points));
  });
  it('change their minds after the film, and remember', () => {
    const p = play(g0, as(plan, JACK));
    const m = made(as(plan, JACK));
    const film = { ...m, fans: { ...m.fans!, score: -60 } };
    const quality = { performances: [{ personId: film.fans.personId, performance: 90 }] };
    const save = { ...p.play };
    expect(noteVerdicts(save, film, { audienceScore: 88, quality } as never)[0]!.turn).toBe('won');
    expect(lastPortrayal(ctxOf(g0), save, p.world, JACK)).toMatchObject({ personId: film.fans.personId });
    expect(save.verdicts!.at(-1)!.value).toBeGreaterThan(50);
  });
});
