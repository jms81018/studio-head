import { describe, expect, it } from 'vitest';
import {
  absWeek, actorOptions, advanceWeek, askingFee, buyOut, buyoutPrice, castRivals, contextFor, dealFee, dealWith, defaultBalance, draftPlan, gameContext, greenlight, greenlightCosts, holdDate, holdOf, ledgerProfit, marketFee, mostFilms,
  negotiate, openDeals, payout, playContext, readSaveFile, simplePlan, startGame, talkProblem, toSaveFile, type DealTerms, type Game,
} from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const off = contextFor(res, defaultBalance);
const on = contextFor(res, { ...defaultBalance, contracts: { ...defaultBalance.contracts, enabled: true } });
const g0 = startGame(on, 'base:studio.silver_harbor', 1985, 'deals');
const ctxOf = (g: Game, b = on) => playContext(gameContext(b, g.world), g.play);
const plan = simplePlan(ctxOf(g0), g0.play)!;
const LEAD = plan.cast[0]!.personId;
const terms = (over: Partial<DealTerms> = {}): DealTerms => ({ films: 3, years: 3, step: 0.1, fee: 0, ...over });
const sign = (g: Game, id: string, t = terms()): Game => ({ ...g, play: negotiate(ctxOf(g), g.play, id, { ...t, fee: askingFee(ctxOf(g), g.play, id, t) }).play });
const weeks = (g: Game, n: number) => { for (let i = 0; i < n; i++) g = advanceWeek(gameContext(on, g.world), g).game; return g; };

describe('talks', () => {
  it('are closed while contracts are off', () => {
    expect(defaultBalance.contracts.enabled).toBe(false);
    expect(() => negotiate(ctxOf(g0, off), g0.play, LEAD, terms({ fee: 1e7 }))).toThrow(/switched off/);
  });
  it('a fair offer signs, and the advance is paid', () => {
    const g = sign(g0, LEAD), d = dealWith(g.play, LEAD)!;
    expect(d).toMatchObject({ films: 3, used: 0, state: 'open' });
    expect(g0.play.cash - g.play.cash).toBe(d.advance);
    expect(ledgerProfit(g.play.ledger.at(-1)!)).toBe(-d.advance);
    expect(talkProblem(ctxOf(g), g.play, LEAD)).toMatch(/signed to us/);
  });
  it('say what is wrong, then run out', () => {
    const ctx = ctxOf(g0), ask = askingFee(ctx, g0.play, LEAD, terms());
    const one = negotiate(ctx, g0.play, LEAD, terms({ fee: ask * 0.9 }));
    expect(one.answer).toMatchObject({ says: 'price', ask });
    expect(negotiate(ctx, one.play, LEAD, terms({ films: 2, years: 6, fee: ask * 2 })).answer.says).toBe('years');
    let p = one.play, says = '';
    for (let i = 0; i < 3 && says !== 'gone'; i++) { const r = negotiate(ctx, p, LEAD, terms({ fee: ask * 0.9 })); p = r.play; says = r.answer.says; }
    expect(says).toBe('gone');
    expect(() => negotiate(ctx, p, LEAD, terms({ fee: ask * 2 }))).toThrow(/won’t talk/);
    expect(p.cash).toBe(g0.play.cash);
  });
  it('stars promise fewer films', () => {
    const ctx = ctxOf(g0), star = Object.values(res.db.actors).find((a) => mostFilms(ctx, g0.play, a.id) === defaultBalance.contracts.starFilms)!;
    expect(negotiate(ctx, g0.play, star.id, terms({ films: 5, years: 5, fee: 1e9 })).answer.says).toBe('films');
  });
});

describe('a deal', () => {
  const signed = sign(g0, LEAD);
  it('sets the price of the film, less what was paid at signing', () => {
    const ctx = ctxOf(signed), d = dealWith(signed.play, LEAD)!;
    const [a, b] = [greenlightCosts(ctxOf(g0), g0.play, plan), greenlightCosts(ctx, signed.play, plan)];
    expect(b.fees - a.fees).toBeCloseTo((dealFee(d) - marketFee(ctx, LEAD, g0.play.date)) * defaultBalance.salary.roleShare[plan.cast[0]!.role], -1);
    expect(b.fees + b.production + b.script - b.upfront).toBe(d.advance);
    const { game, production } = greenlight(gameContext(on, signed.world), signed, plan);
    expect(production.dealFees).toEqual({ [LEAD]: dealFee(d) });
    expect(dealWith(game.play, LEAD)).toMatchObject({ used: 1, advance: 0 });
    // The books and the film's own account agree once it has opened.
    const film = weeks(game, 90).play.films.find((f) => f.id === production.id)!;
    expect(film.costs!.fees).toBeCloseTo(b.fees, -1);
  });
  it('costs half of what was never made when it runs out, and buying out costs a little less', () => {
    const d = dealWith(signed.play, LEAD)!, due = payout(ctxOf(signed), d);
    expect(buyoutPrice(ctxOf(signed), d)).toBeLessThan(due);
    expect(signed.play.cash - buyOut(ctxOf(signed), signed.play, d.id).cash).toBe(buyoutPrice(ctxOf(signed), d));
    const end = weeks(signed, 3 * 52);
    expect(openDeals(end.play)).toEqual([]);
    expect(end.play.deals![0]).toMatchObject({ state: 'ended', paidOut: due });
    const memos = end.play.inbox.filter((i) => i.kind === 'deal');
    expect(memos.map((m) => m.title).join()).toMatch(/deal is over/);
  }, 60000);
  it('holds a date rivals can’t book across, and never against us', () => {
    const now = absWeek(signed.play.date);
    const play = holdDate(ctxOf(signed), signed.play, LEAD, now + 1), g = { ...signed, play };
    for (let w = now + 1; w < now + 6; w++) expect(castRivals(ctxOf(g), play, w).filter((b) => b.personId === LEAD && b.role === 'lead')).toEqual([]);
    expect(actorOptions(ctxOf(g), play, draftPlan(play, plan.pitch, plan.budget)).find((o) => o.actor.id === LEAD)!.busy).toBeUndefined();
    const { game } = greenlight(gameContext(on, g.world), g, plan);
    expect(holdOf(game.play, LEAD)).toBeUndefined();
    expect(() => holdDate(ctxOf(g), play, LEAD, now + 60)).toThrow(/weeks ahead/);
  });
  it('survives saving', () => {
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(signed.play, res.packs, 't', 'l', signed.world))), res.packs).save;
    expect(back.play!.deals).toEqual(signed.play.deals);
  });
});
