/**
 * Step 8c: the hype meter, trailer timing, press tours and changing the campaign after greenlight.
 * A normal campaign (standard trailer, no tour) must reproduce the old numbers exactly.
 */
import { describe, expect, it } from 'vitest';
import {
  absWeek, advanceWeek, campaignOf, changeCampaign, defaultBalance, fromAbsWeek, gameContext, greenlight, hypeMeter, hypeMultiplier, playContext, pressTour,
  readSaveFile, Rng, simplePlan, startGame, toSaveFile, trackingFor, trailerPoints, type FilmChoices, type Game, type SimContext,
} from '../engine';
import { loadBase } from './helpers';

const { db, currencyYears } = await loadBase();
const withHype = (enabled: boolean): SimContext => ({ cfg: { ...defaultBalance, hype: { ...defaultBalance.hype, enabled } }, db, currencyYears });
const on = withHype(true), off = withHype(false);
const ctxOf = (b: SimContext, g: Game) => playContext(gameContext(b, g.world), g.play);
const start = (b: SimContext, seed = 'camp') => startGame(b, 'base:studio.ninth_circle', 1985, seed);
function film(b: SimContext, seed = 'camp', extra: Partial<FilmChoices> = {}) {
  const g = start(b, seed);
  return greenlight(b, g, { ...simplePlan(ctxOf(b, g), g.play)!, ...extra });
}
const get = (g: Game, id: string) => g.play.slate.find((p) => p.id === id)!;
function until(b: SimContext, g: Game, week: number) {
  while (absWeek(g.play.date) < week) g = advanceWeek(b, g).game;
  return g;
}

describe('a normal campaign changes nothing', () => {
  it('is a multiplier of exactly 1', () => expect(hypeMultiplier(on, 0)).toBe(1));
  it('gives the same film, cash and history with hype on and off', () => {
    const run = (b: SimContext) => {
      const { game, production } = film(b);
      return until(b, game, absWeek(production.release) + 6);
    };
    const a = run(on), z = run(off);
    expect(a.play.cash).toBe(z.play.cash);
    expect(a.play.slate[0]!.result!.boxOffice.domestic).toBe(z.play.slate[0]!.result!.boxOffice.domestic);
    expect(a.play.statChanges).toEqual(z.play.statChanges);
    expect(a.play.bookings).toEqual(z.play.bookings);
    expect(a.world.films).toEqual(z.world.films);
    expect(a.play.slate[0]!.campaign!.swing).toBe(0);
  });
});

describe('the trailer', () => {
  it('early rewards a strong film and exposes a weak one; late does the opposite; blind it costs a little', () => {
    const par = on.cfg.hype.trailer.par;
    expect(trailerPoints(on, 'standard', 95)).toBe(0);
    expect(trailerPoints(on, 'early', 90)).toBeGreaterThan(0);
    expect(trailerPoints(on, 'early', 45)).toBeLessThan(0);
    expect(trailerPoints(on, 'late', 45)).toBeGreaterThan(0);
    expect(trailerPoints(on, 'late', 90)).toBeLessThan(0);
    expect(trailerPoints(on, 'early', par)).toBeLessThan(0);
    expect(trailerPoints(on, 'late', par)).toBeLessThan(0);
  });
  it('runs on its week and moves the opening by its points', () => {
    const { game, production } = film(on, 'camp', { trailer: 'early' });
    const r = absWeek(production.release);
    const before = until(on, game, r - 13);
    expect(campaignOf(get(before, production.id)).trailerRan).toBeUndefined();
    const g = until(on, before, r);
    const p = get(g, production.id);
    expect(p.campaign!.trailerRan).toBe(r - 12);
    const plain = film(on);
    const z = get(until(on, plain.game, r), plain.production.id);
    expect(p.result!.boxOffice.openingWeekend / z.result!.boxOffice.openingWeekend).toBeCloseTo(hypeMultiplier(on, p.campaign!.swing), 4);
  });
});

