import { describe, expect, it } from 'vitest';
import {
  absWeek, contextFor, defaultBalance, fromAbsWeek, fullOrder, gameContext, makePilot, playContext, readSaveFile, regularOptions, seasonOf, showConcepts, showrunners, startGame, takeFarewell, toSaveFile, tvWeek,
  type BalanceConfig, type PlaySave, type Show,
} from '../engine';
import { loadBase } from './helpers';

const res = await loadBase(), T = defaultBalance.tv;
const no = { asks: { ...T.asks, enabled: false }, backNine: { ...T.backNine, enabled: false }, farewell: { ...T.farewell, enabled: false }, twoSeasons: { ...T.twoSeasons, enabled: false } };
const using = (tv: Partial<BalanceConfig['tv']>) => contextFor(res, { ...defaultBalance, tv: { ...T, ...no, ...tv } });
const off = using({}), nine = using({ backNine: { ...T.backNine, enabled: true } }), bye = using({ farewell: { ...T.farewell, enabled: true, chance: 1 } }), two = using({ twoSeasons: { ...T.twoSeasons, enabled: true, chance: 1 } });
const g0 = startGame(off, 'base:studio.silver_harbor', 1985, 'renew');
const pc = (b: typeof off, play: PlaySave) => playContext(gameContext(b, g0.world), play);
const show = (p: PlaySave): Show => p.tv!.shows[0]!;
const concept = showConcepts(pc(off, g0.play), g0.play)[0]!;
const pilot = (b: typeof off, networkId = 'base:network.goldcrown') => makePilot(pc(b, g0.play), g0.play, { concept, networkId, runnerId: showrunners(pc(b, g0.play), g0.play)[0]!.person.id, regulars: regularOptions(pc(b, g0.play), g0.play, concept.genre).slice(0, 3).map((o) => o.actor.id), scale: 1 });
const put = (p: PlaySave, over: Partial<Show>): PlaySave => ({ ...p, tv: { ...p.tv!, shows: [{ ...show(p), ...over }] } });
/** Runs the television week by week and collects what it says. */
const run = (b: typeof off, p: PlaySave, weeks: number) => { const said: string[] = []; let play = p; for (let i = 0; i < weeks; i++) { play = { ...play, date: fromAbsWeek(absWeek(play.date) + 1) }; said.push(...tvWeek(pc(b, play), play, g0.world).map((n) => n.title)); } return { play, said }; };
const season = (n: number, quality: number, level: number[] = []) => ({ n, order: 22, start: 0, quality, level, cost: 0, income: 0 });
/** A show that has run `n` seasons at a level, and hears from its network next week. */
const waiting = (b: typeof off, n: number, level: number) => { const p = pilot(b), at = absWeek({ year: 1986, week: 20 }); return put({ ...p, date: fromAbsWeek(at - 1), bookings: [] }, { state: 'waiting', answer: at, made: 22 * n, seasons: Array.from({ length: n }, (_, i) => season(i + 1, 70, [level])) }); };

describe('renewals', () => {
  it('are on, with asking for episodes (approved)', () => { expect([T.asks.enabled, T.backNine.enabled, T.farewell.enabled, T.twoSeasons.enabled]).toEqual([true, true, true, true]); });

  it('start a new broadcast show with 13, and order the back nine only when it catches on', () => {
    const p = pilot(nine), ready = (q: number) => put(p, { seasons: [{ ...show(p).seasons[0]!, quality: q }] });
    const hit = run(nine, ready(97), 70), miss = run(nine, ready(67), 70);
    const at = run(nine, ready(97), show(p).answer! - absWeek(p.date));
    expect(seasonOf(show(at.play))).toMatchObject({ order: 13, full: 22 });
    expect(show(hit.play).seasons[0]).toMatchObject({ order: 22, settled: true });
    expect(show(hit.play).seasons[0]!.level.length).toBeGreaterThan(13);
    expect(hit.said.join()).toMatch(/orders the rest/);
    const x = show(miss.play).seasons[0]!;
    if (show(miss.play).made) { expect(x.level.length).toBeLessThanOrEqual(22); expect(fullOrder(x)).toBe(22); }
    // On a cable network a season is a season.
    const cable = Object.values(off.db.networks).find((n) => n.kind === 'cable' && n.from <= 1985)!;
    const c = run(nine, put(pilot(nine, cable.id), { seasons: [{ ...show(p).seasons[0]!, quality: 97 }] }), 20);
    expect(seasonOf(show(c.play))!.full).toBeUndefined();
  });

  it('leave a weak show at 13 and let its cast go', () => {
    const p = pilot(nine), now = absWeek(p.date);
    const q = put({ ...p, bookings: show(p).regulars.map((personId) => ({ personId, from: now, to: now + 40, filmId: show(p).id, title: '', studioId: p.studioId, role: 'lead' as const })) }, { state: 'air', seasons: [{ ...season(1, 30, Array(7).fill(0.2)), order: 13, full: 22, start: now }] });
    const out = run(using({ backNine: { ...T.backNine, enabled: true }, pull: { ...T.pull, chance: 0 } }), q, 1);
    expect(seasonOf(show(out.play))).toMatchObject({ order: 13, settled: true });
    expect(out.said.join()).toMatch(/leaves .* at 13/);
    expect(Math.max(...out.play.bookings.map((b) => b.to))).toBeLessThan(now + 12);
  });

  it('offer a goodbye season after three seasons, which ends on our terms', () => {
    expect(show(run(bye, waiting(bye, 2, 0.3), 1).play).farewell).toBeUndefined();
    const { play } = run(bye, waiting(bye, 3, 0.3), 1), s = show(play);
    expect(s).toMatchObject({ state: 'passed', farewell: { order: 11 } });
    const taken = show(takeFarewell(pc(bye, play), play, s.id));
    expect(taken).toMatchObject({ state: 'ordered', ending: true });
    expect(taken.farewell).toBeUndefined();
    expect(seasonOf(taken)).toMatchObject({ n: 4, order: 11 });
    const late = { ...play, date: fromAbsWeek(s.farewell!.week + 1) };
    expect(() => takeFarewell(pc(bye, late), late, s.id)).toThrow(/gone/);
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(play, res.packs, 't', 'l', g0.world))), res.packs).save;
    expect(back.play.tv).toEqual(play.tv);
  });

  it('give a hit two seasons at once, and keep the word', () => {
    expect(show(run(two, waiting(two, 1, 2), 1).play).sure).toBeUndefined();
    const { play } = run(two, waiting(two, 2, 2), 1);
    expect(show(play)).toMatchObject({ state: 'ordered', sure: true });
    const flop = put({ ...play, date: fromAbsWeek(absWeek({ year: 1987, week: 19 })) }, { state: 'waiting', answer: absWeek({ year: 1987, week: 20 }), seasons: [...show(play).seasons.slice(0, -1), { ...season(3, 20, [0.1]) }] });
    const kept = show(run(two, flop, 1).play);
    expect(kept.state).toBe('ordered');
    expect(kept.sure).toBeUndefined();
  });
});
