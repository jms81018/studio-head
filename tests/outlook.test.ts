import { describe, expect, it } from 'vitest';
import {
  advanceWeek, defaultBalance, expectedCost, gameContext, greenlight, openingStory, outlookFor, playContext, simplePlan, startGame, studioRevenue, type Game, type Outlook, type Production, type SimContext,
} from '../engine';
import { loadBase } from './helpers';

const { db, currencyYears } = await loadBase();
const packBase: SimContext = { cfg: defaultBalance, db, currencyYears };
const studios = Object.keys(db.studios);

/** Every film a simple bot greenlit in three years, with the outlook on the day and how it ended. */
function played(seed: number) {
  let g: Game = startGame(packBase, studios[seed % studios.length]!, 1985, `ol${seed}`);
  const seen = new Map<string, { p: Production; o: Outlook }>();
  while (g.play.date.year < 1988 && !g.play.over) {
    const base = gameContext(packBase, g.world);
    const ctx = playContext(base, g.play);
    const plan = simplePlan(ctx, g.play, 0.35);
    if (plan) { const r = greenlight(base, g, plan); g = r.game; seen.set(r.production.id, { p: r.production, o: outlookFor(ctx, g.play, r.production, expectedCost(r.production)) }); }
    g = advanceWeek(gameContext(packBase, g.world), g).game;
  }
  return [...seen.values()].flatMap(({ p, o }) => { const f = g.play.films.find((x) => x.id === p.id); return f ? [{ o, f }] : []; });
}
const films = Array.from({ length: 24 }, (_, i) => played(i)).flat();
const share = (fits: (x: (typeof films)[number]) => boolean) => films.filter(fits).length / films.length;

describe('the outlook', () => {
  it('holds up against films as they turned out', () => {
    expect(films.length).toBeGreaterThan(200);
    const inside = share(({ o, f }) => f.worldwide >= o.gross.low && f.worldwide <= o.gross.high);
    expect(inside).toBeGreaterThan(0.72); expect(inside).toBeLessThan(0.88);
    expect(Math.abs(share(({ f }) => f.profit >= 0) - films.reduce((t, x) => t + x.o.chance, 0) / films.length)).toBeLessThan(0.08);
  });

  it('breaks even where revenue meets cost', () => {
    const { o } = films[0]!;
    expect(o.gross.low).toBeLessThan(o.gross.mid); expect(o.profit.mid).toBeLessThan(o.profit.high);
    // All-domestic and all-abroad bracket what a dollar of gross is worth.
    const worth = [studioRevenue(packBase, 1e8, 0, 1985).total / 1e8, studioRevenue(packBase, 0, 1e8, 1985).total / 1e8];
    expect(o.cost / o.breakEven).toBeGreaterThan(Math.min(...worth)); expect(o.cost / o.breakEven).toBeLessThan(Math.max(...worth));
  });

  it('knows nothing of the hidden script quality, and changes nothing', () => {
    const g = startGame(packBase, studios[1]!, 1985, 'hidden');
    const ctx = playContext(gameContext(packBase, g.world), g.play);
    const plan = simplePlan(ctx, g.play)!;
    const p = greenlight(packBase, g, plan).production;
    const before = JSON.stringify(g);
    const worse = { ...p, pitch: { ...p.pitch, script: { ...p.pitch.script, quality: 1 } } } as Production;
    expect(outlookFor(ctx, g.play, worse, 1e7)).toEqual(outlookFor(ctx, g.play, p, 1e7));
    expect(JSON.stringify(g)).toBe(before);
  });

  it('gives opening night a projection, a chairman and a word on the director', () => {
    let g = startGame(packBase, studios[1]!, 1985, 'night');
    const r = greenlight(packBase, g, simplePlan(playContext(gameContext(packBase, g.world), g.play), g.play)!);
    g = r.game;
    while (!g.play.slate.find((p) => p.id === r.production.id)?.result) g = advanceWeek(gameContext(packBase, g.world), g).game;
    const story = openingStory(gameContext(packBase, g.world), g, r.production.id)!;
    expect(story.outlook!.opening.low).toBe(story.outlook!.opening.high);
    expect(story.chairman).not.toMatch(/[{}]/); expect(story.chairman.length).toBeGreaterThan(10);
    expect(story.director!.critic).toBe(g.play.slate.find((p) => p.id === r.production.id)!.result!.criticScore);
  });
});
