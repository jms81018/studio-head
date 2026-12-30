import type { FilmLength, FilmPlan } from '../model/production';
import type { DiscoveredStats, FilmRecord, GameDate, StatChange } from '../model/world';
import type { Rng } from '../rng/rng';
import { feeScaleOf, starPower } from './parts';
import { filmSize } from './size';
import { personStatsAt } from './aging';
import { generateBackgroundSlate, type BackgroundFilm } from './background';
import { applyBeats, type BeatsOutcome } from './beats';
import { bothCuts, computeBoxOffice, crowding, distributorCut, studioRevenue, type BoxOfficeResult } from './boxoffice';
import { prepEffect } from './prep';
import { lengthOn, lengthPoints, lengthShowings, usualMinutes } from './length';
import { computeQuality, type ProductionOutcome, type QualityBreakdown, type SimContext } from './quality';
import { receive, type Review } from './reception';
import { discoveriesFromFilm, drawChanges, legacyPoints, verdictFor, type Discovery } from './results';
import { actorFee, directorFee } from './salary';
import { hypeMultiplier } from './hype';
import { ratingEffects, type ContentChoice, type RatingEffects } from './ratings';
import { clamp, mean } from './util';
import type { StoryEffect } from './storyscore';

export interface ReleasePlan {
  date: GameDate;
  /** Marketing spend in the release year's dollars. */
  marketing: number;
}

export interface SimulateFilmInput {
  plan: FilmPlan;
  /** Story beat ids the player booked. */
  beatIds: string[];
  release: ReleasePlan;
  /** Set for sequels / franchise entries. */
  franchiseId?: string;
  /** Film id for the history book. Generated from the rng if omitted. */
  filmId?: string;
  /** For hidden-stat discovery. */
  saveSeed?: string;
  discovered?: DiscoveredStats;
  /** What the script cost to buy (see scriptPrice). */
  scriptCost?: number;
  /** Competing releases. Generated around the release week if omitted. */
  competitors?: BackgroundFilm[];
  /**
   * Live production (engine/play/incidents.ts): the shoot's problems and their fixes replace the
   * troubled/lightning roll, and contingency left over (negative) or overruns (positive) adjust the
   * production cost.
   */
  production?: ProductionOutcome & { costAdjust: number };
  /** Content levels chosen at greenlight (step 8b); omitted = the genre's usual content. */
  content?: ContentChoice;
  /** What the booked story is worth against the script's own (play/storyscore.ts). Omitted = the script's own story. */
  story?: StoryEffect;
  /** Step 8c: hype points from the trailer's timing and press tours, and what the tours cost. Omitted = a normal campaign. */
  campaign?: { points: number; tourCost: number };
  /** What its known characters do to the opening. Omitted = nobody known. */
  known?: number;
  /** Being a version of a public work: a share on the opening, audience points. */
  version?: { open: number; audience: number };
  /** What partners in the rights take of its earnings. */
  rightsCut?: number;
  /** Not a wide release (play/pattern.ts). */
  pattern?: { open: number; run: number; marketing: number };
  /** Overseas opens later (play/run.ts): the effect on it, from the opening at home and the audience score. */
  overseas?: (opening: number, audience: number) => number;
  /** What a partner in the film paid in (play/cofinance.ts): off our cost. Its share of the income is in rightsCut. */
  partnerPaid?: number;
  /** What was decided in the edit (play/edit.ts), in points. */
  edit?: { quality: number; critics: number; audience: number };
  /** The reviews are already out: a platform release's, from its first cities. */
  notices?: { criticScore: number; audienceScore: number; reviews: Review[] };
}

export interface Fee {
  personId: string;
  role: string;
  fee: number;
}

export interface FilmResult {
  title: string;
  quality: QualityBreakdown;
  /** Its running time and what it did, in points, when it wasn't the usual one. */
  length?: FilmLength & { audience: number; critics: number };
  beats: BeatsOutcome;
  /** Final hidden quality after story beats. */
  finalQuality: number;
  /** Content, rating and its effects against the genre's usual rating (step 8b). */
  rating: RatingEffects;
  reviews: Review[];
  criticScore: number;
  audienceScore: number;
  /** Average current draw of the leads at release. */
  leadDraw: number;
  boxOffice: BoxOfficeResult;
  worldwide: number;
  costs: { script: number; production: number; fees: Fee[]; feesTotal: number; marketing: number; total: number };
  revenue: number;
  revenueSplit: { theatrical: number; ancillary: number };
  profit: number;
  roi: number;
  verdict: string;
  legacy: number;
  /** Permanent stat changes to append to the save (draw after hits and flops, inspired turns). */
  statChanges: StatChange[];
  /** Hidden-stat ranges the player learned. */
  discoveries: Discovery[];
  record: FilmRecord;
  competitors: BackgroundFilm[];
}

/**
 * One film from a developed script to final results. Pure: reads the context,
 * draws from the rng, returns everything; the caller applies changes to the save.
 */
/**
 * The quality a film will come out with, before it opens: the same first draws simulateFilm makes, so with
 * the film's own stream it is exact (a test screening reads it with noise on top).
 */
