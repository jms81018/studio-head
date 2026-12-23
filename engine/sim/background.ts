import { genreContent, rateContent } from './ratings';
import type { FilmRecord } from '../model/world';
import type { Rng } from '../rng/rng';
import { competitorStrength, computeBoxOffice, normalCrowding, seasonFactor, typicalMarketing } from './boxoffice';
import { generateTitle } from './pitch';
import { budgetNeeded, type SimContext } from './quality';
import { clamp } from './util';

/**
 * Background releases: films from rival studios that compete for screens.
 * They are generated, not planned (rival studios running real slates is post version one),
 * and they go into the history book like any other film.
 */
export interface BackgroundFilm {
  record: FilmRecord;
  /** Normalized competitive strength (opening relative to a baseline opening). */
  strength: number;
}

function poisson(rng: Rng, lambda: number): number {
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rng.next();
  } while (p > L && k < 50);
  return k - 1;
}

export function generateBackgroundSlate(
  ctx: SimContext, rng: Rng, opts: { year: number; fromWeek: number; toWeek: number; excludeStudioId?: string },
): BackgroundFilm[] {
  const b = ctx.cfg.boxOffice;
  const studios = Object.values(ctx.db.studios).filter((s) => s.id !== opts.excludeStudioId);
  const genres = Object.values(ctx.db.genres);
  if (!genres.length) return [];
  // By size and specialty (one roll either way, so the rest of the year is dealt the same).
  const own = b.rivalStudios;
  const out: BackgroundFilm[] = [];
  const usedWords = new Set<string>();
  for (let week = Math.max(1, opts.fromWeek); week <= Math.min(52, opts.toWeek); week++) {
    const n = poisson(rng, b.releasesPerWeek * seasonFactor(ctx, week));
    for (let i = 0; i < n; i++) {
      const genre = rng.weighted(genres, (g) => g.audienceSize);
      const studio = studios.length ? (own?.enabled ? rng.weighted(studios, (s) => own.tierWeight[s.tier] * (own.offGenre + Math.max(0, s.genreSpecialties[genre.id] ?? 0))) : rng.pick(studios)) : undefined;
      const quality = clamp(rng.normal(b.backgroundQualityMean, b.backgroundQualitySd), 5, 98);
      const criticScore = Math.round(clamp(quality + genre.criticBias + rng.normal(0, 7), 1, b.backgroundCriticMax));
      const a = ctx.cfg.audience;
      const audienceScore = Math.round(clamp(a.base + a.qualityWeight * quality + a.entertainmentWeight * rng.normal(60, 10) + rng.normal(0, a.noiseSd), 1, 100));
      const budgetRatio = Math.exp(rng.normal(0, 0.25));
      const scope = clamp(Math.exp(rng.normal(0, 0.35)), 0.4, 2.5);
      const budget = Math.round(budgetNeeded(ctx, genre, scope, opts.year) * budgetRatio);
      const bo = computeBoxOffice(ctx, {
        year: opts.year, week, genre, criticScore, audienceScore,
        leadDraw: clamp(rng.normal(b.backgroundDrawMean, b.backgroundDrawSd), 1, 100),
        franchiseFanbase: 0, fanReactionPct: 0, hypePct: 0, inspired: false,
        marketingSpend: typicalMarketing(ctx, genre, opts.year) * scope * Math.exp(rng.normal(0, 0.4)),
        budgetRatio,
        distribution: studio?.distribution ?? { domestic: 50, international: 40 },
        // Background films face an ordinary week's competition.
        crowdingBefore: normalCrowding(ctx, seasonFactor(ctx, week)), crowdingAfter: normalCrowding(ctx, seasonFactor(ctx, week)),
      }, rng);
      const record: FilmRecord = {
        id: `bg:film.y${opts.year}w${week}n${i}r${rng.int(0, 2 ** 31 - 1).toString(36)}`,
        title: generateTitle(ctx, rng, genre, usedWords),
        year: opts.year, week,
        studioId: studio?.id ?? 'bg:studio.independent',
        genre: genre.id,
        rating: rateContent(ctx, genreContent(genre), opts.year),
        budget,
        opening: bo.openingWeekend,
        domestic: bo.domestic,
        international: bo.international,
        criticScore, audienceScore,
        legacy: 0,
        credits: [],
        source: 'background',
      };
      out.push({ record, strength: competitorStrength(ctx, bo.openingWeekend, opts.year) });
    }
  }
  return out;
}
