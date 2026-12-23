/**
 * Live production, step 1: per-film schedules, bookings by stage, the studio caps, and scripts
 * bought and held in development. Timing only: a film's costs and result don't change.
 */
import { describe, expect, it } from 'vitest';
import {
  absWeek, advanceWeek, buyProblems, buyScript, defaultBalance, developmentCap, filmCap, filmsInProgress, gameContext, generatePitch,
  greenlight, greenlightCosts, greenlightProblems, playContext, plannedWeeks, readSaveFile, Rng, scheduleFor, simplePlan, startGame,
  type Game, type SimContext,
} from '../engine';
import { loadBase } from './helpers';

const { db, currencyYears } = await loadBase();
// The old (unfocused) desk, so the seeded slates stay the ones these tests were written for.
const packBase: SimContext = { cfg: { ...defaultBalance, scriptSupply: { ...defaultBalance.scriptSupply, focusEnabled: false } }, db, currencyYears };
const ctxOf = (g: Game) => playContext(gameContext(packBase, g.world), g.play);
const MID = 'base:studio.ninth_circle';
const INDIE = Object.values(db.studios).find((s) => s.tier === 'indie')!.id;

describe('schedules', () => {
  it('lengths follow genre and scope, within the limits', () => {
    const c = defaultBalance.production;
    const g = (slug: string, scope = 1) => plannedWeeks(packBase, { genre: `base:genre.${slug}`, scope });
    expect(g('action').shoot).toBeGreaterThan(g('horror').shoot);
    expect(g('animation').post).toBeGreaterThan(g('comedy').post);
    expect(g('action', 2.5).shoot).toBeGreaterThan(g('action', 0.5).shoot);
    for (const slug of ['action', 'comedy', 'drama', 'horror', 'scifi', 'fantasy', 'thriller', 'romance', 'animation']) {
      for (const scope of [0.4, 1, 2.5]) {
        const w = g(slug, scope);
        expect(w.shoot).toBeGreaterThanOrEqual(c.shootMin);
        expect(w.shoot).toBeLessThanOrEqual(c.shootMax);
        expect(w.post).toBeGreaterThanOrEqual(c.postMin);
        expect(w.post).toBeLessThanOrEqual(c.postMax);
      }
    }
  });

  it('the average lead time to the earliest release stays about what it was (26 weeks)', () => {
    const rng = new Rng('lead');
    const game = startGame(packBase, MID, 1985, 'lead');
    const ctx = ctxOf(game);
    let total = 0;
    const n = 3000;
    for (let i = 0; i < n; i++) {
      const p = generatePitch(ctx, rng);
      total += scheduleFor(ctx, p.script, 0).ready;
    }
    const mean = total / n;
    expect(mean).toBeGreaterThan(25);
    expect(mean).toBeLessThan(27);
  });
});

describe('bookings by stage', () => {
  it('books actors to the wrap (at least personBusyWeeks), small parts for a few weeks, and the director to the end of post', () => {
    const g0 = startGame(packBase, MID, 1985, 'book');
    const plan = simplePlan(ctxOf(g0), g0.play)!;
    const { game, production } = greenlight(packBase, g0, plan);
    const mine = game.play.bookings.filter((b) => b.filmId === production.id);
    expect(mine.find((b) => b.role === 'director')!.to).toBe(production.schedule.ready);
    for (const b of mine.filter((x) => x.role !== 'director')) {
      const wrap = Math.max(production.schedule.wrap, absWeek(production.greenlit) + defaultBalance.studioSim.personBusyWeeks);
      const short = b.role === 'ensemble' || b.role === 'cameo' ? defaultBalance.casting.shortBookingWeeks[b.role] : undefined;
      expect(b.to).toBe(short === undefined ? wrap : Math.min(wrap, b.from + short));
    }
    expect(production.schedule.shootStart).toBe(absWeek(game.play.date) + defaultBalance.pipeline.preProductionWeeks);
  });
});

/** Greenlight films with the simple bot until it stops. */
function fill(g: Game): Game {
  for (let i = 0; i < 10; i++) {
    const plan = simplePlan(ctxOf(g), { ...g.play, bookings: [], cash: 1e12 });
    if (!plan) break;
    g = greenlight(packBase, { ...g, play: { ...g.play, bookings: [], cash: 1e12 } }, plan).game;
    g = { ...g, play: { ...g.play, desk: { ...g.play.desk, offers: g.play.desk.offers.length ? g.play.desk.offers : startGame(packBase, g.play.studioId, 1985, `more${i}`).play.desk.offers } } };
  }
  return g;
}

