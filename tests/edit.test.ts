import { describe, expect, it } from 'vitest';
import { absWeek, advanceWeek, contextFor, cutEffect, defaultBalance, directorOptions, draftPlan, editFilm, editProblem, gameContext, greenlight, greenlightProblems, playContext, readSaveFile, simplePlan, startGame, toSaveFile, trimFor, type Game } from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const make = (enabled: boolean) => contextFor(res, { ...defaultBalance, production: { ...defaultBalance.production, depth: { ...defaultBalance.production.depth, edit: { ...defaultBalance.production.depth.edit, enabled } } } });
const on = make(true), off = make(false);
const start = (ctx: typeof on) => { const s = startGame(ctx, 'base:studio.silver_harbor', 1985, 'edit'), plan = simplePlan(playContext(ctx, s.play), s.play)!; return greenlight(ctx, s, { ...plan, content: { language: 3 } }).game; };
const until = (ctx: typeof on, g: Game, stop: (g: Game) => boolean) => { for (let i = 0; i < 90 && !stop(g); i++) g = advanceWeek(gameContext(ctx, g.world), g).game; return g; };
const film = (g: Game) => g.play.slate[0]!;
const screened = until(on, start(on), (g) => !editProblem(on, film(g), absWeek(g.play.date))), id = film(screened).id;
const open = (g: Game) => film(until(on, g, (x) => !!film(x).result)).result!;
const usual = open(screened);

describe('the edit', () => {
  it('off, or on and left alone, is the same film', () => {
    const end = (ctx: typeof on) => until(ctx, start(ctx), (g) => !!film(g).result).play;
    expect(end(off)).toEqual(end(on));
    expect(() => editFilm(off, screened, id, { cut: 'studio' })).toThrow();
  });

  it('waits for the test screening, and locks before the opening', () => {
    expect(editProblem(on, film(start(on)), 0)).toMatch(/until the test screening/);
    expect(editProblem(on, film(screened), absWeek(film(screened).release))).toMatch(/locked/);
  });

  it('the studio’s cut trades critics for audiences, and the director', () => {
    const g = editFilm(on, screened, id, { cut: 'studio' }), r = open(g), who = film(g).directorId;
    expect(r.criticScore).toBeLessThan(usual.criticScore);
    expect(r.audienceScore).toBeGreaterThan(usual.audienceScore);
    const pc = playContext(on, g.play), plan = simplePlan(pc, g.play)!;
    expect(plan.directorId).not.toBe(who);
    expect(greenlightProblems(on, g.play, { ...plan, directorId: who }).join()).toMatch(/won’t work with us/);
    expect(directorOptions(pc, g.play, draftPlan(g.play, plan.pitch, plan.budget)).find((d) => d.director.id === who)?.busy).toBeTruthy();
    expect(film(editFilm(on, g, id, { cut: 'director' })).cut).toBe('studio');
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(g.play, res.packs, '2026-01-01', 'x', g.world))), res.packs);
    expect(back.save.play).toMatchObject({ sour: g.play.sour, slate: [{ cut: 'studio' }] });
  });

  it('the director’s cut follows their vision', () => {
    const e = cutEffect(on, film(screened), 'director'), r = open(editFilm(on, screened, id, { cut: 'director' }));
    expect(Math.abs(r.criticScore - usual.criticScore - e.critics)).toBeLessThanOrEqual(2);
    expect(editFilm(on, screened, id, { cut: 'director' }).play.sour).toBeUndefined();
  });

  it('cutting scenes wins a milder rating and costs a little quality', () => {
    const t = trimFor(on, film(screened))!, r = open(editFilm(on, screened, id, { trim: true }));
    expect(usual.rating.rating).not.toBe(t.rating);
    expect(r.rating.rating).toBe(t.rating);
    expect(r.finalQuality).toBeLessThan(usual.finalQuality);
  });
});
