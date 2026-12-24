import { describe, expect, it } from 'vitest';
import { absWeek, advanceWeek, contextFor, defaultBalance, gameContext, greenlight, openIncidents, playContext, simplePlan, simUntil, startGame, type Game, type InboxItem } from '../engine';
import { DEFAULT_OPTIONS, STOP_KINDS, stopSet } from '../ui/src/game/options';
import { loadBase } from './helpers';

const ctx = contextFor(await loadBase(), defaultBalance);
const book = (g: Game) => {
  for (let i = 0; i < 4; i++) { const b = gameContext(ctx, g.world), p = simplePlan(playContext(b, g.play), g.play); if (p && g.play.slate.filter((x) => !x.result).length < 4) g = greenlight(b, g, p).game; }
  return g;
};
const start = (seed: string) => book(startGame(ctx, 'base:studio.silver_harbor', 1985, seed));

describe('sim until something needs me', () => {
  it('can stop for every kind of item that asks for attention', () => {
    const asks = new Set<string>();
    for (const seed of ['a', 'b']) {
      let g = start(seed);
      for (let w = 0; w < 110 && !g.play.over; w++) { const r = advanceWeek(gameContext(ctx, g.world), g); g = w % 20 ? r.game : book(r.game); r.events.filter((e: InboxItem) => e.attention).forEach((e) => asks.add(e.kind)); }
    }
    expect(asks).toContain('production');
    const known = new Set<string>(STOP_KINDS.map((k) => k.kind));
    expect([...asks].filter((k) => !known.has(k))).toEqual([]);
  });

  it('stops for trouble on set by default, and leaves small trouble alone when told to', () => {
    const only = new Set(['production'] as const);
    const g = start('set'), r = simUntil(gameContext(ctx, g.world), g, 60, stopSet({ ...DEFAULT_OPTIONS, stops: { ...Object.fromEntries(STOP_KINDS.map((k) => [k.kind, k.kind === 'production'])) } }));
    expect(r.game.play.slate.some((p) => openIncidents(r.game.play, p).length > 0)).toBe(true);
    const later = simUntil(gameContext(ctx, g.world), g, 60, only, { leaveUnder: 1e12 });
    expect(later.weeks).toBeGreaterThan(r.weeks);
  });

  it('stops the asked number of weeks before an opening', () => {
    const g = start('soon'), r = simUntil(gameContext(ctx, g.world), g, 80, new Set(), { before: 2 });
    expect(r.reason).toMatch(/opens in 2 weeks/);
    expect(r.game.play.slate.some((p) => absWeek(p.release) - absWeek(r.game.play.date) === 2)).toBe(true);
  });
});