describe('the studio caps', () => {
  it('an indie runs at most 3 films between greenlight and release, and a slot frees when a film opens', () => {
    let g = fill(startGame(packBase, INDIE, 1985, 'cap'));
    const ctx = ctxOf(g);
    expect(filmCap(ctx, db.studios[INDIE])).toBe(3);
    expect(filmsInProgress(g.play.slate)).toBe(3);
    expect(simplePlan(ctx, { ...g.play, bookings: [], cash: 1e12 })).toBeUndefined();
    const offer = g.play.desk.offers[0]!;
    const any = { ...g.play.slate[0]!, pitch: offer.pitch, release: { year: 1987, week: 30 } };
    expect(greenlightProblems(packBase, { ...g.play, bookings: [] }, { ...any, budget: offer.budgetNeeded } as never).join(' ')).toMatch(/limit/);
    // Play until the first film opens (dates can slip): its slot frees that very week.
    const opened = () => g.play.slate.filter((p) => p.result).length + g.play.films.length;
    for (let k = 0; !opened() && k < 80 && !g.play.over; k++) {
      expect(filmsInProgress(g.play.slate)).toBe(3);
      g = advanceWeek(gameContext(packBase, g.world), g).game;
    }
    expect(opened()).toBeGreaterThan(0);
    expect(filmsInProgress(g.play.slate)).toBe(3 - opened());
  });
});

describe('development', () => {
  it('a bought script is paid once: now, not again at greenlight, and the film still counts it', () => {
    const g0 = startGame(packBase, MID, 1985, 'dev');
    const plan = simplePlan(ctxOf(g0), g0.play)!;
    const id = plan.pitch.script.id;
    const before = greenlightCosts(ctxOf(g0), g0.play, plan);
    const bought = buyScript(packBase, g0, id);
    const price = g0.play.desk.offers.find((o) => o.pitch.script.id === id)!.price;
    expect(bought.play.cash).toBe(g0.play.cash - price);
    expect(bought.play.development.map((h) => h.pitch.script.id)).toEqual([id]);
    expect(bought.play.desk.offers.some((o) => o.pitch.script.id === id)).toBe(false);
    const after = greenlightCosts(ctxOf(bought), bought.play, plan);
    expect(after.scriptPaid).toBe(true);
    expect(after.upfront).toBe(before.upfront - price);
    expect(after.total).toBe(before.total);
    const { game, production } = greenlight(packBase, bought, plan);
    expect(production.costs.script).toBe(price);
    expect(game.play.development).toEqual([]);
    expect(game.play.cash).toBe(g0.play.cash - before.upfront);
  });

  it('holds at most the development cap', () => {
    let g = startGame(packBase, INDIE, 1985, 'devcap');
    const cap = developmentCap(ctxOf(g), db.studios[INDIE]);
    expect(cap).toBe(4);
    g = { ...g, play: { ...g.play, cash: 1e12 } };
    for (const o of g.play.desk.offers.slice(0, cap)) g = buyScript(packBase, g, o.pitch.script.id);
    const next = g.play.desk.offers[0];
    if (next) expect(buyProblems(packBase, g.play, next.pitch.script.id).join(' ')).toMatch(/limit/);
    expect(g.play.development.length).toBe(Math.min(cap, 4));
  });
});

describe('saves from before live production', () => {
  it('keep the old timing for films under way, and start with nothing in development', () => {
    const g0 = startGame(packBase, MID, 1985, 'mig');
    const plan = simplePlan(ctxOf(g0), g0.play)!;
    const { game } = greenlight(packBase, g0, plan);
    const old = JSON.parse(JSON.stringify({ format: 'studio-head-save', version: 3, savedAt: '2026-01-01', label: 'old', packs: [{ id: 'base', version: '0.2.0' }], play: game.play, world: game.world }));
    for (const p of old.play.slate) delete p.schedule;
    delete old.play.development;
    const { save } = readSaveFile(old, []);
    const p = save.play.slate[0]!;
    const g = absWeek(p.greenlit);
    expect(p.schedule).toEqual({ shootStart: g + 6, wrap: g + 20, ready: Math.max(g + 20, absWeek(p.release) - 4) });
    expect(save.play.development).toEqual([]);
  });
});
