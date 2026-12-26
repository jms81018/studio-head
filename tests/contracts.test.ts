import { describe, expect, it } from 'vitest';
import {
  absWeek, replacePerson, replaceQuote, standIns, answerOfferFor, answerRaise, rivalDeal, actorOptions, advanceWeek, askingFee, buyOut, buyoutPrice, castRivals, contextFor, dealFee, dealWith, defaultBalance, draftPlan, gameContext, greenlight, greenlightCosts, holdDate, holdOf, ledgerProfit, marketFee, mostFilms,
  negotiate, openDeals, payout, playContext, readSaveFile, simplePlan, startGame, talkProblem, toSaveFile, type DealTerms, type Game,
} from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const rivalsOff = { ...defaultBalance.contracts, rivals: { ...defaultBalance.contracts.rivals, enabled: false } };
const off = contextFor(res, { ...defaultBalance, contracts: { ...rivalsOff, enabled: false } });
// The player's own deals by themselves; rivals' are tested further down.
const on = contextFor(res, { ...defaultBalance, contracts: rivalsOff });
const g0 = startGame(on, 'base:studio.silver_harbor', 1985, 'deals_f');
const ctxOf = (g: Game, b = on) => playContext(gameContext(b, g.world), g.play);
const plan = simplePlan(ctxOf(g0), g0.play)!;
const LEAD = plan.cast[0]!.personId;
const terms = (over: Partial<DealTerms> = {}): DealTerms => ({ films: 3, years: 3, step: 0.1, fee: 0, ...over });
const sign = (g: Game, id: string, t = terms()): Game => ({ ...g, play: negotiate(ctxOf(g), g.play, id, { ...t, fee: askingFee(ctxOf(g), g.play, id, t) }).play });
const weeks = (g: Game, n: number) => { for (let i = 0; i < n; i++) g = advanceWeek(gameContext(on, g.world), g).game; return g; };

