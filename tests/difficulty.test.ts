/**
 * Step 8a: difficulty, the safety net, bankruptcy and firing. Normal changes nothing.
 */
import { describe, expect, it } from 'vitest';
import {
  advanceWeek, creditLimit, defaultBalance, difficultyConfig, financeWeek, gameContext, newBoard, newFinance, playContext,
  presetDifficulty, readSaveFile, runStudio, Rng, SAVE_VERSION, startGame, type Game, type SimContext,
} from '../engine';
import { boardWeek } from '../engine/play/board';
import { eraScale, firingDue } from '../engine/sim/board';
import { loadBase } from './helpers';

const { db, currencyYears } = await loadBase();
const ctx: SimContext = { cfg: defaultBalance, db, currencyYears };
const MID = 'base:studio.ninth_circle';
const cfg = defaultBalance;

describe('difficulty settings', () => {
  it('Normal is the balance file itself', () => {
    expect(difficultyConfig(cfg, presetDifficulty(cfg, 'normal'))).toBe(cfg);
    const g = startGame(ctx, MID, 1985, 'n', undefined, { difficulty: presetDifficulty(cfg, 'normal') });
    expect(playContext(ctx, g.play).cfg).toBe(cfg);
    expect(g.play.cash).toBe(startGame(ctx, MID, 1985, 'n').play.cash);
  });

  it('Easy and Hard change cash, rivals, events, patience, hidden stats and firing', () => {
    const easy = difficultyConfig(cfg, presetDifficulty(cfg, 'easy'));
    const hard = difficultyConfig(cfg, presetDifficulty(cfg, 'hard'));
    expect(easy.boxOffice.releasesPerWeek).toBeLessThan(cfg.boxOffice.releasesPerWeek);
    expect(hard.boxOffice.releasesPerWeek).toBeGreaterThan(cfg.boxOffice.releasesPerWeek);
    expect(easy.quality.events.troubledBaseChance).toBeLessThan(cfg.quality.events.troubledBaseChance);
    expect(hard.production.incidents.troubleWeights.walkout).toBeGreaterThan(cfg.production.incidents.troubleWeights.walkout);
    expect(easy.board.lossScale).toBeLessThan(1);
    expect(hard.board.lossScale).toBeGreaterThan(1);
    expect(easy.discovery.initialRangeWidth).toBeLessThan(cfg.discovery.initialRangeWidth);
    expect(easy.board.firing).toBe('never');
    expect(hard.board.firing).toBe('zero');
    const e = startGame(ctx, MID, 1985, 'n', undefined, { difficulty: presetDifficulty(cfg, 'easy') }).play.cash;
    expect(e).toBe(Math.round(startGame(ctx, MID, 1985, 'n').play.cash * 1.5));
  });

  it('Free Play has no board and no firing; job security never fires', () => {
    expect(difficultyConfig(cfg, presetDifficulty(cfg, 'hard', { freePlay: true })).board.enabled).toBe(false);
    expect(difficultyConfig(cfg, presetDifficulty(cfg, 'hard', { jobSecurity: true })).board.firing).toBe('never');
    const g = startGame(ctx, MID, 1985, 'fp', undefined, { difficulty: presetDifficulty(cfg, 'normal', { freePlay: true }) });
    expect(g.play.board).toBeUndefined();
  });

  it('hidden stats "shown" gives exact ranges', () => {
    const shown = { ...presetDifficulty(cfg, 'normal'), preset: 'custom' as const, hiddenStats: 'shown' as const };
    expect(difficultyConfig(cfg, shown).discovery.initialRangeWidth).toBe(0);
  });
});

