import { describe, expect, it } from 'vitest';
import {
  absWeek, advanceWeek, boardProfit, contextFor, defaultBalance, gameContext, ledgerProfit, makePilot, playContext, readSaveFile, regularOptions, showConcepts,
  showrunners, startGame, toSaveFile, type Game,
} from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const ctxWith = (rerunsWhenSold: boolean) => contextFor(res, { ...defaultBalance, board: { ...defaultBalance.board, rerunsWhenSold }, tv: { ...defaultBalance.tv, rivals: { ...defaultBalance.tv.rivals, enabled: false } } });
const off = ctxWith(false), on = ctxWith(true);

/** A studio whose only show ends its run this week, with enough episodes made for reruns. */
function aboutToSell(): Game {
  let g = startGame(off, 'base:studio.sable_finch', 1985, 'reruns');
  const c = playContext(gameContext(off, g.world), g.play), concept = showConcepts(c, g.play)[0]!;
  g = { ...g, play: makePilot(c, g.play, { concept, networkId: 'base:network.goldcrown', runnerId: showrunners(c, g.play)[0]!.person.id, regulars: regularOptions(c, g.play, concept.genre).slice(0, 3).map((o) => o.actor.id), scale: 1 }) };
  const s = g.play.tv!.shows[0]!, season = { n: 1, order: 3, start: absWeek(g.play.date) + 1, fee: 9e5, cost: 1e6, quality: 70, slot: 0, level: [], income: 0 };
  return { ...g, play: { ...g.play, tv: { ...g.play.tv!, shows: [{ ...s, state: 'air', made: 107, sold: 0, ending: true, networkId: 'base:network.nightlight', seasons: [season] }] } } };
}
const run = (g: Game, ctx: typeof off, weeks: number) => { for (let i = 0; i < weeks; i++) g = advanceWeek(gameContext(ctx, g.world), g).game; return g; };

describe('the board and rerun money', () => {
  it('is off until approved', () => expect(defaultBalance.board.rerunsWhenSold).toBe(false));

  it('moves the sale to the year it was made, never the cash, and counts every dollar once', () => {
    const g0 = aboutToSell(), a = run(g0, off, 40), b = run(g0, on, 40);
    expect(b.play.tv!.shows[0]!.sold).toBeGreaterThan(0);
    expect(b.play.cash).toBe(a.play.cash);
    expect(b.play.ledger.map(ledgerProfit)).toEqual(a.play.ledger.map(ledgerProfit));
    expect(a.play.ledger.every((l) => l.rerunsAhead === undefined && boardProfit(l) === ledgerProfit(l))).toBe(true);
    const ahead = (g: Game) => g.play.ledger.reduce((t, l) => t + (l.rerunsAhead ?? 0), 0);
    const owed = (g: Game) => g.play.tv!.flows.filter((f) => f.ahead).reduce((t, f) => t + f.amount, 0);
    expect(owed(b)).toBeGreaterThan(0);
    expect(ahead(b)).toBe(owed(b));
    const done = run({ ...b, play: { ...b.play, cash: b.play.cash + 1e9 } }, on, 52 * 5 + 10);
    if (!done.play.over) { expect(owed(done)).toBe(0); expect(ahead(done)).toBe(0); }
    expect(ahead(done)).toBe(owed(done));
  });

  it('leaves money sold before it was switched on alone', () => {
    const mid = run(aboutToSell(), off, 30), later = run(mid, on, 40);
    expect(later.play.tv!.flows.some((f) => f.ahead)).toBe(false);
    expect(later.play.ledger.every((l) => l.rerunsAhead === undefined)).toBe(true);
  });

  it('survives a save', () => {
    const g = run(aboutToSell(), on, 30);
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(g.play, res.packs, 't', 'l', g.world))), res.packs).save.play;
    expect(back.ledger).toEqual(g.play.ledger);
    expect(back.tv!.flows).toEqual(g.play.tv!.flows);
  });
});
