import { describe, expect, it } from 'vitest';
import { absWeek, advanceWeek, contextFor, defaultBalance, gameContext, liveShows, makePilot, mayDecisions, ownShowIdeas, playContext, regularOptions, rivalShows, showConcepts, startGame, viewersOf, TvShow, type Game, type LoadResult, type PlaySave } from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const STUDIO = 'base:studio.silver_harbor', RIVAL = 'base:studio.gilded_mile';
const actors = Object.values(res.db.actors).filter((a) => a.debutYear < 1980 && 1985 - a.birthYear < 50).slice(0, 12);
const cast = (i: number) => actors.slice(i, i + 3).map((a) => ({ personId: a.id, name: `${a.name.first} ${a.name.last}` }));
const mk = (id: string, o: object) => TvShow.parse({ id: `t:show.${id}`, title: `Test ${id}`, networkId: 'base:network.bluebell', genre: 'base:genre.drama', year: 1981, ...o });
const shows = Object.fromEntries([
  mk('mine', { studioId: STUDIO, cast: cast(0), viewers: 30 }),
  mk('theirs', { studioId: RIVAL, cast: [{ name: 'Nobody Known' }], viewers: 20, seasons: 4 }),
  mk('next', { studioId: STUDIO, year: 1985, week: 38, cast: cast(3) }),
  mk('spring', { studioId: RIVAL, year: 1987, week: 4 }),
].map((s) => [s.id, s]));
const pack: LoadResult = { ...res, db: { ...res.db, shows } };
const cfg = { ...defaultBalance, tv: { ...defaultBalance.tv, enabled: true } };
const on = contextFor(pack, cfg);
const g0 = startGame(on, STUDIO, 1985, 'shows');
const ctxOf = (g: Game) => playContext(gameContext(on, g.world), g.play);
const c = ctxOf(g0);
const at = (year: number, week: number, play = g0.play): PlaySave => ({ ...play, date: { year, week } });

describe('a pack’s own shows', () => {
  it('ours is running on day one, with its cast, its audience and nothing owed for its past', () => {
    const s = liveShows(g0.play)[0]!;
    expect(s).toMatchObject({ planId: 't:show.mine', title: 'Test mine', state: 'waiting', answer: absWeek({ year: 1985, week: 20 }) });
    expect(s.regulars).toEqual(cast(0).map((x) => x.personId));
    expect(s.sold).toBe(s.made);
    const mean = s.seasons[0]!.level.reduce((a, b) => a + b, 0) / s.seasons[0]!.level.length;
    expect(viewersOf(c, s, mean, 1985)!).toBeGreaterThan(15);
    // It goes on by itself, and is never on the rivals' list too.
    let g = g0;
    for (let i = 0; i < 40; i++) g = advanceWeek(gameContext(on, g.world), g).game;
    expect(liveShows(g.play)[0]?.made ?? 0).toBeGreaterThan(s.made);
    expect(rivalShows(ctxOf(g), g.play).some((v) => v.show.planId === 't:show.mine')).toBe(false);
  });
  it('a rival’s runs with its seasons and a lead who isn’t in the files', () => {
    const v = rivalShows(c, g0.play).find((x) => x.show.planId === 't:show.theirs')!;
    expect(v).toMatchObject({ show: { studioId: RIVAL, leadName: 'Nobody Known' }, season: { n: 4 } });
  });
  it('one of ours due just after the game opens is already ordered, and starts on time', () => {
    const early = { ...pack, db: { ...pack.db, shows: { ...shows, 't:show.soon': mk('soon', { studioId: STUDIO, year: 1985, week: 14, cast: cast(6) }), 't:show.other': mk('other', { studioId: RIVAL, year: 1985, week: 15 }) } } };
    const b = contextFor(early, cfg);
    let g = startGame(b, STUDIO, 1985, 'soon');
    const mine = () => liveShows(g.play).find((s) => s.planId === 't:show.soon')!;
    const other = () => rivalShows(playContext(gameContext(b, g.world), g.play), g.play).find((v) => v.show.planId === 't:show.other');
    expect(mine()).toMatchObject({ state: 'ordered', made: 0, seasons: [{ n: 1, start: absWeek({ year: 1985, week: 14 }), level: [] }] });
    expect(other()).toBeUndefined();
    while (absWeek(g.play.date) < absWeek({ year: 1985, week: 16 })) g = advanceWeek(gameContext(b, g.world), g).game;
    expect(mine()).toMatchObject({ state: 'air' });
    expect(other()!.season).toMatchObject({ n: 1, start: absWeek({ year: 1985, week: 15 }) });
  });
  it('one of ours is offered before it is due; made, it is ours alone', () => {
    expect(ownShowIdeas(c, at(1985, 2)).map((s) => s.id)).toEqual(['t:show.next']);
    const idea = showConcepts(c, at(1985, 2))[0]!;
    expect(idea.planId).toBe('t:show.next');
    const play = makePilot(c, at(1985, 2), { concept: idea, networkId: 'base:network.bluebell', regulars: regularOptions(c, at(1985, 2), idea.genre).slice(0, 3).map((o) => o.actor.id), scale: 1 });
    expect(ownShowIdeas(c, play)).toEqual([]);
    expect(rivalShows(c, at(1985, 45, play)).some((v) => v.show.planId === 't:show.next')).toBe(false);
  });
  it('passed on, somebody else makes it when it is due', () => {
    expect(ownShowIdeas(c, at(1985, 25))).toEqual([]);
    const v = rivalShows(c, at(1985, 45)).find((x) => x.show.planId === 't:show.next')!;
    expect(v.show.studioId).not.toBe(STUDIO);
    expect(mayDecisions(c, at(1985, 20)).flatMap((n) => n.fresh).some((s) => s.title === 'Test next')).toBe(true);
  });
  it('a midseason show starts in its own week and hears in May', () => {
    expect(rivalShows(c, at(1987, 3)).some((v) => v.show.planId === 't:show.spring')).toBe(false);
    const v = rivalShows(c, at(1987, 5)).find((x) => x.show.planId === 't:show.spring')!;
    expect(v.season.start).toBe(absWeek({ year: 1987, week: 4 }));
    expect(v.season.verdict).toBeLessThanOrEqual(absWeek({ year: 1987, week: 20 }));
  });
  it('a replacement universe invents no show until its own have run out', () => {
    const closed = { ...c, universe: { startYear: 1985, inventNewcomers: false } } as unknown as typeof c;
    const only = (y: number, w: number) => rivalShows(closed, { ...at(y, w), saveSeed: 'closed' }).every((v) => v.show.planId);
    expect(only(1985, 10) && only(1986, 45) && only(1987, 45)).toBe(true);
    expect(only(1988, 45)).toBe(false);
  });
});
