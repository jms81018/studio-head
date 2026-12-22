import { expect, it } from 'vitest';
import { advanceWeek, defaultBalance, gameContext, greenlight, playContext, readSaveFile, simplePlan, startGame, toSaveFile, type Game, type SimContext } from '../engine';
import { loadBase } from './helpers';

it('a game saved before bigger casts carries on with them', async () => {
  const res = await loadBase();
  const now: SimContext = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears };
  const before: SimContext = { ...now, cfg: { ...defaultBalance, casting: { ...defaultBalance.casting, ensembles: false, overlap: false, rivalCasts: false } } };
  const play = (b: SimContext, g: Game, weeks: number) => {
    for (let i = 0; i < weeks; i++) {
      const c = gameContext(b, g.world);
      if (g.play.slate.filter((p) => !p.result).length < 3) { const plan = simplePlan(playContext(c, g.play), g.play); if (plan) g = greenlight(c, g, plan).game; }
      g = advanceWeek(c, g).game;
    }
    return g;
  };
  const old = play(before, startGame(before, 'base:studio.ninth_circle', 1985, 'switch'), 20);
  expect(old.play.slate.every((p) => p.cast.length === 3)).toBe(true);
  const file = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(old.play, res.packs, '1985', 'old', old.world))), res.packs).save;
  const g = play(now, { play: file.play, world: file.world }, 80);
  expect(old.play.slate.every((p) => g.play.films.some((f) => f.id === p.id) || g.play.slate.some((q) => q.id === p.id))).toBe(true);
  expect(g.play.slate.some((p) => p.cast.length > 3)).toBe(true);
}, 60000);
