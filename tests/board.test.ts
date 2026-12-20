/**
 * Yearly board goals: four proposed each January, one struck, judged next January. Information only:
 * the economy is untouched in the weekly game and in the headless studio runner.
 */
import { describe, expect, it } from 'vitest';
import {
  advanceWeek, defaultBalance, gameContext, goalMet, greenlight, judgeYear, newBoard, openYear, playContext, proposeGoals, readSaveFile,
  Rng, runStudio, simplePlan, startGame, strikeGoal, strikeOne, SAVE_VERSION, type Game, type SimContext, type YearOutcome,
} from '../engine';
import { loadBase } from './helpers';

const { db, currencyYears } = await loadBase();
const onCfg = structuredClone(defaultBalance);
onCfg.board.enabled = true;
const on: SimContext = { cfg: onCfg, db, currencyYears };
const offCfg = structuredClone(defaultBalance);
offCfg.board.enabled = false;
const off: SimContext = { ...on, cfg: offCfg };
const MID = 'base:studio.ninth_circle';

function play(ctx: SimContext, seed: string, weeks: number, strike?: (g: Game) => string | undefined): Game {
  let g = startGame(ctx, MID, 1985, seed);
  for (let i = 0; i < weeks; i++) {
    const base = gameContext(ctx, g.world);
    const s = strike?.(g);
    if (s) g = strikeGoal(base, g, s);
    if (g.play.slate.filter((p) => !p.result).length < 3) {
      const plan = simplePlan(playContext(base, g.play), g.play);
      if (plan) g = greenlight(base, g, plan).game;
    }
    g = advanceWeek(base, g).game;
  }
  return g;
}

const outcome = (o: Partial<YearOutcome> = {}): YearOutcome => ({ profit: 0, releases: 0, cashLow: 0, films: [], rivalBest: {}, ...o });

describe('board goals', () => {
  it('is off until the owner switches it on', () => {
    expect(defaultBalance.board.enabled).toBe(false);
  });

  it('proposes four goals: one money, one output, one brand, no kind twice', () => {
    for (const id of Object.keys(db.studios)) {
      const goals = proposeGoals(on, db.studios[id]!, 1985, 1, new Rng(`p:${id}`));
      expect(goals.length).toBe(4);
      expect(new Set(goals.map((g) => g.kind)).size).toBe(4);
      for (const grp of ['money', 'output', 'brand']) expect(goals.some((g) => g.group === grp)).toBe(true);
      for (const g of goals) expect(g.text).not.toMatch(/\{\w+\}/);
    }
  });

  it('only offers brand goals that fit the studio', () => {
    const ninth = db.studios[MID]!;
    for (let i = 0; i < 30; i++) {
      for (const g of proposeGoals(on, ninth, 1985, 1, new Rng(`b:${i}`))) {
        const t = db.board_goals[g.id]!;
        if (t.brand) expect(ninth.brand[t.brand]).toBeGreaterThanOrEqual(60);
      }
    }
  });

  it('scales money targets with the era and the ratchet', () => {
    const s = db.studios[MID]!;
    const profitAt = (year: number, r: number) => proposeGoals({ ...on, db: { ...db, board_goals: { p: db.board_goals['base:goal.profit']! } } }, s, year, r, new Rng('x'))[0]!.target;
    expect(profitAt(2015, 1)).toBeGreaterThan(profitAt(1985, 1) * 2);
    expect(profitAt(1985, 1.2)).toBeGreaterThan(profitAt(1985, 1));
  });

  it('judges goals and moves confidence by their weights', () => {
    const state = newBoard(on, 1985);
    openYear(on, state, db.studios[MID]!, 1985, 'j', 50e6);
    Object.assign(state, strikeOne(state.proposed));
    const lose = judgeYear(on, { ...state, history: [] }, outcome({ profit: -1e7, cashLow: -1 }));
    expect(lose.goals.every((g) => !g.met || g.kind === 'genre_profit')).toBe(true);
    expect(lose.confidence).toBeLessThan(on.cfg.board.startConfidence);
    // Missing everything in a losing year lowers the ratchet.
    const s2 = { ...state, history: [], ratchet: 1 };
    judgeYear(on, s2, outcome({ profit: -1e7, cashLow: -1 }));
    expect(s2.ratchet).toBeLessThan(1);
  });

  it('a rival goal needs a bigger opening than the rival managed', () => {
    const g = { id: 'r', kind: 'rival' as const, group: 'brand' as const, weight: 6, target: 0, genres: [], rival: 'x', text: '' };
    expect(goalMet(g, outcome({ films: [{ genre: 'a', profit: 1, domestic: 1, opening: 5e6, critic: 50 }], rivalBest: { x: 6e6 } }))).toBe(false);
    expect(goalMet(g, outcome({ films: [{ genre: 'a', profit: 1, domestic: 1, opening: 7e6, critic: 50 }], rivalBest: { x: 6e6 } }))).toBe(true);
  });

  it('runs a year in the weekly game: proposals, a strike, the midyear memo and the verdict', () => {
    let struck = '';
    const g = play(on, 'board-year', 54, (game) => {
      const b = game.play.board;
      if (b && !b.goals.length && b.proposed.length && !struck) { struck = b.proposed[0]!.id; return struck; }
      return undefined;
    });
    const b = g.play.board!;
    expect(b.history.length).toBe(1);
    expect(b.history[0]!.struck).toBe(struck);
    expect(b.history[0]!.goals.length).toBe(3);
    expect(b.year).toBe(1986);
    const titles = g.play.inbox.filter((i) => i.kind === 'board').map((i) => i.title).join(' | ');
    expect(titles).toMatch(/Midyear/);
    expect(titles).toMatch(/verdict on 1985/);
    expect(titles).toMatch(/goals for 1986/);
  }, 30_000);

  it('drops its least important goal if you don\'t strike one', () => {
    const g = play(on, 'board-default', 5);
    const b = g.play.board!;
    expect(b.goals.length).toBe(3);
    const minWeight = Math.min(...b.proposed.map((x) => x.weight));
    expect(b.proposed.find((x) => x.id === b.struck)!.weight).toBe(minWeight);
  });

  it('changes no money or films, in the weekly game and the studio runner', () => {
    const a = play(on, 'board-econ', 60);
    const c = play(off, 'board-econ', 60);
    expect(a.play.cash).toBe(c.play.cash);
    expect(c.play.board).toBeUndefined();
    const T = { actors: 120, directors: 20, newActorsPerYear: 8, newDirectorsPerYear: 1, only: true };
    const r1 = runStudio(on, new Rng('board-run'), { studioId: MID, skill: 'competent', startYear: 1985, years: 3, generatedTalent: T });
    const r2 = runStudio(off, new Rng('board-run'), { studioId: MID, skill: 'competent', startYear: 1985, years: 3, generatedTalent: T });
    expect(r1.endCashReal).toBe(r2.endCashReal);
    expect(r1.board.length).toBe(3);
  }, 60_000);

  it('saves and loads the board', () => {
    const g = play(on, 'board-save', 30);
    const file = JSON.parse(JSON.stringify({ format: 'studio-head-save', version: SAVE_VERSION, savedAt: '2026-01-01', label: 't', packs: [{ id: 'base', version: '0.2.0' }], play: g.play, world: g.world }));
    expect(readSaveFile(file, []).save.play.board).toEqual(g.play.board);
  });
});