export function previewQuality(ctx: SimContext, input: Pick<SimulateFilmInput, 'plan' | 'beatIds' | 'production' | 'franchiseId' | 'story'>, rng: Rng): number {
  const genre = ctx.db.genres[input.plan.script.genre];
  if (!genre) throw new Error(`unknown genre ${input.plan.script.genre}`);
  const quality = computeQuality(ctx, input.plan, rng, input.production);
  const beats = applyBeats(ctx, input.beatIds, genre.id, !!(input.franchiseId && ctx.db.franchises[input.franchiseId]), quality.directorExecution, rng);
  return Math.round(clamp(quality.quality + bookedQuality(ctx, beats.qualityTotal, input.story), 1, 100));
}

/** The older beats and the booked story together, never more than the limit either way. Without a booked story: as always. */
const bookedQuality = (ctx: SimContext, beats: number, story: StoryEffect | undefined) =>
  story ? clamp(beats + story.quality, -ctx.cfg.story.score.max, ctx.cfg.story.score.max) : beats;

export function simulateFilm(ctx: SimContext, input: SimulateFilmInput, rng: Rng): FilmResult {
  const { plan, release } = input;
  const db = ctx.db;
  const genre = db.genres[plan.script.genre];
  if (!genre) throw new Error(`unknown genre ${plan.script.genre}`);
  const director = db.directors[plan.directorId];
  if (!director) throw new Error(`unknown director ${plan.directorId}`);
  const studio = db.studios[plan.studioId];
  if (!studio) throw new Error(`unknown studio ${plan.studioId}`);
  const franchise = input.franchiseId ? db.franchises[input.franchiseId] : undefined;

  // 1. Production
  const quality = computeQuality(ctx, plan, rng, input.production);
  const beats = applyBeats(ctx, input.beatIds, genre.id, !!franchise, quality.directorExecution, rng);
  const finalQuality = Math.round(clamp(quality.quality + bookedQuality(ctx, beats.qualityTotal, input.story) + (input.edit?.quality ?? 0), 1, 100));

  const ratingFx = ratingEffects(ctx, genre, studio, input.content, [...input.beatIds, ...(input.story?.content ?? [])], release.date.year);

  // 2. Who's on the poster (leads, else voice leads, else anyone)
  const { leads, draw: leadDraw, charisma: leadCharisma } = starPower(ctx, plan.cast, release.date);
  const leadName = leads[0] ? (leads[0].name.billing ?? `${leads[0].name.first} ${leads[0].name.last}`) : 'the cast';
  const dNow = personStatsAt(ctx.cfg, director, plan.shootDate, ctx.statChanges).stats;
  const inspired = quality.performances.some((p) => p.inspired);
  const failedGamble = quality.performances.some((p) => p.againstType && !p.inspired);

  // 3. Reviews and audiences
  const prep = prepEffect(ctx, plan.prep);
  const long = lengthPoints(ctx, plan.script, finalQuality);
  const shift = prep.critics + (input.edit?.critics ?? 0) + long.critics;
  const critics = shift ? Object.fromEntries(Object.keys(db.critics).map((id) => [id, shift + (input.story?.critics[id] ?? 0)])) : input.story?.critics;
  const usualRun = usualMinutes(ctx, plan.script, release.date.year);
  const fresh = receive(ctx, {
    minutes: plan.script.length?.minutes ?? plan.script.written ?? usualRun, usualMinutes: usualRun,
    title: plan.script.title, genre, year: release.date.year, quality: finalQuality,
    directorVision: dNow.vision!, directorCommercial: dNow.commercial!, directorName: `${director.name.first} ${director.name.last}`,
    leadName, leadDraw, leadCharisma, budgetRatio: quality.budgetRatio, inspired, failedGamble, beatAudience: beats.audience + (input.story?.audience ?? 0) + (input.version?.audience ?? 0) + prep.audience + (input.edit?.audience ?? 0) + long.audience, ratingFx, ...(critics ? { storyCritics: critics } : {}),
  }, rng);
  const reception = input.notices ? { ...fresh, ...input.notices } : fresh;

  // 4. The release window
  const competitors = input.competitors ?? generateBackgroundSlate(ctx, rng, {
    year: release.date.year, fromWeek: release.date.week - 3, toWeek: release.date.week + 3, excludeStudioId: studio.id,
  });
  const crowd = crowding(ctx, competitors.map((c) => ({ week: c.record.week, strength: c.strength })), release.date.week);

  // 5. Box office
  const boxOffice = computeBoxOffice(ctx, {
    year: release.date.year, week: release.date.week, genre,
    criticScore: reception.criticScore, audienceScore: reception.audienceScore,
    leadDraw, franchiseFanbase: franchise?.fanbase ?? 0, fanReactionPct: beats.fanReactionPct, hypePct: beats.hypePct, inspired,
    marketingSpend: release.marketing, budgetRatio: quality.budgetRatio, scope: filmSize(ctx, genre, plan.script.scope, plan.cast, plan.directorId, plan.shootDate), distribution: studio.distribution,
    crowdingBefore: crowd.before, crowdingAfter: crowd.after, ratingMultiplier: ratingFx.reach * (1 + ratingFx.brandPct / 100),
    campaignMultiplier: hypeMultiplier(ctx, input.campaign?.points ?? 0), ...(input.known ? { knownMultiplier: input.known } : {}), ...(input.version ? { versionMultiplier: 1 + input.version.open } : {}), ...(input.pattern ? { pattern: input.pattern } : {}), showings: lengthShowings(ctx, plan.script), ...((o) => (o ? { overseas: (opening: number) => o(opening, reception.audienceScore) } : {}))(input.overseas),
  }, rng);
  const worldwide = boxOffice.domestic + boxOffice.international;

  // 6. Money
  const roles = plan.cast.map((c) => c.role);
  const fees: Fee[] = plan.cast
    .map((c) => ({ personId: c.personId, role: c.role, actor: db.actors[c.personId] }))
    .filter((c) => c.actor)
    .map((c) => ({ personId: c.personId, role: c.role, fee: actorFee(ctx, c.actor!, c.role, plan.shootDate, feeScaleOf(ctx, c.actor, c.role, roles, plan.shootDate)) }));
  fees.push({ personId: director.id, role: 'director', fee: directorFee(ctx, director, plan.shootDate) });
  const feesTotal = fees.reduce((s, f) => s + f.fee, 0);
  const scriptCost = input.scriptCost ?? 0;
  const productionCost = plan.budget + (input.production?.costAdjust ?? 0);
  const marketingCost = release.marketing + (input.campaign?.tourCost ?? 0);
  const totalCost = scriptCost + productionCost + feesTotal + marketingCost - (input.partnerPaid ?? 0);
  const rev = studioRevenue(ctx, boxOffice.domestic, boxOffice.international, release.date.year, bothCuts(distributorCut(ctx, studio), input.rightsCut));
  const revenue = rev.total;
  const profit = revenue - totalCost;
  const roi = totalCost > 0 ? revenue / totalCost : 0;
  const verdict = verdictFor(ctx, roi);

  // 7. Aftermath: careers, legacy, what the player learned
  const filmId = input.filmId ?? `film.${release.date.year}.${rng.int(0, 2 ** 31 - 1).toString(36)}`;
  const statChanges = drawChanges(ctx, plan.cast, quality.performances, roi, release.date, filmId, plan.script.title);
  const earned = legacyPoints(ctx, {
    criticScore: reception.criticScore, audienceScore: reception.audienceScore, worldwide, year: release.date.year,
    inspired, magic: quality.event === 'magic',
  });
  const legacy = prep.legacy ? Math.max(0, earned + prep.legacy) : earned;
  const people = [
    { personId: director.id, hidden: personStatsAt(ctx.cfg, director, plan.shootDate, ctx.statChanges).hidden, isDirector: true, isLead: false },
    ...plan.cast.filter((c) => db.actors[c.personId]).map((c) => ({
      personId: c.personId, hidden: personStatsAt(ctx.cfg, db.actors[c.personId]!, plan.shootDate, ctx.statChanges).hidden,
      isDirector: false, isLead: c.role === 'lead' || c.role === 'voice',
    })),
  ];
  const discoveries = discoveriesFromFilm(ctx, input.saveSeed ?? 'nosave', input.discovered ?? {}, rng, people, quality.event === 'troubled');

  const record: FilmRecord = {
    id: filmId,
    title: plan.script.title,
    year: release.date.year,
    week: release.date.week,
    studioId: studio.id,
    genre: genre.id,
    rating: ratingFx.rating,
    budget: plan.budget + feesTotal,
    opening: boxOffice.openingWeekend,
    domestic: boxOffice.domestic,
    international: boxOffice.international,
    criticScore: reception.criticScore,
    audienceScore: reception.audienceScore,
    legacy,
    ...(lengthOn(ctx) || plan.script.written ? { minutes: plan.script.length?.minutes ?? usualMinutes(ctx, plan.script, release.date.year) } : {}),
    franchiseId: franchise?.id,
    credits: [
      { personId: director.id, role: 'director' },
      ...plan.cast.map((c) => ({ personId: c.personId, role: c.role, characterId: c.characterId, ...(c.as ? { as: c.as } : {}) })),
    ],
    source: 'player',
  };

  return {
    title: plan.script.title, quality, ...(plan.script.length && lengthOn(ctx) ? { length: { ...plan.script.length, ...long } } : {}), beats, finalQuality, rating: ratingFx,
    reviews: reception.reviews, criticScore: reception.criticScore, audienceScore: reception.audienceScore, leadDraw,
    boxOffice, worldwide,
    costs: { script: scriptCost, production: productionCost, fees, feesTotal, marketing: marketingCost, total: totalCost },
    revenue, revenueSplit: { theatrical: rev.theatrical, ancillary: rev.ancillary }, profit, roi, verdict, legacy, statChanges, discoveries, record, competitors,
  };
}
