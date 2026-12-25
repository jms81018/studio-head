import type { Genre, Studio } from '../model/entities';
import type { Rng } from '../rng/rng';
import { convertMoney, priceIndex } from './economy';
import { budgetNeeded, type SimContext } from './quality';
import { clamp, keyframes } from './util';

export interface BoxOfficeInputs {
  year: number;
  week: number;
  genre: Genre;
  criticScore: number;
  audienceScore: number;
  /** Average current draw of the leads (voice leads in animation). */
  leadDraw: number;
  /** 0 unless the film is a sequel in a franchise. */
  franchiseFanbase: number;
  fanReactionPct: number;
  hypePct: number;
  inspired: boolean;
  marketingSpend: number;
  budgetRatio: number;
  /** Production size against the genre's usual one (1 = usual). */
  scope?: number;
  distribution: { domestic: number; international: number };
  /** Competitors released in the weeks before/at release, and after. See crowding(). */
  crowdingBefore: number;
  crowdingAfter: number;
  /** Step 8b: who can see it and brand fit, against the genre's usual rating (1 = no change). */
  ratingMultiplier?: number;
  /** Step 8c: trailer timing and press tours (1 = a normal campaign). */
  campaignMultiplier?: number;
  /** Known characters from the pool. */
  knownMultiplier?: number;
  /** Being a version of something anyone can film. */
  versionMultiplier?: number;
  /** Not a wide release (play/pattern.ts): times the opening and the run, and the share of the usual campaign it needs. */
  pattern?: { open: number; run: number; marketing: number };
  /** How long it runs (sim/length.ts): times the opening and the run. */
  showings?: { open: number; run: number } | undefined;
  /** Overseas opens later: what the overseas gross is multiplied by, once the opening at home is known. */
  overseas?: (opening: number) => number;
}

export interface BoxOfficeResult {
  openingWeekend: number;
  /** Domestic gross per week, week 1 first. */
  weekly: number[];
  domestic: number;
  international: number;
  legs: number;
  /** Every multiplier that went into the opening and legs, for "why did it do that?" screens. */
  factors: Record<string, number>;
}

/** Market size multiplier for a week of the year. */
export function seasonFactor(ctx: SimContext, week: number): number {
  return keyframes(ctx.cfg.boxOffice.season, week);
}

/** The marketing spend the genre normally gets, in that year's dollars. */
export function typicalMarketing(ctx: SimContext, genre: Genre, year: number): number {
  return budgetNeeded(ctx, genre, 1, year) * ctx.cfg.boxOffice.marketingTypicalShare;
}

/** How many tickets a film can sell in a given era, relative to the base year (wide releases on more screens). */
export function marketSize(ctx: SimContext, year: number): number {
  return keyframes(ctx.cfg.boxOffice.marketSize, year);
}

export const openingLed = (ctx: SimContext) => (ctx.universe?.boxOffice === 'opening_led' ? ctx.cfg.boxOffice.openingLed : undefined);

/** How front-loaded openings are in a year (1 = as in the base game). It moves money to the first weekend; the total stays the same. */
export function frontLoad(ctx: SimContext, year: number, genreId?: string): number {
  const o = openingLed(ctx);
  return o ? Math.pow(keyframes(o.frontLoad, year), (genreId ? o.genreFront[genreId] : undefined) ?? 1) : 1;
}

/** Normalized strength of a film for competition purposes: its opening relative to a baseline opening that year. */
export function competitorStrength(ctx: SimContext, openingWeekend: number, year: number): number {
  return openingWeekend / (ctx.cfg.boxOffice.baseOpening * frontLoad(ctx, year) * marketSize(ctx, year) * priceIndex(ctx.cfg, 'ticketPrice', year) / priceIndex(ctx.cfg, 'ticketPrice', ctx.cfg.economy.baseYear));
}

/** How crowded the release window is, from other films' release weeks and strengths. */
export function crowding(ctx: SimContext, competitors: readonly { week: number; strength: number }[], week: number) {
  const ov = ctx.cfg.boxOffice.overlap;
  let before = 0;
  let after = 0;
  for (const c of competitors) {
    const d = week - c.week;
    if (d >= 0 && d < ov.length) before += c.strength * ov[d]!;
    else if (d < 0 && -d < ov.length) after += c.strength * ov[-d]!;
  }
  return { before, after };
}

