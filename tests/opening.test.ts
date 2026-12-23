import { describe, expect, it } from 'vitest';
import {
  absWeek, advanceWeek, defaultBalance, exitGrade, gameContext, greenlight, historyFilms, openingStory, playContext, readSaveFile, recordsBroken,
  simplePlan, startGame, toSaveFile, type FilmRecord, type Game, type SimContext,
} from '../engine';
import { newBoard } from '../engine/sim/board';
import { loadBase } from './helpers';

const res = await loadBase();
const { db, currencyYears } = res;
const packBase: SimContext = { cfg: defaultBalance, db, currencyYears };
const STUDIO = 'base:studio.ninth_circle';

/** Games the week a film opened, one per seed. */
function opened(seed: string): { g: Game; id: string; base: SimContext } {
  let g = startGame(packBase, STUDIO, 1985, seed);
  let id = '';
  for (let i = 0; i < 90; i++) {
    const base = gameContext(packBase, g.world);
    if (!id) {
      const plan = simplePlan(playContext(base, g.play), g.play);
      if (plan) { const r = greenlight(base, g, plan); g = r.game; id = r.production.id; }
    }
    g = advanceWeek(gameContext(packBase, g.world), g).game;
    if (g.play.slate.find((p) => p.id === id)?.result) return { g, id, base: gameContext(packBase, g.world) };
  }
  throw new Error('never opened');
}

describe('opening weekend told in stages', () => {
  const games = ['one', 'two', 'three'].map(opened);

  it('tells the same story every time and changes nothing', () => {
    for (const { g, id, base } of games) {
      const before = JSON.stringify(g);
      const a = openingStory(base, g, id)!;
      expect(openingStory(base, g, id)).toEqual(a);
      expect(JSON.stringify(g)).toBe(before);
    }
  });

  it('has a Friday that is part of the weekend and a projection near it', () => {
    for (const { g, id, base } of games) {
      const s = openingStory(base, g, id)!;
      const opening = g.play.slate.find((p) => p.id === id)!.result!.boxOffice.openingWeekend;
      expect(s.ours.friday).toBeLessThan(opening);
      expect(s.ours.projected / opening).toBeGreaterThan(0.7);
      expect(s.ours.projected / opening).toBeLessThan(1.4);
      expect(s.exitLine).not.toMatch(/\{\w+\}/);
    }
  });

  it('shows where people stood before and after, matching the changes the film made', () => {
    for (const { g, id, base } of games) {
      const r = g.play.slate.find((p) => p.id === id)!.result!;
      for (const m of openingStory(base, g, id)!.stars) {
        const delta = r.statChanges.filter((c) => c.personId === m.personId && c.stat === m.stat).reduce((t, c) => t + c.delta, 0);
        if (m.to > 1 && m.to < 100) expect(Math.abs(m.to - m.from - delta)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('grades the crowd in order', () => {
    const order = [95, 84, 78, 72, 66, 60, 54, 48, 42, 33, 10].map(exitGrade);
    expect(order).toEqual(['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D', 'F']);
  });

  it('finds the widest record that fell, and only against earlier films', () => {
    const film = (id: string, year: number, opening: number, genre: string, studioId: string) =>
      ({ id, title: id, year, week: 10, opening, genre, studioId, criticScore: 50, audienceScore: 50, credits: [], domestic: 0, international: 0 }) as unknown as FilmRecord;
    const old = [film('a', 1980, 10, 'drama', 's1'), film('b', 1981, 20, 'action', 's2'), film('later', 1990, 99, 'drama', 's1')];
    expect(recordsBroken(old, film('n', 1985, 25, 'drama', 's1')).find((r) => r.kind === 'opening')).toMatchObject({ scope: 'all time', old: { title: 'b' } });
    expect(recordsBroken(old, film('n', 1985, 15, 'drama', 's3')).find((r) => r.kind === 'opening')).toMatchObject({ scope: 'genre', old: { title: 'a' } });
    expect(recordsBroken(old, film('n', 1985, 5, 'drama', 's1'))).toEqual([]);
    const real = historyFilms(db, games[0]!.g.world, 1985);
    expect(real.every((f) => absWeek({ year: f.year, week: f.week }) > 0)).toBe(true);
  });
});

describe('board goal wording', () => {
  it('never says "Pictures\'s", in new goals or in older saves', () => {
    for (let i = 0; i < 40; i++) {
      const g = startGame(packBase, STUDIO, 1985, `poss${i}`);
      for (const goal of g.play.board?.proposed ?? newBoard(packBase, 1985).proposed) expect(goal.text).not.toMatch(/s['’]s\b/);
    }
    const g = startGame(packBase, STUDIO, 1985, 'old');
    g.play.board!.proposed[0]!.text = "Open a picture bigger than Harbor Pictures's typical opening this year.";
    const file = JSON.parse(JSON.stringify(toSaveFile(g.play, res.packs, '1985', 'old', g.world)));
    expect(readSaveFile(file, res.packs).save.play.board!.proposed[0]!.text).toContain("Harbor Pictures' typical");
  });
});