describe('the safety net', () => {
  it('does nothing while cash stays above zero', () => {
    const f = financeWeek(cfg, 'standard', 'indie', 1985, 5e6, newFinance());
    expect(f.events).toEqual([]);
    expect(f.cash).toBe(5e6);
  });

  it('draws on the line, charges interest, repays from cash', () => {
    let f = financeWeek(cfg, 'standard', 'indie', 1985, -2e6, newFinance());
    expect(f.cash).toBe(0);
    expect(f.state.debt).toBe(2e6);
    f = financeWeek(cfg, 'standard', 'indie', 1985, 4e6, f.state);
    const interest = 2e6 * cfg.difficulty.net.standard!.interest / 52;
    expect(f.events.find((e) => e.kind === 'interest')?.amount).toBeCloseTo(interest);
    expect(f.state.debt).toBeCloseTo(2e6 - (4e6 - interest) * cfg.difficulty.repayShare);
  });

  it('bails out once, then bankruptcy after eight weeks below zero', () => {
    const limit = creditLimit(cfg, 'standard', 'indie', 1985);
    let f = financeWeek(cfg, 'standard', 'indie', 1985, -limit - 1e6, newFinance());
    expect(f.events.map((e) => e.kind)).toContain('bailout');
    expect(f.cash).toBeGreaterThan(0);
    let st = { ...f.state, debt: limit };
    let bankrupt = 0;
    for (let w = 1; w <= 10 && !bankrupt; w++) {
      f = financeWeek(cfg, 'standard', 'indie', 1985, -1e6, st);
      st = f.state;
      if (f.events.some((e) => e.kind === 'bankrupt')) bankrupt = w;
    }
    expect(bankrupt).toBe(cfg.difficulty.bankruptWeeks);
  });

  it('Hard has no net: eight weeks below zero is bankruptcy', () => {
    let st = newFinance();
    let week = 0;
    for (let w = 1; w <= 10 && !week; w++) {
      const f = financeWeek(cfg, 'none', 'major', 1985, -1, st);
      st = f.state;
      if (f.events.some((e) => e.kind === 'bankrupt')) week = w;
    }
    expect(week).toBe(8);
  });

  it('in the weekly game: overdrawn → credit line memo, interest in the ledger; bankrupt ends the game', () => {
    let g: Game = startGame(ctx, MID, 1985, 'bank');
    g = { ...g, play: { ...g.play, cash: -3e6 } };
    g = advanceWeek(gameContext(ctx, g.world), g).game;
    expect(g.play.finance?.debt).toBeGreaterThan(0);
    expect(g.play.inbox.some((i) => i.title === 'We are drawing on the credit line')).toBe(true);
    g = advanceWeek(gameContext(ctx, g.world), g).game;
    expect(g.play.ledger.find((l) => l.year === 1985)?.interest).toBeGreaterThan(0);
    // Hard, deep in the red: bankrupt after eight weeks, then nothing more happens.
    let h: Game = startGame(ctx, MID, 1985, 'bust', undefined, { difficulty: presetDifficulty(cfg, 'hard') });
    h = { ...h, play: { ...h.play, cash: -1e12 } };
    for (let i = 0; i < 12; i++) h = advanceWeek(gameContext(ctx, h.world), h).game;
    expect(h.play.over?.reason).toBe('bankrupt');
    const date = h.play.date;
    expect(advanceWeek(gameContext(ctx, h.world), h).game.play.date).toEqual(date);
    // Eight weeks in a row, not eight in all: one week above zero starts the count again.
    let k: Game = startGame(ctx, MID, 1985, 'dips', undefined, { difficulty: presetDifficulty(cfg, 'hard') });
    for (let i = 0; i < 20; i++) {
      k = { ...k, play: { ...k.play, cash: i % 5 === 4 ? 1e9 : -1e9 } };
      k = advanceWeek(gameContext(ctx, k.world), k).game;
      expect(k.play.finance?.weeksBelow ?? 0).toBe(i % 5 === 4 ? 0 : (i % 5) + 1);
    }
    expect(k.play.over).toBeFalsy();
  });
});

describe('firing', () => {
  const verdictAt = (difficulty: ReturnType<typeof presetDifficulty>, confidence: number, thinIce?: boolean) => {
    const g = startGame(ctx, MID, 1985, 'fire', undefined, { difficulty });
    const c = playContext(ctx, g.play);
    const board = { ...newBoard(c, 1985), confidence, ...(thinIce ? { thinIce } : {}), goals: [{ id: 'x', kind: 'profit' as const, group: 'money' as const, weight: 10, target: 1e12, genres: [], text: 'x' }] };
    return boardWeek(c, g.play, g.world, board, { year: 1986, week: 1 });
  };
  it('Easy never fires', () => {
    expect(verdictAt(presetDifficulty(cfg, 'easy'), 0, true).fired).toBeFalsy();
  });
  it('Normal warns first ("thin ice"), then fires the next year', () => {
    const first = verdictAt(presetDifficulty(cfg, 'normal'), 20);
    expect(first.fired).toBeFalsy();
    expect(first.memos.some((m) => m.title === 'You are on thin ice')).toBe(true);
    expect(verdictAt(presetDifficulty(cfg, 'normal'), 20, true).fired).toBe(true);
  });
  it('Normal keeps a studio that made money over its two thin-ice years (the results shield)', () => {
    const c = playContext(ctx, startGame(ctx, MID, 1985, 'sh', undefined, { difficulty: presetDifficulty(cfg, 'normal') }).play);
    const year = (profit?: number) => ({ year: 1985, goals: [], confidence: 10, ...(profit === undefined ? {} : { profit }) });
    const state = (h: ReturnType<typeof year>[]) => ({ ...newBoard(c, 1985), confidence: 10, thinIce: true, history: h });
    expect(firingDue(c, state([year(8e6), year(-3e6)]))).toBe('warn');
    expect(firingDue(c, state([year(-8e6), year(3e6)]))).toBe('fire');
    expect(firingDue(c, state([year(), year(3e6)]))).toBe('fire');
    expect(firingDue(c, { ...state([year(8e6), year(1e6)]), thinIce: false })).toBe('warn');
    expect(firingDue(c, { ...state([]), confidence: 40 })).toBe('safe');
  });
  it('the cash shield keeps a studio still worth its starting cash in real terms, Normal only', () => {
    const g = startGame(ctx, MID, 1985, 'cs', undefined, { difficulty: presetDifficulty(cfg, 'normal') });
    const on = { ...ctx, cfg: { ...cfg, board: { ...cfg.board, cashShield: true } } };
    const c = playContext(on, g.play);
    const losing = [{ year: 1985, goals: [], confidence: 10, profit: -5e6 }, { year: 1986, goals: [], confidence: 10, profit: -5e6 }];
    const st = { ...g.play.board!, confidence: 10, thinIce: true, history: losing };
    expect(st.cushion?.cash).toBe(g.play.cash);
    expect(firingDue(c, st, { cash: g.play.cash * 1.6, year: 1987 })).toBe('warn');
    expect(firingDue(c, st, { cash: g.play.cash * 0.5, year: 1987 })).toBe('fire');
    expect(firingDue(playContext(ctx, g.play), st, { cash: g.play.cash * 1.6, year: 1987 })).toBe(cfg.board.cashShield ? 'warn' : 'fire');
    const hard = playContext(on, startGame(ctx, MID, 1985, 'cs', undefined, { difficulty: presetDifficulty(cfg, 'hard') }).play);
    expect(firingDue(hard, { ...st, confidence: 0 }, { cash: g.play.cash * 2, year: 1987 })).toBe('fire');
  });
  it('Hard ignores the shield', () => {
    const c = playContext(ctx, startGame(ctx, MID, 1985, 'sh', undefined, { difficulty: presetDifficulty(cfg, 'hard') }).play);
    const h = [{ year: 1985, goals: [], confidence: 0, profit: 9e6 }, { year: 1986, goals: [], confidence: 0, profit: 9e6 }];
    expect(firingDue(c, { ...newBoard(c, 1985), confidence: 0, thinIce: true, history: h })).toBe('fire');
  });
  it('Hard fires at zero', () => {
    expect(verdictAt(presetDifficulty(cfg, 'hard'), 5).fired).toBe(true);
    expect(verdictAt(presetDifficulty(cfg, 'hard'), 40).fired).toBeFalsy();
  });
  it('job security and Free Play never fire', () => {
    expect(verdictAt(presetDifficulty(cfg, 'hard', { jobSecurity: true }), 0, true).fired).toBeFalsy();
  });
});

