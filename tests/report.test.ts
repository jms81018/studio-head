import { describe, expect, it } from 'vitest';
import { absWeek, advanceWeek, contextFor, defaultBalance, gameContext, greenlight, playContext, setReport, simplePlan, startGame, type Game, type Incident, type Production } from '../engine';
import { loadBase } from './helpers';

const res = await loadBase(), ctx = contextFor(res, defaultBalance);
let g: Game = startGame(ctx, 'base:studio.silver_harbor', 1985, 'report');
g = greenlight(ctx, g, simplePlan(playContext(ctx, g.play), g.play)!).game;
const film = () => g.play.slate[0]!;
const c = () => playContext(gameContext(ctx, g.world), g.play);
const before = setReport(c(), g.play, film());
while (absWeek(g.play.date) < film().schedule.shootStart + 2) g = advanceWeek(gameContext(ctx, g.world), g).game;
const week = absWeek(g.play.date);
const inc = (kind: Incident['kind'], over: Partial<Incident> = {}): Incident => ({ id: kind, kind, week, people: [], defaultChoice: 'x', choice: 'x', ...over });
const report = (incidents: Incident[], over: Partial<Production> = {}) => setReport(c(), g.play, { ...film(), incidents, ...over })!;

describe('the production report', () => {
  it('runs only while the film is shooting, and changes nothing', () => {
    expect(before).toBeUndefined();
    const was = JSON.stringify(g.play);
    expect(report([]).day).toBe(15);
    expect(setReport(c(), { ...g.play, date: film().release }, film())).toBeUndefined();
    expect(JSON.stringify(g.play)).toBe(was);
  });

  it('the mood follows what has happened, not what is coming', () => {
    expect(report([]).mood).toBe('businesslike');
    expect(report([inc('dailies')]).mood).toBe('easy');
    expect(report([inc('clash')]).mood).toBe('tense');
    expect(report([inc('clash'), inc('walkout')]).mood).toBe('poisonous');
    expect(report([inc('clash', { week: week + 1 })]).mood).toBe('businesslike');
  });

  it('counts the days lost and the money over', () => {
    const calm = report([]), late = report([inc('overrun', { weeks: 2 })], { schedule: { ...film().schedule, wrap: film().schedule.wrap + 2 }, contingency: { held: film().contingency!.held, used: 1e6 } });
    expect(calm.behind).toBe(0);
    expect(calm.spent).toBe(calm.planned + film().contingency!.used);
    expect(late.behind).toBe(10);
    expect(late.days).toBe(calm.days + 10);
  });

  it('never says the same thing twice in a shoot', () => {
    const seen = new Set<string>(), { shootStart, wrap } = film().schedule;
    for (let w = shootStart; w < wrap; w++) seen.add(setReport(c(), { ...g.play, date: { year: Math.floor(w / 52), week: (w % 52) + 1 } }, { ...film(), incidents: [] })!.quote);
    expect(seen.size).toBe(wrap - shootStart);
    expect(wrap - shootStart).toBeLessThanOrEqual(14);
  });
});
