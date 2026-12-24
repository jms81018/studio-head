import { describe, expect, it } from 'vitest';
import { advanceWeek, buyStake, contextFor, defaultBalance, gameContext, greenlight, greenlightCosts, greenlightProblems, partnerOffers, playContext, readSaveFile, shelveFilm, simplePlan, stakeOffers, startGame, toSaveFile, type Game } from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const make = (enabled: boolean) => contextFor(res, { ...defaultBalance, cofinance: { ...defaultBalance.cofinance, enabled } });
const on = make(true), off = make(false);
const s0 = startGame(on, 'base:studio.silver_harbor', 1985, 'share'), pc = playContext(on, s0.play), plan = simplePlan(pc, s0.play)!;
const alone = greenlightCosts(pc, s0.play, plan), offers = partnerOffers(pc, s0.play, plan, alone.total), half = offers.find((o) => o.share === 0.5) ?? offers[0]!;
const run = (ctx: typeof on, g: Game, stop: (g: Game) => boolean) => { for (let i = 0; i < 90 && !stop(g); i++) g = advanceWeek(gameContext(ctx, g.world), g).game; return g; };
const done = (g: Game) => g.play.films.length > 0;

describe('sharing a film', () => {
  it('off, or on and alone, is the same game', () => {
    expect(run(off, greenlight(off, s0, plan).game, done).play).toEqual(run(on, greenlight(on, s0, plan).game, done).play);
    expect(partnerOffers(off, s0.play, plan, alone.total)).toEqual([]);
    expect(stakeOffers(off, s0.play)).toEqual([]);
  });

  it('a partner pays now, and takes its share of the income and nothing else', () => {
    const c = { ...plan, partner: half }, g = greenlight(on, s0, c).game;
    expect(g.play.cash - (s0.play.cash - alone.upfront)).toBe(half.paid);
    const a = run(on, greenlight(on, s0, plan).game, done).play.films[0]!, b = run(on, g, done).play.films[0]!;
    expect(b).toMatchObject({ worldwide: a.worldwide, criticScore: a.criticScore, partner: half });
    expect(b.cost).toBe(a.cost - half.paid);
    expect((b.theatrical! + b.ancillary!) / (a.theatrical! + a.ancillary!)).toBeCloseTo(1 - half.share, 4);
    expect(b.profit).toBeCloseTo((a.profit + a.cost) * (1 - half.share) - a.cost + half.paid, -1);
  });

  it('holds partners to their terms, and pays them back if the film is shelved', () => {
    expect(greenlightProblems(on, s0.play, { ...plan, partner: { ...half, paid: half.paid + 1 } }).join()).toMatch(/terms have changed/);
    const g = greenlight(on, s0, { ...plan, partner: half }).game, plain = greenlight(on, s0, plan).game;
    expect(shelveFilm(on, g, g.play.slate[0]!.id).play.cash).toBeCloseTo(shelveFilm(on, plain, plain.play.slate[0]!.id).play.cash, 0);
  });
});

describe('buying into rivals’ films', () => {
  const first = run(on, s0, (g) => stakeOffers(playContext(on, g.play), g.play).length > 0), o = stakeOffers(playContext(on, first.play), first.play)[0]!;
  it('costs money now and pays as the film does, without touching anything else', () => {
    const g = buyStake(on, first, o.filmId);
    expect(first.play.cash - g.play.cash).toBe(o.price);
    expect(() => buyStake(on, g, o.filmId)).toThrow();
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(g.play, res.packs, '2026-01-01', 'x', g.world))), res.packs);
    expect(back.save.play.stakes).toEqual(g.play.stakes);
    let a = g, b = first;
    for (let i = 0; i < 70; i++) { a = advanceWeek(gameContext(on, a.world), a).game; b = advanceWeek(gameContext(on, b.world), b).game; }
    const s = a.play.stakes![0]!, rec = a.world.films.find((f) => f.id === o.filmId)!;
    expect(rec).toBeTruthy();
    expect(s.income).toBeGreaterThan(0);
    expect(a.play.cash - b.play.cash).toBeCloseTo(s.income! - s.paid, -1);
    expect(a.world.films).toEqual(b.world.films);
    expect(a.play.inbox.filter((m) => m.title.startsWith('Our share'))).toHaveLength(1);
  });
});