/** Crowding in an ordinary week, so competition is measured relative to normal. */
export function normalCrowding(ctx: SimContext, season: number) {
  const b = ctx.cfg.boxOffice;
  return b.releasesPerWeek * season * b.overlap.reduce((s, x) => s + x, 0);
}

/** What the names on the poster are worth to a wide opening (1 = a lead of draw 50). */
export function bigName(ctx: SimContext, leadDraw: number, year: number): number {
  const led = openingLed(ctx);
  return Math.exp((led ? keyframes(led.starPull, year) : 1) * ctx.cfg.boxOffice.starWeight * (leadDraw - 50) / 50);
}

export function computeBoxOffice(ctx: SimContext, x: BoxOfficeInputs, rng: Rng): BoxOfficeResult {
  const b = ctx.cfg.boxOffice;
  const tix = priceIndex(ctx.cfg, 'ticketPrice', x.year) / priceIndex(ctx.cfg, 'ticketPrice', ctx.cfg.economy.baseYear);
  const season = seasonFactor(ctx, x.week);
  const led = openingLed(ctx);
  const starPull = led ? keyframes(led.starPull, x.year) : 1;
  const qualityPull = led ? keyframes(led.qualityPull, x.year) : 1;

  const star = bigName(ctx, x.leadDraw, x.year);
  const franchise = x.franchiseFanbase > 0 ? Math.max(0.5, 1 + b.franchiseWeight * x.franchiseFanbase / 100 + x.fanReactionPct / 100) : 1;
  const reviews = Math.exp(b.criticsOpeningWeight * (x.criticScore - 60) / 40);
  const ratio = x.marketingSpend / Math.max(1, typicalMarketing(ctx, x.genre, x.year) * (x.pattern?.marketing ?? 1));
  const awareness = Math.max(b.marketingFloor, (1 - Math.exp(-b.marketingCurve * ratio)) / (1 - Math.exp(-b.marketingCurve)));
  const spectacle = Math.exp(b.spectacleWeight * x.genre.spectacle * clamp(Math.log2(Math.max(x.budgetRatio, 1e-6)), -1, 1));
  const distribution = 1 + b.distributionWeight * (x.distribution.domestic - b.distributionReference) / 100;
  const hype = Math.max(0.3, 1 + (x.hypePct + (x.inspired ? b.inspiredBuzz : 0)) / 100);
  const normal = normalCrowding(ctx, season);
  const competition = (1 + b.competitionWeight * normal / (season * b.releasesPerWeek)) / (1 + b.competitionWeight * x.crowdingBefore / (season * b.releasesPerWeek));
  const luck = Math.exp(rng.normal(0, b.luckSigma * x.genre.volatility));
  const rating = x.ratingMultiplier ?? 1;
  const campaign = x.campaignMultiplier ?? 1;
  const known = x.knownMultiplier ?? 1;
  const version = x.versionMultiplier ?? 1;

  const market = marketSize(ctx, x.year);
  const scale = led ? Math.pow(clamp(x.scope ?? 1, 1, led.maxSize), keyframes(led.bigFilm, x.year) * (led.bigFilmFloor + (1 - led.bigFilmFloor) * clamp(x.genre.spectacle, 0, 1))) : 1;
  const tasteYears = led?.genreTaste[x.genre.id];
  const taste = tasteYears ? keyframes(tasteYears, x.year) : 1;
  const evenOpening = scale * taste * b.baseOpening * market * tix * season * x.genre.audienceSize * star * franchise * reviews * awareness * spectacle * distribution * hype * competition * luck * rating * campaign * known * version;

  const laterCompetition = (1 + b.competitionWeight * 0.5 * normal / (season * b.releasesPerWeek)) / (1 + b.competitionWeight * 0.5 * x.crowdingAfter / (season * b.releasesPerWeek));
  const evenLegs = clamp(
    b.legsBase * x.genre.legs * Math.exp(qualityPull * b.legsAudienceWeight * (x.audienceScore - 65) / 25) * Math.exp(qualityPull * b.criticsLegsWeight * (x.criticScore - 60) / 40)
      * laterCompetition * Math.exp(rng.normal(0, b.legsSigma)),
    b.legsMin, b.legsMax,
  );
  // Word of mouth, scaled by genre: loved spectacle becomes a phenomenon, small films stay small.
  const breakout = Math.exp(qualityPull * x.genre.breakout * b.breakoutWeight * (x.audienceScore - b.breakoutCenter) / 20);
  const run = evenLegs * breakout;
  const domestic = evenOpening * evenLegs * breakout * (x.pattern?.run ?? 1) * (x.showings?.run ?? 1);
  // Front-loading moves money from the later weeks to the first weekend.
  const front = led ? Math.max(1, Math.min(frontLoad(ctx, x.year, x.genre.id), run / Math.min(run, led.minLegs))) : 1;
  const openingWeekend = evenOpening * front * (x.pattern?.open ?? 1) * (x.showings?.open ?? 1);
  const legs = evenLegs / front;

  const weekly = weeklyRun(ctx, openingWeekend, domestic);

  const intlRatio = keyframes(b.internationalRatio, x.year) * x.genre.internationalAppeal
    * (1 + b.internationalDistributionWeight * (x.distribution.international - b.distributionReference) / 100)
    * Math.exp(starPull * b.internationalStarWeight * (x.leadDraw - 50) / 50)
    * Math.exp(rng.normal(0, b.internationalSigma));
  const international = domestic * Math.max(0, intlRatio) * (x.overseas?.(openingWeekend) ?? 1);

  return {
    openingWeekend: Math.round(openingWeekend),
    weekly,
    domestic: Math.round(domestic),
    international: Math.round(international),
    legs,
    factors: { market, season, genre: x.genre.audienceSize, breakout, star, franchise, reviews, marketing: awareness, spectacle, distribution, hype, competition, luck, rating, campaign, ...(known !== 1 ? { known } : {}), ...(version !== 1 ? { version } : {}), ...(x.showings ? { showings: x.showings.open } : {}), ...(x.pattern ? { pattern: x.pattern.run } : {}), legs, internationalRatio: intlRatio, ticketPrice: tix, ...(led ? { scale, taste, front } : {}) },
  };
}