describe('press tours', () => {
  const actors = Object.values(db.actors);
  it('charisma sells and dull people do not; leaks can hurt or help', () => {
    const tour = (charisma: number, leakRisk: number, ego: number) => {
      const a = { ...actors[0]!, stats: { ...actors[0]!.stats, charisma }, hidden: { ...actors[0]!.hidden, leakRisk, ego } };
      return Array.from({ length: 400 }, (_, i) => pressTour(on, a, true, { year: a.birthYear + 35, week: 1 }, new Rng(`t${i}`)));
    };
    const mean = (x: { points: number }[]) => x.reduce((s, t) => s + t.points, 0) / x.length;
    expect(mean(tour(95, 10, 10))).toBeGreaterThan(mean(tour(40, 10, 10)) + 3);
    const loose = tour(70, 95, 10).map((t) => t.outcome);
    expect(loose).toContain('spoilGood');
    expect(loose).toContain('spoilBad');
    // Hidden stats floor at 1, so a scene is possible but very rare.
    expect(tour(70, 0, 0).filter((t) => t.outcome.startsWith('spoil') || t.outcome === 'ego').length).toBeLessThan(12);
  });
  it('is paid when it starts, shows in the film\'s costs and in the ledger', () => {
    const a = film(on);
    const id = a.production.cast[0]!.personId;
    const r = absWeek(a.production.release);
    const g = until(on, changeCampaign(on, a.game, a.production.id, { tour: [id] }), r);
    const z = until(on, a.game, r);
    const p = get(g, a.production.id), q = get(z, a.production.id);
    if (p.campaign!.lines.some((l) => l.text.includes('couldn\'t tour'))) return expect(p.campaign!.tourSpent).toBe(0);
    const spent = p.campaign!.tourSpent;
    expect(spent).toBeGreaterThan(0);
    expect(z.play.cash - g.play.cash).toBeCloseTo(spent, 0);
    expect(p.result!.costs.marketing - q.result!.costs.marketing).toBe(spent);
    const led = (x: Game) => x.play.ledger.reduce((s, l) => s + l.marketing, 0);
    expect(led(g) - led(z)).toBeCloseTo(spent, 0);
  });
  it('rejects people who are not in the film', () => {
    const a = film(on);
    expect(() => changeCampaign(on, a.game, a.production.id, { tour: ['base:actor.nobody'] })).toThrow();
  });
});

describe('changing the plan after greenlight', () => {
  it('before the campaign starts, spend and date move freely', () => {
    const a = film(on);
    const r = absWeek(a.production.release);
    const g = changeCampaign(on, a.game, a.production.id, { marketing: 1_000_000, release: fromAbsWeek(r + 4) });
    const p = get(g, a.production.id);
    expect(absWeek(p.release)).toBe(r + 4);
    expect(p.marketingWaste).toBeUndefined();
    expect(g.play.cash).toBe(a.game.play.cash);
    const flow = g.play.flows.find((f) => f.kind === 'marketing' && f.filmId === p.id)!;
    expect(flow.amount).toBe(-1_000_000);
    expect(flow.week).toBe(r + 4 - on.cfg.studioSim.marketingWeeksBefore);
    // The original game is untouched.
    expect(absWeek(get(a.game, p.id).release)).toBe(r);
  });
  it('once it has started: no refunds, extra is due now, and a new date wastes part of it', () => {
    const a = film(on);
    const r = absWeek(a.production.release);
    const g = until(on, a.game, r - on.cfg.studioSim.marketingWeeksBefore);
    const p = get(g, a.production.id);
    expect(() => changeCampaign(on, g, p.id, { marketing: 0 })).toThrow(/already spent/);
    const more = changeCampaign(on, g, p.id, { marketing: p.marketing + 500_000 });
    expect(g.play.cash - more.play.cash).toBe(500_000);
    const moved = changeCampaign(on, g, p.id, { release: fromAbsWeek(r + 5) });
    expect(get(moved, p.id).marketingWaste).toBe(Math.round(on.cfg.production.post.late.campaignLostShare * p.marketing));
    const late = until(on, g, r - 2);
    expect(() => changeCampaign(on, late, p.id, { release: fromAbsWeek(r + 5) })).toThrow(/Too late/);
  });
  it('can\'t open before the film is finished, or change a trailer that ran', () => {
    const a = film(on, 'camp', { trailer: 'early' });
    expect(() => changeCampaign(on, a.game, a.production.id, { release: fromAbsWeek(a.production.schedule.ready - 1) })).toThrow(/finished/);
    const g = until(on, a.game, absWeek(a.production.release) - 11);
    expect(() => changeCampaign(on, g, a.production.id, { trailer: 'late' })).toThrow(/already run/);
  });
});

describe('the hype meter', () => {
  it('keeps one reading a week in range, builds toward the opening, and survives a save', () => {
    const a = film(on, 'camp', { trailer: 'early' });
    const r = absWeek(a.production.release);
    const g = until(on, a.game, r - 1);
    const p = get(g, a.production.id);
    expect(p.campaign!.history).toHaveLength(r - absWeek(p.greenlit));
    expect(p.campaign!.history.every((v) => v >= 0 && v <= 100)).toBe(true);
    expect(p.campaign!.history.at(-1)!).toBeGreaterThan(p.campaign!.history[0]!);
    expect(p.campaign!.history.at(-1)).toBe(hypeMeter(ctxOf(on, g), g.play, p));
    const back = readSaveFile(toSaveFile(g.play, [], '', 'test', g.world), []);
    expect(JSON.stringify(back)).toContain('"trailerRan"');
  });
  it('tracking counts the trailer and the tour', () => {
    const a = film(on);
    const c = ctxOf(on, a.game), p = get(a.game, a.production.id);
    const hot = { ...p, campaign: { ...p.campaign!, swing: 10 } };
    expect(trackingFor(c, a.game.play, hot).opening / trackingFor(c, a.game.play, p).opening).toBeCloseTo(hypeMultiplier(on, 10), 4);
  });
});