describe('talks', () => {
  it('are on for everyone, and closed when a pack switches contracts off', () => {
    expect([defaultBalance.contracts.enabled, defaultBalance.contracts.rivals.enabled]).toEqual([true, true]);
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
  });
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

describe('rivals’ deals', () => {
  const cfg = { ...defaultBalance, contracts: { ...defaultBalance.contracts, enabled: true, rivals: { ...defaultBalance.contracts.rivals, enabled: true, poachChance: 1 } } };
  const full = contextFor(res, cfg);
  const g = startGame(full, 'base:studio.silver_harbor', 1985, 'deals');
  const ctx = playContext(gameContext(full, g.world), g.play);
  it('tie up the people studios keep using, and borrowing one costs more', () => {
    const d = g.play.rivalDeals!;
    expect(d.length).toBeGreaterThan(5);
    expect(new Set(d.map((x) => x.personId)).size).toBe(d.length);
    expect(d.some((x) => x.studioId === g.play.studioId)).toBe(false);
    const long = d.find((x) => res.db.actors[x.personId] && x.until > absWeek(g.play.date) + 60)!;
    const o = actorOptions(ctx, g.play, draftPlan(g.play, plan.pitch, plan.budget)).find((x) => x.actor.id === long.personId)!;
    expect(o.fees.lead / marketFee(ctx, long.personId, g.play.date)).toBeCloseTo(1 + cfg.contracts.rivals.loan, 3);
    expect(talkProblem(ctx, g.play, long.personId)).toMatch(/Signed to/);
  });
  it('a rival’s offer is matched, or they go when the deal ends and owe us nothing', () => {
    const free = Object.values(res.db.actors).find((a) => !talkProblem(ctx, g.play, a.id) && a.birthYear > 1945)!;
    const t = terms({ films: 2, years: 2 });
    let game: Game = { ...g, play: negotiate(ctx, g.play, free.id, { ...t, fee: askingFee(ctx, g.play, free.id, t) }).play };
    const step = (n: number) => { for (let i = 0; i < n; i++) game = advanceWeek(gameContext(full, game.world), game).game; };
    step(104 - cfg.contracts.rivals.poachWeeks);
    const d = dealWith(game.play, free.id)!;
    expect(d.offer).toBeDefined();
    const kept = answerOfferFor(playContext(gameContext(full, game.world), game.play), game.play, d.id, true);
    expect(dealWith(kept, free.id)).toMatchObject({ films: 2, used: 0, fee: d.offer!.fee });
    step(cfg.contracts.rivals.poachWeeks);
    expect(dealWith(game.play, free.id)).toBeUndefined();
    expect(game.play.deals!.find((x) => x.id === d.id)).toMatchObject({ paidOut: 0, goes: d.offer!.studioId });
    expect(rivalDeal(game.play, free.id)?.studioId).toBe(d.offer!.studioId);
  });
  it('refusing a raise is remembered at the next talks', () => {
    const s = sign(g0, LEAD), d = dealWith(s.play, LEAD)!;
    const asked = { ...s.play, deals: [{ ...d, request: { fee: d.fee * 1.5, by: 99999 } }] };
    expect(dealFee(dealWith(answerRaise(asked, d.id, true), LEAD)!)).toBe(Math.round(d.fee * 1.5));
    const no = answerRaise(asked, d.id, false);
    expect(dealFee(dealWith(no, LEAD)!)).toBe(d.fee);
    expect(askingFee(ctxOf(s), no, LEAD, terms())).toBeGreaterThan(askingFee(ctxOf(s), s.play, LEAD, terms()));
  });
});

describe('replacing someone on a film', () => {
  const start = greenlight(gameContext(on, g0.world), g0, plan);
  const film = (g: Game) => g.play.slate.find((p) => p.id === start.production.id)!;
  const swap = (g: Game, oldId: string) => {
    const o = standIns(ctxOf(g), g.play, film(g), oldId)[0]!;
    const newId = 'director' in o ? o.director.id : o.actor.id;
    return { newId, q: replaceQuote(ctxOf(g), g.play, film(g), oldId, newId), game: replacePerson(gameContext(on, g.world), g, film(g).id, oldId, newId) };
  };
  it('is closed while contracts are off', () => {
    expect(replaceQuote(ctxOf(start.game, off), start.game.play, film(start.game), LEAD).problems[0]).toMatch(/switched off/);
  });
  it('before the shoot costs part of the old fee and no scenes', () => {
    const s = swap(start.game, LEAD), p = film(s.game);
    expect(s.q).toMatchObject({ done: 0, reshoot: 0 });
    expect(start.game.play.cash - s.game.play.cash).toBe(s.q.due);
    expect(p.cast.some((c) => c.personId === LEAD)).toBe(false);
    expect(p.schedule.wrap).toBe(film(start.game).schedule.wrap + s.q.weeks);
    expect(s.game.play.bookings.some((b) => b.filmId === p.id && b.personId === LEAD && b.to > absWeek(s.game.play.date))).toBe(false);
    expect(s.game.play.bookings.some((b) => b.filmId === p.id && b.personId === s.newId)).toBe(true);
    expect(s.game.play.grudges).toContain(LEAD);
  });
  it('halfway through it means shooting again, and the film’s account agrees with the cash', () => {
    const sc = film(start.game).schedule;
    const mid = weeks(start.game, Math.round((sc.shootStart + sc.wrap) / 2) - absWeek(start.game.play.date));
    const s = swap(mid, LEAD);
    expect(s.q.done).toBeGreaterThan(0.2);
    expect(s.q.reshoot).toBeGreaterThan(0);
    const before = film(mid).costs, after = film(s.game).costs;
    expect(after.fees + after.production - before.fees - before.production).toBeCloseTo(s.q.due, -1);
    const done = weeks(s.game, 100).play.films.find((f) => f.id === start.production.id)!;
    expect(done.leadIds).toContain(s.newId);
    expect(done.costs!.fees + done.costs!.production).toBeGreaterThan(before.fees + before.production);
    const late = weeks(start.game, sc.wrap + 1 - absWeek(start.game.play.date));
    expect(replaceQuote(ctxOf(late), late.play, film(late), LEAD).problems.join()).toMatch(/too late/);
  });
  it('works for the director, and survives saving', () => {
    const s = swap(start.game, start.production.directorId);
    expect(film(s.game).directorId).toBe(s.newId);
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(s.game.play, res.packs, 't', 'l', s.game.world))), res.packs).save;
    expect(back.play.slate).toEqual(s.game.play.slate);
    expect(back.play.grudges).toEqual(s.game.play.grudges);
  });
});
