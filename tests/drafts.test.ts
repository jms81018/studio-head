import { describe, expect, it } from 'vitest';
import { absWeek, advanceWeek, buyScript, contextFor, defaultBalance, finishScriptWork, gameContext, greenlightProblems, playContext, readSaveFile, scriptWorkCost, scriptWorkProblem, simplePlan, startGame, toSaveFile, workOnScript, type Game, type HeldScript } from '../engine';
import { loadBase } from './helpers';

const res = await loadBase(), make = (enabled: boolean) => contextFor(res, { ...defaultBalance, production: { ...defaultBalance.production, depth: { ...defaultBalance.production.depth, scripts: { ...defaultBalance.production.depth.scripts, enabled } } } });
const on = make(true), off = make(false), K = on.cfg.production.depth.scripts;
const s0 = startGame(on, 'base:studio.silver_harbor', 1985, 'drafts'), id = s0.play.desk.offers[0]!.pitch.script.id;
const bought = buyScript(on, s0, id), held = (g: Game) => g.play.development.find((h) => h.pitch.script.id === id)!;
const until = (g: Game, week: number) => { while (absWeek(g.play.date) < week) g = advanceWeek(gameContext(on, g.world), g).game; return g; };
/** Many drafts of a script of one quality. */
const drafts = (quality: number, kind: 'notes' | 'rewrite', drafts = 0) => Array.from({ length: 600 }, (_, i) => {
  const h: HeldScript = { ...held(bought), drafts, pitch: { coverage: 'C', script: { ...held(bought).pitch.script, id: `s${i}`, quality } }, work: { kind, due: 0 } };
  return finishScriptWork(on, { ...bought.play, development: [h] }, 1).development[0]!;
});
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;

describe('working on a script', () => {
  it('off, or on and unused, nothing changes', () => {
    expect(scriptWorkProblem(playContext(off, bought.play), bought.play, held(bought), 'notes')).toMatch(/as they are/);
    let a: Game = bought, b: Game = buyScript(off, startGame(off, 'base:studio.silver_harbor', 1985, 'drafts'), id);
    for (let i = 0; i < 8; i++) { a = advanceWeek(gameContext(on, a.world), a).game; b = advanceWeek(gameContext(off, b.world), b).game; }
    expect(a.play).toEqual(b.play);
  });

  it('is paid at once, counts in the price, and keeps the script away until it is back', () => {
    const cost = scriptWorkCost(on, held(bought), 'rewrite'), g = workOnScript(on, bought, id, 'rewrite');
    expect(bought.play.cash - g.play.cash).toBe(cost);
    expect(held(g).price - held(bought).price).toBe(cost);
    expect(scriptWorkProblem(on, g.play, held(g), 'notes')).toMatch(/already/);
    const plan = simplePlan(playContext(on, s0.play), s0.play)!;
    expect(greenlightProblems(on, g.play, { ...plan, pitch: held(g).pitch }).join()).toMatch(/still being worked on/);
    const back = until(g, absWeek(g.play.date) + K.rewrite.weeks);
    expect(held(back)).toMatchObject({ drafts: 1 });
    expect(held(back).work).toBeUndefined();
    expect(back.play.inbox.some((m) => /new draft/.test(m.title))).toBe(true);
    const save = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(g.play, res.packs, '2026-01-01', 'x', g.world))), res.packs);
    expect(save.save.play.development[0]).toMatchObject({ work: { kind: 'rewrite' } });
  });

  it('notes sharpen the grade and leave the script alone', () => {
    const out = drafts(70, 'notes');
    expect(out.every((h) => h.pitch.script.quality === 70 && h.read)).toBe(true);
    expect(out.filter((h) => ['B', 'B+', 'B-'].includes(h.pitch.coverage)).length / out.length).toBeGreaterThan(0.9);
  });

  it('a rewrite helps weak scripts, hurts strong ones, and does less the second time', () => {
    const move = (q: number, n = 0) => mean(drafts(q, 'rewrite', n).map((h) => h.pitch.script.quality)) - q;
    expect(move(35)).toBeGreaterThan(4);
    expect(move(85)).toBeLessThan(-4);
    expect(Math.abs(move(60))).toBeLessThan(1);
    expect(move(35, 1)).toBeLessThan(move(35) * 0.75);
    expect(scriptWorkProblem(on, bought.play, { ...held(bought), drafts: K.rewrite.most }, 'rewrite')).toMatch(/enough/);
  });
});
