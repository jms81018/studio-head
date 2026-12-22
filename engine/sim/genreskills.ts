/**
 * Genre skills for display: how well someone suits every genre right now, using the same numbers the
 * quality model uses (castFit, directorExecution). Nothing here feeds back into the simulation.
 */
import type { Actor, Director } from '../model/entities';
import type { GameDate } from '../model/world';
import type { FilmPlan } from '../model/production';
import { castFit, directorExecution, type SimContext } from './quality';

export interface GenreSkill {
  genreId: string;
  name: string;
  value: number;
  /** Against the person's own average, not other people's. At most two of each. */
  mark: 'strength' | 'weakness' | null;
}

/** Points above or below someone's own average before a genre counts as a strength or a weakness. */
const MARGIN = 3;

export function genreSkills(ctx: SimContext, kind: 'actor' | 'director', person: Actor | Director, date: GameDate): GenreSkill[] {
  const genres = Object.values(ctx.db.genres);
  const raw = genres.map((genre) => {
    const plan: FilmPlan = {
      script: { id: '', title: '', genre: genre.id, logline: '', quality: 50, scope: 1 } as FilmPlan['script'],
      studioId: '', directorId: '', cast: [], budget: 0, shootDate: date,
    };
    return kind === 'actor' ? castFit(ctx, person as Actor, genre, plan) : directorExecution(ctx, person as Director, genre, plan);
  });
  const mean = raw.reduce((a, b) => a + b, 0) / Math.max(1, raw.length);
  const order = raw.map((_, i) => i).sort((a, b) => raw[b]! - raw[a]!);
  const strong = new Set(order.slice(0, 2).filter((i) => raw[i]! >= mean + MARGIN));
  const weak = new Set(order.slice(-2).filter((i) => raw[i]! <= mean - MARGIN));
  return genres.map((g, i) => ({
    genreId: g.id, name: g.name, value: Math.round(raw[i]!),
    mark: strong.has(i) ? 'strength' : weak.has(i) ? 'weakness' : null,
  }));
}
