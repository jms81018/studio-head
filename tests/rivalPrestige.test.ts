import { describe, expect, it } from 'vitest';
import { advanceWeek, contextFor, defaultBalance, gameContext, rivalSlate, startGame, playContext, type Game } from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const ctxWith = (over: Partial<typeof defaultBalance.boxOffice.rivalPrestige>) => contextFor({ ...res, db: { ...res.db } }, { ...defaultBalance, boxOffice: { ...defaultBalance.boxOffice, rivalPrestige: { ...defaultBalance.boxOffice.rivalPrestige, ...over } } });
const start = (ctx: ReturnType<typeof ctxWith>) => startGame(ctx, 'base:studio.silver_harbor', 1985, 'prestige');
const slate = (ctx: ReturnType<typeof ctxWith>) => { const g = start(ctx); return rivalSlate(playContext(gameContext(ctx, g.world), g.play), g.play, 1987); };

describe('rivals’ prestige films', () => {
  it('are on, at the strength that was measured', () => expect(defaultBalance.boxOffice.rivalPrestige).toMatchObject({ enabled: true, people: true, chance: 0.05 }));

  it('are a few a year, and only their reviews differ', () => {
    const [a, b] = [slate(ctxWith({ enabled: false })), slate(ctxWith({ enabled: true, chance: 0.05 }))];
    expect(b.map((f) => ({ ...f.record, criticScore: 0 }))).toEqual(a.map((f) => ({ ...f.record, criticScore: 0 })));
    const admired = b.filter((f) => f.prestige);
    expect(admired.length).toBeGreaterThan(0);
    expect(admired.length).toBeLessThan(20);
    b.forEach((f, i) => (f.prestige ? expect(f.record.criticScore).toBeGreaterThanOrEqual(a[i]!.record.criticScore) : expect(f).toEqual(a[i])));
  });

  it('nearly all have a named director', () => {
    const ctx = ctxWith({ enabled: true, chance: 0.1 });
    let g: Game = start(ctx);
    for (let i = 0; i < 80; i++) g = advanceWeek(gameContext(ctx, g.world), g).game;
    const c = playContext(gameContext(ctx, g.world), g.play);
    const ids = new Set(rivalSlate(c, g.play, 1986).filter((f) => f.prestige && f.record.week <= 25).map((f) => f.record.id));
    const films = g.world.films.filter((f) => ids.has(f.id));
    expect(films.length).toBeGreaterThan(0);
    expect(films.filter((f) => f.credits.some((x) => x.role === 'director')).length / films.length).toBeGreaterThan(0.7);
  });
});
