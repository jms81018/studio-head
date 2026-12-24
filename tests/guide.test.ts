import { describe, expect, it } from 'vitest';
import { absWeek, advanceWeek, contextFor, defaultBalance, gameContext, greenlight, playContext, simplePlan, startGame, strikeGoal, type Game } from '../engine';
import { guideStep } from '../ui/src/game/guide';
import { loadBase } from './helpers';

const ctx = contextFor(await loadBase(), defaultBalance);
const start = (seed: string) => startGame(ctx, 'base:studio.silver_harbor', 1985, seed);
const hub = { kind: 'hub' } as const;

describe('the guide to a first film', () => {
  it('has something to say from the first screen to the final results, then stops', () => {
    let g: Game = start('guide');
    expect(guideStep(g.play, hub, 'pitch')!.id).toBe('start');
    for (const phase of ['pitch', 'director', 'cast', 'production', 'story', 'release'] as const) expect(guideStep(g.play, { kind: 'greenlight' }, phase)!.id).toBe(phase);
    g = greenlight(ctx, g, simplePlan(playContext(ctx, g.play), g.play)!).game;
    const seen: string[] = [];
    let quiet = 0;
    for (let i = 0; i < 160; i++) {
      const s = guideStep(g.play, hub, 'pitch');
      if (s && seen.at(-1) !== s.id) seen.push(s.id);
      if (!s) quiet++;
      if (!g.play.films.length) expect(s).toBeTruthy();
      if (s?.id === 'board') { g = strikeGoal(ctx, g, g.play.board!.proposed[0]!.id); expect(guideStep(g.play, hub, 'pitch')!.id).not.toBe('board'); }
      g = advanceWeek(gameContext(ctx, g.world), g).game;
    }
    expect(seen).toEqual(expect.arrayContaining(['wait', 'soon', 'run', 'done']));
    expect(seen.at(-1)).toBe('done');
    expect(quiet).toBeGreaterThan(0);
  });

  it('puts a decision before anything else, and is not thrown by the page', () => {
    for (let n = 0; n < 12; n++) {
      let g = start(`trouble${n}`);
      g = greenlight(ctx, g, simplePlan(playContext(ctx, g.play), g.play)!).game;
      for (let i = 0; i < 40; i++) {
        g = advanceWeek(gameContext(ctx, g.world), g).game;
        const s = guideStep(g.play, hub, 'pitch')!;
        if (s.id !== 'decide') continue;
        expect(s.go).toBeUndefined();
        expect(guideStep(g.play, { kind: 'projects' }, 'pitch')!.go!.view.kind).toBe('hub');
        expect(absWeek(g.play.date)).toBeGreaterThan(0);
        return;
      }
    }
    throw new Error('no trouble in twelve films');
  });
});
