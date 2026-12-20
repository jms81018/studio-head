/**
 * A real long save: the weekly game played for N years by the simple bot (engine/ai/weekBot.ts),
 * keeping up to three films in production, then written with the real save code.
 * Used by tests/save40.test.ts and tools/dev/save-size.ts.
 *
 * Until step 6 this built a projected save from the studio runner; now everything in it was
 * produced by actually playing: every rival release, every booking, every headline.
 */
import {
  absWeek, advanceWeek, defaultBalance, gameContext, greenlight, playContext, simplePlan, startGame, toSaveFile,
  type Game, type LoadResult, type SaveFile, type SimContext,
} from '../../engine';

export interface LongSave {
  save: SaveFile;
  game: Game;
  counts: { years: number; films: number; playerFilms: number; people: number; statChanges: number; headlines: number; ms: number };
}

export function buildFortyYearSave(res: LoadResult, years = 40, seed = 'forty', studioId = 'base:studio.ninth_circle'): LongSave {
  const packBase: SimContext = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears };
  const t0 = performance.now();
  let game = startGame(packBase, studioId, 1985, seed);
  const end = absWeek({ year: 1985 + years, week: 10 });
  while (absWeek(game.play.date) < end && !game.play.over) {
    const base = gameContext(packBase, game.world);
    if (game.play.slate.filter((p) => !p.result).length < 3) {
      const plan = simplePlan(playContext(base, game.play), game.play);
      if (plan) game = greenlight(base, game, plan).game;
    }
    game = advanceWeek(base, game).game;
  }
  const ms = performance.now() - t0;
  const save = toSaveFile(game.play, res.packs, '2026-01-01T00:00:00.000Z', `${years}-year test save`, game.world);
  return {
    save, game,
    counts: {
      years, ms: Math.round(ms),
      films: game.world.films.length,
      playerFilms: game.world.films.filter((f) => f.source === 'player').length,
      people: game.world.people.actors.length + game.world.people.directors.length,
      statChanges: game.play.statChanges.length,
      headlines: game.world.chronicle.weekly.length,
    },
  };
}
