import { describe, expect, it } from 'vitest';
import { absWeek, advanceWeek, campaignQuote, changeCampaign, contextFor, defaultBalance, fromAbsWeek, gameContext, greenlight, inCities, normalSpend, outlookFor, platformEffect, playContext, readSaveFile, simplePlan, startGame, toSaveFile, trackingFor, type Game, type SimContext } from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const on = contextFor(res, { ...defaultBalance, patterns: { ...defaultBalance.patterns, enabled: true } });
const off = contextFor(res, defaultBalance);
const ctxOf = (b: SimContext, g: Game) => playContext(gameContext(b, g.world), g.play);
/** One film, booked eight weeks later than it needs to be. */
function booked(b: SimContext): Game {
  const g = startGame(b, 'base:studio.silver_harbor', 1985, 'pattern'), c = ctxOf(b, g), plan = simplePlan(c, g.play)!;
  return greenlight(gameContext(b, g.world), g, { ...plan, release: fromAbsWeek(absWeek(plan.release) + 8) }).game;
}
const start = booked(on), film = start.play.slate[0]!, W = on.cfg.patterns.weeks;
const until = (b: SimContext, g: Game, week: number) => { while (absWeek(g.play.date) < week) g = advanceWeek(gameContext(b, g.world), g).game; return g; };
const P = (g: Game) => g.play.slate.find((p) => p.id === film.id)!;
const day = absWeek(film.release);
const cities = until(on, changeCampaign(on, start, film.id, { pattern: 'platform' }), day - W);

describe('how a film opens', () => {
  it('opened wide, a game is the same with patterns on as with them off', () => {
    const a = until(on, start, day + 3), b = until(off, booked(off), day + 3);
    expect(a.play).toEqual(b.play);
  });

  it('a platform release has its reviews weeks early and waits for a decision', () => {
    expect(P(until(on, changeCampaign(on, start, film.id, { pattern: 'platform' }), day - W - 1)).platform).toBeUndefined();
    const p = P(cities);
    expect(inCities(p)).toBe(true);
    expect(p.platform!.reviews.length).toBeGreaterThan(3);
    expect(cities.play.inbox.some((m) => m.attention && /first cities/.test(m.title))).toBe(true);
    const wide = until(on, changeCampaign(on, cities, film.id, { choice: 'wide' }), day);
    expect(P(wide).result).toMatchObject({ criticScore: p.platform!.criticScore, audienceScore: p.platform!.audienceScore });
    // The same film opened wide from the start got the same reviews.
    expect(P(until(on, start, day)).result!.criticScore).toBe(p.platform!.criticScore);
  });

  it('stopping keeps the rest of the campaign, and earns next to nothing', () => {
    const wide = until(on, changeCampaign(on, cities, film.id, { choice: 'wide' }), day), stop = until(on, changeCampaign(on, cities, film.id, { choice: 'stop' }), day);
    const saved = Math.round(film.marketing * (1 - on.cfg.patterns.upfront));
    expect(Math.abs(P(wide).marketing - P(stop).marketing - saved)).toBeLessThan(2);
    expect(Math.abs(stop.play.cash - wide.play.cash - saved)).toBeLessThan(2);
    expect(P(stop).result!.boxOffice.domestic).toBeLessThan(P(wide).result!.boxOffice.domestic * 0.15);
    expect(P(stop).result!.costs.marketing).toBeLessThan(P(wide).result!.costs.marketing);
  });

  it('left alone, the distribution desk decides', () => {
    const p = P(cities).platform!, q = (p.criticScore + p.audienceScore) / 2, a = on.cfg.patterns.auto, choice = q >= a.wide ? 'wide' : q >= a.small ? 'small' : 'stop';
    expect(P(until(on, cities, day)).result!.boxOffice).toEqual(P(until(on, changeCampaign(on, cities, film.id, { choice }), day)).result!.boxOffice);
  });

  it('pays for reviews, not for names or spectacle', () => {
    const e = (spectacle: number, star: number, q: number) => platformEffect(on, { spectacle }, star, q, q, 'wide').run;
    expect(e(0, 1, on.cfg.patterns.neutral)).toBe(1);
    expect(e(0, 1, 85)).toBeGreaterThan(1.1);
    expect(e(0, 1, 60)).toBeLessThan(0.95);
    expect(e(0, 1.6, 85)).toBeLessThan(e(0, 1, 85));
    expect(e(1, 1, 85)).toBeLessThan(e(0, 1, 85));
  });

  it('a limited release needs a quarter of the campaign and stays small', () => {
    const c = ctxOf(on, start), normal = normalSpend(c, film);
    const small = changeCampaign(on, start, film.id, { pattern: 'limited', marketing: Math.round(normal * on.cfg.patterns.limited.marketing) });
    const wide = changeCampaign(on, start, film.id, { marketing: normal });
    const a = until(on, small, day), b = until(on, wide, day);
    expect(P(a).result!.boxOffice.domestic / P(b).result!.boxOffice.domestic).toBeCloseTo(on.cfg.patterns.limited.run, 1);
    expect(trackingFor(ctxOf(on, small), small.play, P(small)).opening).toBeLessThan(trackingFor(ctxOf(on, wide), wide.play, P(wide)).opening * 0.1);
  });

  it('says when it is too late, and holds the date once it is playing', () => {
    const now = until(on, start, day - W);
    expect(campaignQuote(ctxOf(on, now), now.play, P(now), { pattern: 'platform' }).problems[0]).toMatch(/pick a later one/);
    expect(campaignQuote(ctxOf(on, cities), cities.play, P(cities), { release: fromAbsWeek(day + 6) }).problems.join()).toMatch(/already playing/);
    expect(campaignQuote(ctxOf(on, start), start.play, film, { choice: 'stop' }).problems.join()).toMatch(/isn't playing/);
    expect(campaignQuote(ctxOf(off, start), start.play, film, { pattern: 'limited' }).problems.join()).toMatch(/open wide/);
  });

  it('the outlook knows the choice, and a save keeps it', () => {
    const c = ctxOf(on, cities), p = P(cities), look = (choice: 'wide' | 'stop') => outlookFor(c, cities.play, { ...p, platform: { ...p.platform!, choice } }, 1e8);
    expect(look('stop').gross.mid).toBeLessThan(look('wide').gross.mid * 0.2);
    const small = changeCampaign(on, cities, film.id, { choice: 'small' });
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(small.play, res.packs, '2026-01-01', 'x', small.world))), res.packs);
    expect(back.save.play.slate.find((p) => p.id === film.id)).toMatchObject({ pattern: 'platform', platform: { choice: 'small' } });
  });
});
