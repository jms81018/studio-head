import { describe, expect, it } from 'vitest';
import { absWeek, advanceWeek, campaignQuote, changeCampaign, contextFor, defaultBalance, festivalOptions, fromAbsWeek, gameContext, greenlight, outlookFor, playContext, readSaveFile, simplePlan, startGame, toSaveFile, type Game, type SimContext } from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const make = (over: object = {}, standard?: number) => {
  const db = standard === undefined ? res.db : { ...res.db, festivals: Object.fromEntries(Object.entries(res.db.festivals).map(([k, f]) => [k, { ...f, standard }])) };
  return contextFor({ ...res, db }, { ...defaultBalance, patterns: { ...defaultBalance.patterns, enabled: true }, festivals: { ...defaultBalance.festivals, enabled: true, ...over } });
};
const on = make(), open = make({}, 0), shut = make({}, 100), sure = make({ field: -100 }, 0);
const ctxOf = (b: SimContext, g: Game) => playContext(gameContext(b, g.world), g.play);
function booked(b: SimContext): Game {
  const g = startGame(b, 'base:studio.silver_harbor', 1985, 'fest'), plan = simplePlan(ctxOf(b, g), g.play)!;
  // Late enough that a festival falls between the last day of post and the opening.
  return greenlight(gameContext(b, g.world), g, { ...plan, release: fromAbsWeek(absWeek(plan.release) + 30) }).game;
}
const until = (b: SimContext, g: Game, week: number) => { while (absWeek(g.play.date) < week) g = advanceWeek(gameContext(b, g.world), g).game; return g; };
const start = booked(on), film = start.play.slate[0]!, day = absWeek(film.release);
const P = (g: Game) => g.play.slate.find((p) => p.id === film.id)!;
const choice = festivalOptions(ctxOf(on, start), start.play, film).find((o) => !o.problem)!;
const enter = (b: SimContext) => changeCampaign(gameContext(b, start.world), start, film.id, { festival: choice.festival.id });

describe('festivals', () => {
  it('nobody entered: the money and the films are the same as with festivals off', () => {
    const off = contextFor(res, defaultBalance), a = until(on, start, day + 1), b = until(off, booked(off), day + 1);
    expect(a.play.cash).toBe(b.play.cash);
    expect(P(a).result).toEqual(P(b).result);
    expect(a.world.films).toEqual(b.world.films);
  });

  it('entering costs the fee, once, and counts as part of the film', () => {
    const g = enter(on);
    expect(start.play.cash - g.play.cash).toBe(choice.fee);
    expect(P(g).festival).toMatchObject({ state: 'entered', week: choice.week });
    expect(festivalOptions(ctxOf(on, g), g.play, P(g)).every((o) => o.problem)).toBe(true);
    expect(campaignQuote(ctxOf(on, g), g.play, P(g), { release: fromAbsWeek(choice.week) }).problems.join()).toMatch(/festival/);
  });

  it('picked: the reviews are out, they are the real ones, and they move the hype', () => {
    const g = until(open, enter(open), choice.week), p = P(g);
    expect(p.festival!.state).toBe('picked');
    expect(p.notices!.reviews.length).toBeGreaterThan(3);
    const line = p.campaign!.lines.find((l) => l.kind === 'festival')!;
    expect(Math.sign(line.points)).toBe(Math.sign(p.notices!.criticScore - open.cfg.festivals.par));
    expect(p.campaign!.swing).toBeCloseTo((P(until(on, start, choice.week)).campaign!.swing) + line.points, 1);
    const end = P(until(open, g, day)).result!;
    expect(end.criticScore).toBe(p.notices!.criticScore);
    expect(end.criticScore).toBe(P(until(on, start, day)).result!.criticScore);
    // Knowing the reviews narrows the forecast.
    const wide = outlookFor(ctxOf(open, g), g.play, { ...p, notices: undefined }, 1e7), known = outlookFor(ctxOf(open, g), g.play, p, 1e7);
    expect(known.gross.high / known.gross.low).toBeLessThan(wide.gross.high / wide.gross.low);
  });

  it('passed over: only the fee is lost', () => {
    const g = until(shut, enter(shut), day), plain = until(on, start, day);
    expect(P(g).festival!.state).toBe('passed');
    expect(P(g).notices).toBeUndefined();
    expect(P(g).result!.boxOffice).toEqual(P(plain).result!.boxOffice);
    expect(P(g).result!.costs.total - P(plain).result!.costs.total).toBe(choice.fee);
  });

  it('a prize is honor and a little talk, kept with the film', () => {
    const g = until(sure, enter(sure), day), p = P(g);
    expect(p.festival!.prize).toBe(true);
    let end = g;
    while (!end.play.films.some((f) => f.id === film.id)) end = until(sure, end, absWeek(end.play.date) + 1);
    expect(end.play.films.find((f) => f.id === film.id)!.prize).toContain(choice.festival.prize);
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(end.play, res.packs, '2026-01-01', 'x', end.world))), res.packs);
    expect(back.save.play.films.at(-1)!.prize).toContain(choice.festival.name);
  });

  it('rivals win too, as news only', () => {
    const g = until(on, start, absWeek({ year: 1986, week: 1 })), names = Object.values(res.db.festivals).map((f) => f.name);
    const lines = g.world.chronicle.weekly.filter((w) => names.some((n) => w.text.includes(n)));
    expect(lines.length).toBeGreaterThan(0);
  });
});
