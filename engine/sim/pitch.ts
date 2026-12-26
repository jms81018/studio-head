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

const SMALL_WORDS = new Set(['the', 'of', 'and', 'a', 'an', 'in', 'on', 'for', 'to', 'at', 'from', 'with', 'last', 'night', 'little', 'big']);

/** "The The Tenant" → "The Tenant", "The They Wait" → "They Wait", "A Oasis" → "An Oasis", doubled spaces gone. */
export function tidyTitle(t: string): string {
  return t.replace(/\b(?:The|A|An) (The|A|An) /g, '$1 ')
    .replace(/^(?:The|A|An) (?=(?:They|We|It|I|Who|What|Don't|Do|Never|Nobody|No|My|Our|His|Her|All|Every|Until|When|Where|How|Before|After)\b)/, '')
    .replace(/\b([Aa]) (?=[AEIOaeio]|Un(?!i)|Up|Ug)/g, '$1n ').replace(/s's\b/g, "s'").replace(/\s+/g, ' ').trim();
}

/** The words of a title that count when checking for repeats ("The Silent Harbor" → silent, harbor). */
export function titleWords(title: string): string[] {
  return title.toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/).map((w) => w.replace(/'s?$/, ''))
    .filter((w) => w.length >= 3 && !SMALL_WORDS.has(w));
}

/**
 * A film title from the pack's word lists (titles.json). Genre lists (titles.genre.<slug>, .adjective,
 * .phrase, .pattern) give each genre its own sound. With `avoid`, it re-rolls until the title shares no
 * word with titles already made in the same batch (a pitch desk, a year of rival releases), then adds
 * its own words to the set.
 */
export function generateTitle(ctx: SimContext, rng: Rng, genre: Genre, avoid?: Set<string>): string {
  const db = ctx.db;
  const slug = genre.id.slice(genre.id.indexOf('.') + 1);
  const g = (k: string) => list(db, `titles.genre.${slug}${k}`);
  const mix = (own: string[], shared: string[], p: number, fallback: string) =>
    own.length && (rng.chance(p) || !shared.length) ? rng.pick(own) : pickOr(rng, shared, fallback);
  const make = () => {
    let pattern = mix(g('.pattern'), list(db, 'titles.pattern'), 0.5, '{noun}');
    const names = list(db, 'titles.name');
    // Proper place names never take "the" (Escape from Paris); common ones need it (Escape from the Island).
    const cities = list(db, 'titles.city');
    const places = list(db, 'titles.place');
    const place = pickOr(rng, [...places, ...cities], 'City');
    pattern = cities.includes(place)
      ? pattern.replace(/\bthe \{place\}/gi, '{place}')
      : pattern.replace(/\b(to|from|in|at|of|under) \{place\}/gi, '$1 the {place}');
    // Drawn in this order, always: the dice must not move.
    const words = {
      adjective: mix(g('.adjective'), list(db, 'titles.adjective'), 0.55, 'Untitled'),
      noun: mix(g(''), list(db, 'titles.noun'), 0.5, 'Project'),
      place,
      name: pickOr(rng, names, 'Sam'),
      name2: pickOr(rng, names, 'Max'),
      thing: mix(g('.phrase'), list(db, 'titles.noun'), 1, 'Project'),
    };
    // "Sonny and Sonny": the next name in the list instead. With `avoid`, the re-roll below has always seen to it.
    if (words.name2 === words.name && !avoid) words.name2 = names[(names.indexOf(words.name) + 1) % names.length] ?? words.name2;
    return tidyTitle(fill(pattern, words));
  };
  let title = make();
  for (let i = 0; avoid && i < 24; i++) {
    const words = titleWords(title);
    if (!words.some((w) => avoid.has(w)) && new Set(words).size === words.length) break;
    title = make();
  }
  // A title a real film already has gets a few more words. No dice are rolled, so nothing else in the game moves.
  if (list(db, 'titles.taken').some((t) => t.toLowerCase() === title.toLowerCase().replace(/^(the|a|an) /, ''))) {
    const twists = list(db, 'titles.twist');
    const at = [...title].reduce((n, c) => n + c.charCodeAt(0), 0);
    const options = twists.map((_, i) => twists[(at + i) % twists.length]!);
    const twist = options.find((t) => !titleWords(t).some((w) => avoid?.has(w))) ?? options[0];
    if (twist) title = `${title} ${twist}`;
  }
  if (avoid) for (const w of titleWords(title)) avoid.add(w);
  return title;
}

export function generateLogline(ctx: SimContext, rng: Rng, genre?: Genre): string {
  const db = ctx.db;
  const slug = genre ? genre.id.slice(genre.id.indexOf('.') + 1) : '';
  // Genre lists (loglines.genre.<slug>.hero etc.) win when a pack has them, so a comedy sounds like a comedy.
  const pick = (key: string, fallback: string) => {
    const own = slug ? list(db, `loglines.genre.${slug}.${key}`) : [];
    return own.length && rng.chance(0.75) ? rng.pick(own) : pickOr(rng, list(db, `loglines.${key}`), fallback);
  };
  // Drawn in this order, always: the dice must not move.
  const template = pick('template', '{hero} must {goal}.'), hero = pick('hero', 'a stranger'), goal = pick('goal', 'set things right'), threat = pick('threat', 'trouble');
  const many = /^(two|three|four|five|six|seven|the (?!.*s of ).*s$)/i.test(hero), manyThreats = /[^s]s$/.test(threat) && !/^(a|an|one) /i.test(threat);
  const line = fill(template.replace(many ? /(\{hero\}) (has|sets) / : /$^/, (_, h: string, v: string) => `${h} ${v === 'has' ? 'have' : 'set'} `)
    .replace(manyThreats ? '{threat} catches' : '\0', '{threat} catch'), { hero, goal, threat });
  return line.charAt(0).toUpperCase() + line.slice(1);
}

/** Best grade first. */
export const gradeRank = (grade: string) => ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D', 'F'].indexOf(grade);
export const byGrade = (a: { pitch: { coverage: string } }, b: { pitch: { coverage: string } }) => gradeRank(a.pitch.coverage) - gradeRank(b.pitch.coverage);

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
  /** Words already used in this batch of titles; the new title avoids them and adds its own. */
  avoidWords?: Set<string>;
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
    title: generateTitle(ctx, rng, genre, opts.avoidWords),
    genre: genre.id,
    logline: generateLogline(ctx, rng, genre),
    quality,
    scope,
  };
  return { script, coverage: coverageGrade(ctx, quality, rng) };
}
