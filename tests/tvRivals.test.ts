import { describe, expect, it } from 'vitest';
import { absWeek, advanceWeek, contextFor, defaultBalance, gameContext, mayDecisions, playContext, ratingsChart, rivalShows, seasonChart, rivalTvOn, showConcepts, startGame, type Game, type PlaySave, type Show } from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const on = contextFor(res, { ...defaultBalance, tv: { ...defaultBalance.tv, enabled: true } });
const quiet = contextFor(res, { ...defaultBalance, tv: { ...defaultBalance.tv, enabled: true, rivals: { ...defaultBalance.tv.rivals, enabled: false } } });
const STUDIO = 'base:studio.silver_harbor';
const g0 = startGame(on, STUDIO, 1985, 'rtv');
const c = playContext(gameContext(on, g0.world), g0.play);
const at = (year: number, week: number, over: Partial<PlaySave> = {}): PlaySave => ({ ...g0.play, ...over, date: { year, week } });
const run = (b: typeof on, n: number) => { let g: Game = startGame(b, STUDIO, 1985, 'same'); for (let i = 0; i < n; i++) g = advanceWeek(gameContext(b, g.world), g).game; return g; };

describe('other studios’ television', () => {
  it('is off with television, and changes no film, booking or money when it is on', () => {
    const off = contextFor(res, { ...defaultBalance, tv: { ...defaultBalance.tv, enabled: false } });
    expect(rivalTvOn(off)).toBe(false);
    expect(rivalShows(off, g0.play)).toEqual([]);
    const [a, b] = [run(quiet, 75), run(on, 75)];
    for (const k of ['cash', 'ledger', 'bookings', 'slate', 'films', 'tv', 'nextId', 'desk'] as const) expect(b.play[k], k).toEqual(a.play[k]);
    expect(b.world.films).toEqual(a.world.films);
  });
  it('the past never changes as the years go by', () => {
    const early = rivalShows(c, at(1990, 30));
    rivalShows(c, at(2010, 30));
    expect(rivalShows(c, at(1990, 30))).toEqual(early);
    const later = new Map(rivalShows(c, at(1991, 30)).map((v) => [v.show.id, v.show]));
    const same = early.filter((v) => later.has(v.show.id));
    expect(same.length).toBeGreaterThan(10);
    for (const { show, season } of same) {
      const x = later.get(show.id)!;
      expect([x.title, x.leadId, x.studioId]).toEqual([show.title, show.leadId, show.studioId]);
      expect(x.seasons.find((s) => s.n === season.n)).toEqual(season);
    }
  });
  it('never yours, never two shows alike, and no fate told early', () => {
    for (const y of [1985, 1995, 2005, 2015]) for (const w of [3, 19, 21, 40]) {
      const v = rivalShows(c, at(y, w)), now = absWeek({ year: y, week: w });
      expect(v.length).toBeGreaterThan(20);
      expect(v.some((x) => x.show.studioId === STUDIO)).toBe(false);
      expect(new Set(v.map((x) => x.show.title)).size).toBe(v.length);
      const leads = v.filter((x) => x.state !== 'cancelled' && x.show.leadId).map((x) => x.show.leadId);
      expect(new Set(leads).size).toBe(leads.length);
      expect(seasonChart(c, at(y, w)).length).toBe(10);
      for (const x of v) expect(x.state === 'running').toBe(x.season.verdict > now);
    }
  });
  it('the chart is this week’s, in order, with yours in it and secret networks out', () => {
    const start = absWeek({ year: 2015, week: 38 });
    const mine = { id: 'tv1', title: 'Our Show', genre: 'base:genre.drama', minutes: 60, premise: '', networkId: 'base:network.bluebell', regulars: [], scale: 1, state: 'air', price: 1, sold: 0, made: 3,
      seasons: [{ n: 1, order: 22, start, quality: 95, level: [2, 3, 4.9], cost: 0, income: 0 }] } as Show;
    const rows = ratingsChart(c, at(2015, 40, { tv: { shows: [mine], next: 2, flows: [], known: [] } }), 50);
    expect(rows.map((r) => r.viewers)).toEqual([...rows.map((r) => r.viewers)].sort((a, b) => b - a));
    expect(rows.find((r) => r.mine)).toMatchObject({ title: 'Our Show', episode: 3 });
    expect(rows.some((r) => c.db.networks[r.networkId]!.kind === 'streaming')).toBe(false);
  });
  it('May: nothing before it, then each broadcast network keeps, drops and orders', () => {
    expect(mayDecisions(c, at(1990, 19))).toEqual([]);
    const may = mayDecisions(c, at(1990, 20));
    expect(may.length).toBe(4);
    expect(may.flatMap((n) => n.cancelled).length).toBeGreaterThan(0);
    // Whatever May promised is on the air that autumn.
    const fall = new Set(rivalShows(c, at(1990, 39)).filter((v) => v.onAir).map((v) => v.show.title));
    for (const n of may) for (const s of [...n.renewed, ...n.fresh]) expect(fall.has(s.title), s.title).toBe(true);
    for (const n of may) for (const s of n.cancelled) expect(fall.has(s.title), s.title).toBe(false);
  });
  it('your ideas don’t borrow a title that is on the air', () => {
    for (let y = 1985; y < 2005; y++) { const p = at(y, 10), taken = new Set(rivalShows(c, p).map((v) => v.show.title)); for (const x of showConcepts(c, p)) expect(taken.has(x.title)).toBe(false); }
  });
});
