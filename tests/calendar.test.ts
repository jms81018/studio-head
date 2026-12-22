import { describe, expect, it } from 'vitest';
import { absWeek, commissionScript, defaultBalance, gameContext, greenlight, playContext, simplePlan, startGame, studioCalendar } from '../engine';
import { loadBase } from './helpers';

describe('the calendar', () => {
  it("lists a film's dates and the board's verdict in order, and nothing outside the window", async () => {
    const res = await loadBase();
    const base = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears };
    let g = startGame(base, 'base:studio.ninth_circle', 1985, 'calendar');
    const ctx = () => playContext(gameContext(base, g.world), g.play);
    const plan = simplePlan(ctx(), g.play)!;
    g = greenlight(gameContext(base, g.world), g, plan).game;
    const p = g.play.slate[0]!;
    const now = absWeek(g.play.date);
    const all = studioCalendar(ctx(), g.play, now, now + 104);
    const of = (k: string) => all.find((e) => e.kind === k && e.filmId === p.id)?.week;
    expect(of('shoot')).toBe(p.schedule.shootStart);
    expect(of('ready')).toBe(p.schedule.ready);
    expect(of('opening')).toBe(absWeek(p.release));
    expect(of('trailer')).toBe(absWeek(p.release) - defaultBalance.hype.trailer.weeksBefore.standard);
    expect(all.filter((e) => e.kind === 'board')).toHaveLength(2);
    expect(all.map((e) => e.week)).toEqual([...all.map((e) => e.week)].sort((a, b) => a - b));
    const month = studioCalendar(ctx(), g.play, now, now + 4);
    expect(month.every((e) => e.week >= now && e.week < now + 4)).toBe(true);
    g = commissionScript(gameContext(base, g.world), g, { genre: 'base:genre.horror', scope: 'small' });
    expect(studioCalendar(ctx(), g.play, now, now + 52).some((e) => e.kind === 'script')).toBe(true);
  });
});