describe('era-scaled money goals', () => {
  it('scale money goals by the era from board.eraScale, interpolated', () => {
    const pts = cfg.board.eraScale;
    expect(eraScale(ctx, 1985)).toBe(pts[0]![1]);
    expect(eraScale(ctx, 1970)).toBe(pts[0]![1]);
    expect(eraScale(ctx, 2030)).toBe(pts.at(-1)![1]);
    const mid = eraScale(ctx, 1990);
    expect(mid).toBeLessThanOrEqual(Math.max(pts[0]![1], pts[1]![1]));
    expect(mid).toBeGreaterThanOrEqual(Math.min(pts[0]![1], pts[1]![1]));
    expect(eraScale({ ...ctx, cfg: { ...cfg, board: { ...cfg.board, eraScale: [] } } }, 2010)).toBe(1);
  });
});

describe('saves and the headless runner', () => {
  it('difficulty, the bank and game over survive a save', () => {
    let g: Game = startGame(ctx, MID, 1985, 'save', undefined, { difficulty: presetDifficulty(cfg, 'hard', { jobSecurity: true }) });
    g = { ...g, play: { ...g.play, cash: -2e6, over: { reason: 'bankrupt', date: g.play.date, text: 't' }, finance: { debt: 1, bailoutUsed: true, weeksBelow: 3 } } };
    const file = JSON.parse(JSON.stringify({ format: 'studio-head-save', version: SAVE_VERSION, savedAt: '2026-01-01', label: 't', packs: [{ id: 'base', version: '0.2.0' }], play: g.play, world: g.world }));
    const back = readSaveFile(file, []).save.play;
    expect(back.settings).toEqual(g.play.settings);
    expect(back.finance).toEqual(g.play.finance);
    expect(back.over).toEqual(g.play.over);
  });

  it('the runner without difficulty is unchanged; with it, careers end only by bankruptcy or firing', () => {
    const TALENT = { actors: 120, directors: 15, newActorsPerYear: 8, newDirectorsPerYear: 1, only: true };
    const a = runStudio(ctx, new Rng('r1'), { studioId: MID, skill: 'competent', startYear: 1985, years: 4, generatedTalent: TALENT });
    const b = runStudio(ctx, new Rng('r1'), { studioId: MID, skill: 'competent', startYear: 1985, years: 4, generatedTalent: TALENT });
    expect(a.endCashReal).toBe(b.endCashReal);
    const r = runStudio(ctx, new Rng('r2'), { studioId: 'base:studio.cobblestone', skill: 'random', startYear: 1985, years: 8, generatedTalent: TALENT, difficulty: presetDifficulty(cfg, 'hard') });
    if (r.broke) expect(r.bankruptYear ?? r.firedYear).toBeDefined();
  });
});
