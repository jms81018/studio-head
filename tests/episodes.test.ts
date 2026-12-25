import { describe, expect, it } from 'vitest';
import {
  absWeek, advanceWeek, askEpisodes, askNote, contextFor, defaultBalance, episodeCost, episodeFee, fromAbsWeek, gameContext, makePilot, networksOn, orderFor, orderPoints, playContext, readSaveFile, regularOptions,
  seasonOf, showConcepts, showrunners, startGame, tryNetwork, tryProblem, tvWeek, usualOrder, toSaveFile, type Game, type PlaySave, type Show,
} from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const cfg = (enabled: boolean) => ({ ...defaultBalance, tv: { ...defaultBalance.tv, backNine: { ...defaultBalance.tv.backNine, enabled: false }, asks: { ...defaultBalance.tv.asks, enabled } } });
const on = contextFor(res, cfg(true)), off = contextFor(res, cfg(false));
const g0 = startGame(on, 'base:studio.silver_harbor', 1985, 'asks');
const pc = (g: Game, b = on) => playContext(gameContext(b, g.world), g.play);
const start = (ask?: number, b = on): Game => {
  const c = pc(g0, b), concept = [...showConcepts(c, g0.play)].sort((x, y) => y.read - x.read)[0]!;
  return { ...g0, play: makePilot(c, g0.play, { concept, networkId: 'base:network.goldcrown', runnerId: showrunners(c, g0.play)[0]!.person.id, regulars: regularOptions(c, g0.play, concept.genre).slice(0, 3).map((o) => o.actor.id), scale: 1, ...(ask ? { ask } : {}) }) };
};
/** The pilot, at a known quality, on the week the network answers. */
const answered = (g: Game, quality: number, b = on): PlaySave => {
  const s = g.play.tv!.shows[0]!, play: PlaySave = { ...g.play, date: fromAbsWeek(s.answer!), tv: { ...g.play.tv!, shows: [{ ...s, seasons: [{ ...s.seasons[0]!, quality }] }] } };
  tvWeek(pc({ ...g, play }, b), play, g.world);
  return play;
};
const show = (p: PlaySave): Show => p.tv!.shows[0]!;

describe('asking for episodes', () => {
  it('is on, and with it off asking changes nothing', () => {
    expect(defaultBalance.tv.asks.enabled).toBe(true);
    expect(orderFor(off, 22, 10, 2)).toBe(22);
    expect(answered(start(10, off), 90, off)).toEqual(answered(start(undefined, off), 90, off));
    expect(() => askEpisodes(pc(g0, off), start().play, 'tv1', 10)).toThrow();
  });

  it('plays as before for someone who never asks', () => {
    expect(answered(start(), 90)).toEqual(answered(start(undefined, off), 90, off));
  });

  it('gets a yes near the usual, halfway from a keen network, and its own number from the rest', () => {
    expect([orderFor(on, 22, 20, 0), orderFor(on, 22, 18, 0), orderFor(on, 22, 18, 2)]).toEqual([20, 22, 18]);
    expect([orderFor(on, 22, 12, 1), orderFor(on, 13, 24, 1), orderFor(on, 13, 24, 0)]).toEqual([17, 19, 13]);
  });

  it('makes a short season dearer an episode and better, and the fee stays', () => {
    const c = pc(g0), s = show(start().play);
    expect(episodeCost(c, s, 1985, 13) / episodeCost(c, s, 1985)).toBeCloseTo(1.08, 1);
    expect(episodeCost(c, s, 1985, 22)).toBe(episodeCost(c, s, 1985));
    expect(orderPoints(c, 22, 13)).toBeCloseTo(3, 0);
    expect(orderPoints(c, 13, 20)).toBeLessThan(-5);
    expect(episodeCost(c, s, 1985, 24)).toBe(episodeCost(c, s, 1985));
    expect(episodeFee(c, s, 1985)).toBe(episodeFee(pc(g0, off), s, 1985));
    expect(askNote(c, s.networkId, 13)).toMatch(/costs \+8%.*quality about \+3/);
  });

  it('never loses the show over a number: their order stands while another network thinks, and after a no', () => {
    const play = answered(start(6), 64), s = show(play), c = pc({ ...g0, play });
    expect(s.state).toBe('ordered');
    expect(seasonOf(s)).toMatchObject({ asked: 6 });
    expect(tryProblem(c, play, s)).toBeUndefined();
    for (const n of networksOn(c, play.date.year).filter((o) => !tryProblem(c, play, s, o.id))) {
      const next = tryNetwork(c, play, s.id, n.id), at = show(next).trying!.week;
      expect(show(next)).toMatchObject({ state: 'ordered', networkId: s.networkId });
      const later: PlaySave = { ...next, date: fromAbsWeek(at) };
      const notes = tvWeek(pc({ ...g0, play: later }), later, g0.world), t = show(later);
      expect(t.state).toBe('ordered');
      expect(t.trying).toBeUndefined();
      expect(notes).toHaveLength(1);
      if (t.networkId === s.networkId) expect(seasonOf(t)).toEqual(seasonOf(s));
      else { expect(t.networkId).toBe(n.id); expect(Math.abs(seasonOf(t)!.order - 6)).toBeLessThan(Math.abs(seasonOf(s)!.order - 6)); expect(t.seasons).toHaveLength(1); }
      const weeks = later.bookings.filter((b) => b.filmId === s.id && b.from > at);
      expect(weeks).toHaveLength(s.regulars.length);
    }
  });

  it('keeps a number for the next seasons, and survives a save',  () => {
    let g = start(20);
    for (let i = 0; i < 90; i++) g = advanceWeek(gameContext(on, g.world), g).game;
    const s = show(g.play);
    expect(s.ask).toBe(20);
    if (s.seasons[0]!.order) expect(s.seasons.every((x) => !x.order || x.order === 20)).toBe(true);
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(g.play, res.packs, 't', 'l', g.world))), res.packs).save;
    expect(back.play.tv).toEqual(g.play.tv);
    expect(usualOrder(pc(g), s.networkId)).toBe(22);
    expect(absWeek(g.play.date)).toBeGreaterThan(absWeek(g0.play.date));
  });
});
