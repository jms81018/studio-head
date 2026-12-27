import { genreContent, rateContent } from './ratings';
import type { FilmRecord } from '../model/world';
import { competitorStrength, computeBoxOffice, normalCrowding, seasonFactor, typicalMarketing } from './boxoffice';
import { generateTitle } from './pitch';
import { budgetNeeded, type SimContext } from './quality';
import { clamp } from './util';
import { personStatsAt } from './aging';
import { impliedScope } from './parts';
import type { Genre, PlannedFilm, Studio } from '../model/entities';
import type { Database } from '../model/pack';
import { Rng } from '../rng/rng';

/**
 * Background releases: films from rival studios that compete for screens.
 * They are generated, not planned (rival studios running real slates is post version one),
 * and they go into the history book like any other film.
 */
export interface BackgroundFilm {
  record: FilmRecord;
  /** Normalized competitive strength (opening relative to a baseline opening). */
  strength: number;
  /** Made to be admired (boxOffice.rivalPrestige). */
  prestige?: true;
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
  const studios = Object.values(ctx.db.studios).filter((s) => s.id !== opts.excludeStudioId && (!s.producer || s.producer.owns));
  const genres = Object.values(ctx.db.genres);
  if (!genres.length) return [];
  // By size and specialty (one roll either way, so the rest of the year is dealt the same).
  const own = b.rivalStudios;
  const size = own?.producersAsBefore ? producerSizes(ctx, studios, genres, opts.year) : undefined;
  const weight = (s: (typeof studios)[number], g: string) => {
    const spec = Math.max(0, s.genreSpecialties[g] ?? 0), w = size?.get(s.id);
    return w === undefined ? own!.tierWeight[s.tier] * (own!.offGenre + spec) : w * spec;
  };
  const out: BackgroundFilm[] = [];
  const usedWords = new Set<string>();
  for (let week = Math.max(1, opts.fromWeek); week <= Math.min(52, opts.toWeek); week++) {
    const n = poisson(rng, b.releasesPerWeek * seasonFactor(ctx, week));
    for (let i = 0; i < n; i++) {
      const genre = rng.weighted(genres, (g) => g.audienceSize);
      const studio = studios.length ? (own?.enabled ? rng.weighted(studios, (s) => weight(s, genre.id)) : rng.pick(studios)) : undefined;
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
        budgetRatio, scope,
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

/** For companies that release through a bigger studio: the weight that gives each about the films a year its own record shows. */
function producerSizes(ctx: SimContext, studios: Studio[], genres: Genre[], year: number): Map<string, number> {
  const own = ctx.cfg.boxOffice.rivalStudios!, films = Object.values(ctx.db.films), first = Math.min(year, 1 + Math.max(0, ...films.map((f) => f.year)));
  const audience = genres.reduce((t, g) => t + g.audienceSize, 0);
  const mean = (s: Studio, off: number) => genres.reduce((t, g) => t + g.audienceSize * (off + Math.max(0, s.genreSpecialties[g.id] ?? 0)), 0) / audience;
  const made = studios.filter((s) => s.producer).map((s) => ({ s, perYear: Math.max(1, films.filter((f) => f.studioId === s.id && f.year >= first - 10 && f.year < first).length / 10) }));
  const others = studios.filter((s) => !s.producer).reduce((t, s) => t + own.tierWeight[s.tier] * mean(s, own.offGenre), 0);
  const rest = Math.max(1, ctx.cfg.boxOffice.releasesPerWeek * 52 - made.reduce((t, m) => t + m.perYear, 0));
  return new Map(made.map(({ s, perYear }) => [s.id, mean(s, 0) > 0 ? ((perYear / rest) * others) / mean(s, 0) : 0]));
}

/**
 * A few of rivals' films a year are made to be admired: critics love them, mostly dramas. Only the reviews change; what the film
 * cost and took and when it opened stay as they were. With `people`, they also get first call on good directors and on leads who suit
 * the genre (castRivals), out of the number rivals hire anyway. Each film has its own dice.
 */
export function withPrestige(ctx: SimContext, saveSeed: string, slate: BackgroundFilm[]): BackgroundFilm[] {
  const c = ctx.cfg.boxOffice.rivalPrestige;
  if (!c.enabled) return slate;
  return slate.map((f) => {
    const r = f.record, rng = new Rng(`${saveSeed}:prestige:${r.id}`), roll = rng.next(), critic = Math.round(rng.normal(c.critic, c.sd));
    const chance = c.chance * clamp(1 + (ctx.db.genres[r.genre]?.criticBias ?? 0) / 10, 0, 2);
    return roll < chance ? { ...f, prestige: true as const, record: { ...r, criticScore: Math.max(r.criticScore, Math.min(critic, ctx.cfg.boxOffice.backgroundCriticMax)) } } : f;
  });
}

/** Whose planned film is it, in a game where you run this studio? A financing partner you play gets the films it shares. */
export const ownsPlanned = (db: Pick<Database, 'studios'>, studioId: string, f: Pick<PlannedFilm, 'studioId' | 'partners'>): boolean => {
  const p = db.studios[studioId]?.producer;
  return f.studioId === studioId || (!!p && !p.owns && f.partners.includes(studioId));
};

/**
 * A year of the universe's own planned films, minus the player's studio's. Undefined when the pack plans nothing that
 * year: films are then generated as usual. Each film has its own dice, so one film never changes another's.
 * How a film turns out is rolled exactly as for a generated one; its budget and its lead's fame are its own.
 */
export interface ChangedHands { moved?: readonly { planId: string; studioId: string; year: number; week: number }[]; taken?: readonly string[] }

/** The years a pack has films planned for, kept because it is asked for all the time. */
const planned = new WeakMap<object, ReadonlySet<number>>();
export function plansYear(ctx: SimContext, year: number): boolean {
  if (ctx.planYears) return ctx.planYears.has(year);
  let years = planned.get(ctx.db.planned_films);
  if (!years) planned.set(ctx.db.planned_films, years = new Set(Object.values(ctx.db.planned_films).map((f) => f.year)));
  return years.has(year);
}

export function plannedSlate(ctx: SimContext, saveSeed: string, year: number, playerStudioId: string, startYear: number, hands: ChangedHands = {}): BackgroundFilm[] {
  const all = Object.values(ctx.db.planned_films);
  const elsewhere = new Set([...(hands.moved ?? []).map((m) => m.planId), ...(hands.taken ?? [])]);
  return [...plannedFilms(ctx, saveSeed, all.filter((f) => f.year === year && !elsewhere.has(f.id) && !ownsPlanned(ctx.db, playerStudioId, f)), startYear), ...movedFilms(ctx, saveSeed, year, startYear, hands)]
    .sort((x, y) => x.record.week - y.record.week || x.record.id.localeCompare(y.record.id));
}

/** Films that changed hands, in the year they now open. */
function movedFilms(ctx: SimContext, saveSeed: string, year: number, startYear: number, hands: ChangedHands): BackgroundFilm[] {
  return plannedFilms(ctx, saveSeed, (hands.moved ?? []).filter((m) => m.year === year)
    .flatMap((m) => { const f = ctx.db.planned_films[m.planId]; return f ? [{ ...f, studioId: m.studioId, year: m.year, week: m.week }] : []; }), startYear);
}

function plannedFilms(ctx: SimContext, saveSeed: string, films: PlannedFilm[], startYear: number): BackgroundFilm[] {
  const b = ctx.cfg.boxOffice;
  const a = ctx.cfg.audience;
  return films.map((f) => {
      const year = f.year;
      const genre = ctx.db.genres[f.genre]!;
      const rng = new Rng(`${saveSeed}:planned:${f.id}`);
      const quality = clamp(rng.normal(b.backgroundQualityMean, b.backgroundQualitySd), 5, 98);
      const criticScore = Math.round(clamp(quality + genre.criticBias + rng.normal(0, 7), 1, b.backgroundCriticMax));
      const audienceScore = Math.round(clamp(a.base + a.qualityWeight * quality + a.entertainmentWeight * rng.normal(60, 10) + rng.normal(0, a.noiseSd), 1, 100));
      const budgetRatio = Math.exp(rng.normal(0, 0.25));
      const rolled = clamp(Math.exp(rng.normal(0, 0.35)), 0.4, 2.5);
      const normal = budgetNeeded(ctx, genre, 1, year);
      const scope = f.budget ? impliedScope(f.budget / budgetRatio, normal) : rolled;
      const budget = f.budget ?? Math.round(budgetNeeded(ctx, genre, scope, year) * budgetRatio);
      const lead = f.credits.find((c) => c.role === 'lead' || c.role === 'voice');
      const known = lead?.personId ? ctx.db.actors[lead.personId] : undefined;
      const usual = clamp(rng.normal(b.backgroundDrawMean, b.backgroundDrawSd), 1, 100);
      // Fame as the game opened: the calendar is worked out ahead, so it can't follow what happens to people later.
      const leadDraw = known ? personStatsAt(ctx.cfg, known, { year: startYear, week: 1 }).stats.draw ?? usual : Math.min(usual, b.plannedFilms!.unknownLeadMax);
      const usualCrowd = normalCrowding(ctx, seasonFactor(ctx, f.week));
      const bo = computeBoxOffice(ctx, {
        year, week: f.week, genre, criticScore, audienceScore, leadDraw,
        franchiseFanbase: 0, fanReactionPct: 0, hypePct: 0, inspired: false,
        marketingSpend: typicalMarketing(ctx, genre, year) * scope * Math.exp(rng.normal(0, 0.4)),
        budgetRatio, scope, distribution: ctx.db.studios[f.studioId]?.distribution ?? { domestic: 50, international: 40 },
        crowdingBefore: usualCrowd, crowdingAfter: usualCrowd,
      }, rng);
      const record: FilmRecord = {
        id: f.id, title: f.title, year, week: f.week, studioId: f.studioId, genre: genre.id,
        rating: f.rating ?? rateContent(ctx, genreContent(genre), year), budget,
        opening: bo.openingWeekend, domestic: bo.domestic, international: bo.international, criticScore, audienceScore, legacy: 0, credits: [], source: 'background',
      };
      return { record, strength: competitorStrength(ctx, bo.openingWeekend, year) };
    });
}

/** A finished film as it would have done with other people: rolled like a rival's film of its own budget, with its lead as famous as they were that year. */
export const rollFinished = (ctx: SimContext, saveSeed: string, f: PlannedFilm): FilmRecord => plannedFilms(ctx, saveSeed, [f], f.year)[0]!.record;
