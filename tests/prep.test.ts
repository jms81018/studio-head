import { describe, expect, it } from 'vitest';
import { absWeek, advanceWeek, contextFor, defaultBalance, earliestRelease, gameContext, greenlight, greenlightCosts, greenlightProblems, hasEffects, playContext, readSaveFile, simplePlan, startGame, toSaveFile, type FilmChoices, type Game, type Prep } from '../engine';
import { computeQuality } from '../engine/sim/quality';
import { Rng } from '../engine/rng/rng';
import { loadBase } from './helpers';

const res = await loadBase();
const make = (enabled: boolean) => contextFor(res, { ...defaultBalance, production: { ...defaultBalance.production, depth: { ...defaultBalance.production.depth, prep: { ...defaultBalance.production.depth.prep, enabled } } } });
const on = make(true), off = make(false);
const s0 = startGame(on, 'base:studio.silver_harbor', 1985, 'prep'), pc = playContext(on, s0.play), plan = simplePlan(pc, s0.play)!;
const all: Prep = { where: 'location', effects: 'real', rehearse: true };
const made = (ctx: typeof on, prep?: Prep, release = plan.release) => greenlight(ctx, s0, { ...plan, release, ...(prep ? { prep } : {}) });
const finish = (ctx: typeof on, g: Game) => { for (let i = 0; i < 80 && !g.play.films.length && !g.play.slate.some((p) => p.result); i++) g = advanceWeek(gameContext(ctx, g.world), g).game; return g; };
const late = { year: plan.release.year + 1, week: 20 };

describe('choices before the shoot', () => {
  it('off, or on and untouched, is the same film', () => {
    expect(finish(off, made(off).game).play).toEqual(finish(on, made(on).game).play);
    expect(made(off, all).production).toEqual(made(off).production);
  });

  it('cost money and time, and the film carries both', () => {
    const c: FilmChoices = { ...plan, prep: all, release: late }, costs = greenlightCosts(pc, s0.play, c), usual = greenlightCosts(pc, s0.play, plan);
    expect(costs.prep).toBeGreaterThan(0);
    expect(costs.upfront - usual.upfront).toBe(costs.prep);
    expect(absWeek(earliestRelease(pc, s0.play, plan.pitch.script, all)) - absWeek(earliestRelease(pc, s0.play, plan.pitch.script))).toBe(4);
    expect(greenlightProblems(on, s0.play, { ...c, release: earliestRelease(pc, s0.play, plan.pitch.script) }).join()).toMatch(/too soon/);
    const { game, production } = made(on, all, late);
    expect(production.budget).toBe(made(on).production.budget);
    expect(s0.play.cash - game.play.cash).toBe(costs.upfront);
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(game.play, res.packs, '2026-01-01', 'x', game.world))), res.packs);
    expect(back.save.play.slate[0]).toMatchObject({ prep: all, prepCost: costs.prep });
  });

  it('what is paid at greenlight is what the result says it cost', () => {
    const spent = (g: Game) => { const p = g.play.slate.find((x) => x.result)!; return p.result!.costs.production - (p.contingency!.used - p.contingency!.held); };
    const a = finish(on, made(on, all, late).game), p = a.play.slate.find((x) => x.result)!;
    expect(spent(a) - (p.replaceCost ?? 0)).toBe(p.budget + p.prepCost!);
  });

  it('location and rehearsal make better films on average, but only a little', () => {
    const film = (prep?: Prep) => { let s = 0; for (let i = 0; i < 1500; i++) s += computeQuality(pc, { script: plan.pitch.script, studioId: s0.play.studioId, directorId: plan.directorId, cast: plan.cast, budget: plan.budget, shootDate: s0.play.date, ...(prep ? { prep } : {}) }, new Rng(`q${i}`)).quality; return s / 1500; };
    const usual = film(), moved = [film({ where: 'location' }) - usual, film({ rehearse: true }) - usual];
    for (const m of moved) { expect(m).toBeGreaterThan(-0.2); expect(m).toBeLessThan(3); }
    expect(moved[0]).toBeGreaterThan(1.5);
  });

  it('only spectacle has effects to argue about', () => {
    expect(hasEffects(on, on.db.genres['base:genre.action']!)).toBe(true);
    expect(hasEffects(on, on.db.genres['base:genre.drama']!)).toBe(false);
  });
});
