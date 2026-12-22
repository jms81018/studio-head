import { expect, it } from 'vitest';
import { absWeek, advanceWeek, comingFrom, defaultBalance, filmToDate, gameContext, greenlight, industryYear, playContext, simplePlan, startGame, studioFilms, type Game } from '../engine';
import { loadBase } from './helpers';

it('the industry table counts only what films have taken so far, and shares add up', async () => {
  const res = await loadBase();
  const base = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears };
  let g: Game = startGame(base, 'base:studio.ninth_circle', 1985, 'industry');
  for (let i = 0; i < 60; i++) {
    const c = gameContext(base, g.world);
    if (i < 3) { const plan = simplePlan(playContext(c, g.play), g.play); if (plan) g = greenlight(c, g, plan).game; }
    g = advanceWeek(c, g).game;
  }
  const ctx = playContext(gameContext(base, g.world), g.play);
  for (const year of [1984, 1985, 1986]) {
    const rows = industryYear(ctx, g, year);
    expect(rows).toHaveLength(Object.keys(res.db.studios).length);
    expect(rows.map((r) => r.gross)).toEqual([...rows.map((r) => r.gross)].sort((a, b) => b - a));
    expect(rows.reduce((t, r) => t + r.share, 0)).toBeLessThanOrEqual(1.0001);
  }
  const now = absWeek(g.play.date);
  const fresh = g.world.films.filter((f) => absWeek({ year: f.year, week: f.week }) === now);
  expect(fresh.length).toBeGreaterThan(0);
  for (const f of fresh) {
    const t = filmToDate(ctx, g, f);
    // The week it opens, the table can't give its final total away.
    if (f.domestic > f.opening * 2) { expect(t.running).toBe(true); expect(t.domestic).toBeLessThan(f.domestic); }
  }
  const old = g.world.films.find((f) => f.year === 1984) ?? studioFilms(ctx, g, 'base:studio.silver_harbor').at(-1)!.film;
  expect(filmToDate(ctx, g, old)).toMatchObject({ domestic: old.domestic, running: false });
  const coming = comingFrom(ctx, g, 'base:studio.silver_harbor');
  expect(coming.length).toBeGreaterThan(0);
  expect(coming.every((f) => f.week > now && f.week <= now + 26)).toBe(true);
  expect(studioFilms(ctx, g, 'base:studio.ninth_circle').some((f) => f.film.source === 'player')).toBe(true);
}, 60000);