/**
 * A film's domestic run week by week (rounded): week 1 includes the opening weekend, the rest
 * decays geometrically to the total. Used for every film, so rival releases chart the same way.
 */
export function weeklyRun(ctx: SimContext, openingWeekend: number, domestic: number): number[] {
  const b = ctx.cfg.boxOffice;
  const week1 = Math.min(domestic, openingWeekend / b.openingWeekendShareOfWeek);
  const weekly = [week1];
  const rest = domestic - week1;
  if (rest > 0) {
    const r = clamp(1 - week1 / domestic, 0.05, 0.95); // decay that sums the tail to `rest`
    let w = rest * (1 - r);
    let left = rest;
    while (left > domestic * 0.002 && weekly.length < 60) {
      const amt = Math.min(left, Math.max(w, 1));
      weekly.push(amt);
      left -= amt;
      w *= r;
    }
    if (left > 0) weekly[weekly.length - 1]! += left;
  }
  return weekly.map(Math.round);
}

export interface StudioRevenue {
  /** Studio's share of the domestic and international gross. */
  theatrical: number;
  /** Home video and TV, as an era-dependent share of the domestic gross. */
  ancillary: number;
  total: number;
}

/** The cut a company pays the studio that releases its films (0 for one that releases its own). */
export const distributorCut = (ctx: SimContext, studio: Pick<Studio, 'producer'> | undefined): number => (studio?.producer?.releasedBy ? ctx.cfg.boxOffice.distributorCut : 0);

/** What the studio actually takes home from a film's grosses, after a distributor's `cut` of it. */
/** A distributor's cut, then the partners' part of the rest. */
export const bothCuts = (cut: number, rights?: number): number => (rights ? 1 - (1 - cut) * (1 - rights) : cut);
export function studioRevenue(ctx: SimContext, domestic: number, international: number, year: number, cut = 0): StudioRevenue {
  const b = ctx.cfg.boxOffice;
  const theatrical = (domestic * b.studioShareDomestic + international * b.studioShareInternational) * (1 - cut);
  // Trial switch (absent = off): home video and TV also earn on part of the international gross.
  const intl = b.ancillaryInternationalWeight ? keyframes(b.ancillaryInternationalWeight, year) : 0;
  const ancillary = (domestic + intl * international) * keyframes(b.ancillaryShare, year) * (1 - cut);
  return { theatrical, ancillary, total: theatrical + ancillary };
}

export { convertMoney };
