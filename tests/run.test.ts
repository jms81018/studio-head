import { describe, expect, it } from 'vitest';
import { absWeek, advanceWeek, changeCampaign, contextFor, defaultBalance, fromAbsWeek, gameContext, greenlight, holdQuote, holdScreens, ledgerProfit, outlookFor, overseasEffect, playContext, readSaveFile, simplePlan, startGame, toSaveFile, type Game, type SimContext } from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const off = contextFor(res, defaultBalance), make = (hold: object = {}) => contextFor(res, { ...defaultBalance, run: { ...defaultBalance.run, enabled: true, hold: { ...defaultBalance.run.hold, ...hold } } });
const on = make(), loved = make({ base: 0.3, min: 0.3 });
const ctxOf = (b: SimContext, g: Game) => playContext(gameContext(b, g.world), g.play);
function booked(b: SimContext): Game {
  const g = startGame(b, 'base:studio.silver_harbor', 1985, 'run'), plan = simplePlan(ctxOf(b, g), g.play)!;
  return greenlight(gameContext(b, g.world), g, { ...plan, release: fromAbsWeek(absWeek(plan.release) + 6) }).game;
}
const until = (b: SimContext, g: Game, week: number) => { while (absWeek(g.play.date) < week) g = advanceWeek(gameContext(b, g.world), g).game; return g; };
const start = booked(on), film = start.play.slate[0]!, day = absWeek(film.release);
const P = (g: Game) => g.play.slate.find((p) => p.id === film.id)!;
const same = until(on, start, day), later0 = changeCampaign(on, start, film.id, { overseas: 'later' }), later = until(on, later0, day);

describe('after the opening', () => {
  it('nothing chosen: the same game as with it off', () => {
    expect(until(on, start, day + 6).play).toEqual(until(off, booked(off), day + 6).play);
  });

  it('later overseas changes only the overseas gross, by how it did at home', () => {
    const a = P(same).result!, b = P(later).result!, o = on.cfg.run.overseas, k = b.boxOffice.international / a.boxOffice.international;
    expect(b.boxOffice.domestic).toBe(a.boxOffice.domestic);
    expect(k).toBeGreaterThanOrEqual(1 + o.worst - 0.001);
    expect(k).toBeLessThanOrEqual(1 + o.best + 0.001);
    expect(k).not.toBe(1);
    expect(overseasEffect(on, 2, 85)).toBe(1 + o.best);
    expect(overseasEffect(on, 0.4, 50)).toBe(1 + o.worst);
    expect(overseasEffect(on, 1, o.par)).toBe(1);
  });

  it('the overseas money comes later, and adds up', () => {
    const due = (g: Game) => g.play.flows.filter((f) => f.filmId === film.id && f.kind === 'theatrical');
    expect(due(same)).toHaveLength(1);
    expect(due(later)).toHaveLength(2);
    expect(due(later)[1]!.week - due(later)[0]!.week).toBe(on.cfg.run.overseas.weeks);
    expect(due(later).reduce((s, f) => s + f.amount, 0)).toBeCloseTo(P(later).result!.revenueSplit.theatrical, 0);
  });

  it('the forecast knows overseas is later', () => {
    const c = ctxOf(on, start), a = outlookFor(c, start.play, film, 1e7), b = outlookFor(c, start.play, { ...film, overseas: 'later' }, 1e7);
    expect(b.opening).toEqual(a.opening);
    expect(b.gross.high / a.gross.high).toBeGreaterThan(b.gross.low / a.gross.low);
  });

  it('holding screens is paid by the week, sells more tickets and every number still adds up', () => {
    const early = until(loved, booked(loved), day + 1);
    expect(holdQuote(ctxOf(loved, early), early.play, P(early))).toBeUndefined();
    const plain = until(loved, early, day + 5), held = until(loved, holdScreens(early, film.id, true), day + 5);
    const a = P(plain).result!, b = P(held).result!, p = P(held);
    expect(p.held).toBe(4);
    const extra = b.boxOffice.domestic - a.boxOffice.domestic;
    expect(extra).toBeGreaterThan(0);
    expect(b.worldwide - a.worldwide).toBe(extra);
    expect(b.costs.total - a.costs.total).toBe(p.heldCost);
    expect(b.profit).toBeCloseTo(b.revenue - b.costs.total, 0);
    expect(plain.play.cash - held.play.cash).toBeCloseTo(p.heldCost!, 0);
    expect(held.world.films.find((f) => f.id === b.record.id)!.domestic).toBe(b.boxOffice.domestic);
    // To the end: what was earned is what was paid out.
    const all = (g: Game) => { while (g.play.flows.some((f) => f.filmId === film.id)) g = until(loved, g, absWeek(g.play.date) + 1); return g; };
    const x = all(plain), y = all(held), net = (g: Game) => g.play.ledger.reduce((s, l) => s + ledgerProfit(l), 0), made = (g: Game) => g.play.films.find((f) => f.id === film.id)!;
    expect(net(y) - net(x)).toBeCloseTo(made(y).profit - made(x).profit, -1);
  });

  it('it pays for a loved film and not for a disliked one', () => {
    const g = until(on, start, day + 3), c = ctxOf(on, g), q = (audienceScore: number) => holdQuote(c, g.play, { ...P(g), result: { ...P(g).result!, audienceScore } })!;
    expect(q(90).income).toBeGreaterThan(q(90).cost);
    expect(q(65).income).toBeLessThan(q(65).cost);
  });

  it('survives a save', () => {
    const g = until(on, holdScreens(later, film.id, true), day + 4), back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(g.play, res.packs, '2026-01-01', 'x', g.world))), res.packs);
    expect(back.save.play.slate.find((p) => p.id === film.id)).toMatchObject({ overseas: 'later', holding: true, held: P(g).held });
  });
});
