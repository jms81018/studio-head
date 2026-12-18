import { list } from '../model/pack';
import type { Genre } from '../model/entities';
import type { Script } from '../model/production';
import type { Rng } from '../rng/rng';
import { budgetNeeded, type SimContext } from './quality';
import { clamp, fill } from './util';

export interface Pitch {
  script: Script;
  /** A script reader's grade: the true quality plus noise. A hint, not the answer. */
  coverage: string;
}

function pickOr(rng: Rng, words: string[], fallback: string) {
  return words.length ? rng.pick(words) : fallback;
}

export function generateTitle(ctx: SimContext, rng: Rng, genre: Genre): string {
  const db = ctx.db;
  const slug = genre.id.slice(genre.id.indexOf('.') + 1);
  const genreNouns = list(db, `titles.genre.${slug}`);
  const pattern = pickOr(rng, list(db, 'titles.pattern'), '{noun}');
  return fill(pattern, {
    adjective: pickOr(rng, list(db, 'titles.adjective'), 'Untitled'),
    noun: genreNouns.length && rng.chance(0.4) ? rng.pick(genreNouns) : pickOr(rng, list(db, 'titles.noun'), 'Project'),
    place: pickOr(rng, list(db, 'titles.place'), 'City'),
    name: pickOr(rng, list(db, 'titles.name'), 'Sam'),
  });
}

export function generateLogline(ctx: SimContext, rng: Rng, genre?: Genre): string {
  const db = ctx.db;
  const slug = genre ? genre.id.slice(genre.id.indexOf('.') + 1) : '';
  // Genre lists (loglines.genre.<slug>.hero etc.) win when a pack has them, so a comedy sounds like a comedy.
  const pick = (key: string, fallback: string) => {
    const own = slug ? list(db, `loglines.genre.${slug}.${key}`) : [];
    return own.length && rng.chance(0.75) ? rng.pick(own) : pickOr(rng, list(db, `loglines.${key}`), fallback);
  };
  const line = fill(pick('template', '{hero} must {goal}.'), {
    hero: pick('hero', 'a stranger'),
    goal: pick('goal', 'set things right'),
    threat: pick('threat', 'trouble'),
  });
  return line.charAt(0).toUpperCase() + line.slice(1);
}

export function coverageGrade(ctx: SimContext, quality: number, rng: Rng): string {
  const est = quality + rng.normal(0, ctx.cfg.pitch.coverageSd);
  for (const [min, grade] of ctx.cfg.pitch.grades) if (est >= min) return grade;
  return ctx.cfg.pitch.grades.at(-1)![1];
}

/** What buying this script costs, in the given year's dollars (scales with its coverage grade and the budget it needs). */
export function scriptPrice(ctx: SimContext, script: Script, coverage: string, year: number): number {
  const share = ctx.cfg.pitch.priceShare[coverage] ?? 0;
  const genre = ctx.db.genres[script.genre];
  if (!genre || share === 0) return 0;
  return Math.round(budgetNeeded(ctx, genre, script.scope, year) * share);
}

/** A new pitch with a hidden quality. `genreId` picks the genre, else one at random. */
export interface PitchOptions {
  /** Added to the quality mean (studio prestige, later relationships with writers). */
  qualityShift?: number;
  /** Draw again (up to a few times) until the hidden quality is at least this. */
  minQuality?: number;
}

export function generatePitch(ctx: SimContext, rng: Rng, genreId?: string, opts: PitchOptions = {}): Pitch {
  const p = ctx.cfg.pitch;
  const genres = Object.values(ctx.db.genres);
  const genre = (genreId ? ctx.db.genres[genreId] : undefined) ?? rng.pick(genres);
  const draw = () => Math.round(clamp(rng.normal(p.qualityMean + (opts.qualityShift ?? 0), p.qualitySd), p.qualityMin, p.qualityMax));
  let quality = draw();
  for (let i = 0; opts.minQuality !== undefined && quality < opts.minQuality && i < 30; i++) quality = draw();
  if (opts.minQuality !== undefined) quality = Math.max(quality, Math.round(opts.minQuality));
  const scope = Math.round(clamp(Math.exp(rng.normal(0, p.scopeSigma)), p.scopeMin, p.scopeMax) * 100) / 100;
  const script: Script = {
    id: `script.${rng.int(0, 2 ** 31 - 1).toString(36)}${rng.int(0, 2 ** 31 - 1).toString(36)}`,
    title: generateTitle(ctx, rng, genre),
    genre: genre.id,
    logline: generateLogline(ctx, rng, genre),
    quality,
    scope,
  };
  return { script, coverage: coverageGrade(ctx, quality, rng) };
}
