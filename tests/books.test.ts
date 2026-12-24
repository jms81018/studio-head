import { describe, expect, it } from 'vitest';
import {
  absWeek, advanceWeek, BOOK_LINES, dueByFilm, defaultBalance, gameContext, greenlight, ledgerProfit, linesOf, moneyOwed, netOf, noteCash, pastGoalText,
  playContext, profitBy, simplePlan, startGame, weeklyBooks, WEEKS_KEPT, type Game, type PlaySave,
} from '../engine';
import { loadBase } from './helpers';

describe('the books', () => {
  it('explain every dollar of cash, week by week, and add up to the ledger', async () => {
    const res = await loadBase();
    const base = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears };
    let g: Game = startGame(base, 'base:studio.ninth_circle', 1985, 'books');
    for (let w = 0; w < 130; w++) {
      const c = gameContext(base, g.world);
      if (g.play.slate.filter((p) => !p.result).length < 3) {
        const plan = simplePlan(playContext(c, g.play), g.play);
        if (plan) g = greenlight(c, g, plan).game;
      }
      g = advanceWeek(c, g).game;
      const last = weeklyBooks(g.play, 1)[0];
      // Without the bank, nothing moves cash that isn't on a line.
      if (last && !g.play.finance) expect(last.bank).toBe(0);
    }
    const weeks = weeklyBooks(g.play, 60);
    expect(weeks).toHaveLength(60);
    expect(weeks[0]!.week).toBe(absWeek(g.play.date));
    const year = g.play.ledger.find((l) => l.year === 1986)!;
    expect(netOf(linesOf(year))).toBeCloseTo(ledgerProfit(year), 0);
    expect(dueByFilm(g.play, 'in').reduce((t, r) => t + r.total, 0)).toBeCloseTo(moneyOwed(g.play), 0);
    const total = g.play.films.reduce((t, f) => t + f.profit, 0);
    expect(profitBy(g.play, 'genre').reduce((t, r) => t + r.profit, 0)).toBeCloseTo(total, 0);
    expect(profitBy(g.play, 'director').reduce((t, r) => t + r.films, 0)).toBe(g.play.films.length);
    const past = g.play.board!.history[0]!;
    for (const goal of past.goals) expect(pastGoalText(playContext(base, g.play), res.db.studios[g.play.studioId]!, goal)).toBeTruthy();
  }, 60000);

  it('thin old weeks so 40 years stay small', () => {
    let play = { date: { year: 1985, week: 1 }, cash: 5e7, ledger: [], cashLog: [] } as unknown as PlaySave;
    for (let y = 0; y < 40; y++) for (let w = 1; w <= 52; w++) { play = { ...play, date: { year: 1985 + y, week: w } }; play.cashLog = noteCash(play); }
    expect(play.cashLog!.length).toBeLessThan(WEEKS_KEPT + 40 * 4 + 5);
    expect(play.cashLog![0]!.week).toBeLessThan(absWeek({ year: 1985, week: 14 }));
    expect(play.cashLog!.at(-1)!.totals).toHaveLength(BOOK_LINES.length - 2); // no television, so its two lines are left out
  });
});
