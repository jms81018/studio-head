import type { Genre } from '../model/entities';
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
  distribution: { domestic: number; international: number };
  /** Competitors released in the weeks before/at release, and after. See crowding(). */
  crowdingBefore: number;
  crowdingAfter: number;
  /** Step 8b: who can see it and brand fit, against the genre's usual rating (1 = no change). */
  ratingMultiplier?: number;
  /** Step 8c: trailer timing and press tours (1 = a normal campaign). */
  campaignMultiplier?: number;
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

/** Normalized strength of a film for competition purposes: its opening relative to a baseline opening that year. */
export function competitorStrength(ctx: SimContext, openingWeekend: number, year: number): number {
  return openingWeekend / (ctx.cfg.boxOffice.baseOpening * marketSize(ctx, year) * priceIndex(ctx.cfg, 'ticketPrice', year) / priceIndex(ctx.cfg, 'ticketPrice', ctx.cfg.economy.baseYear));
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

export function computeBoxOffice(ctx: SimContext, x: BoxOfficeInputs, rng: Rng): BoxOfficeResult {
  const b = ctx.cfg.boxOffice;
  const tix = priceIndex(ctx.cfg, 'ticketPrice', x.year) / priceIndex(ctx.cfg, 'ticketPrice', ctx.cfg.economy.baseYear);
  const season = seasonFactor(ctx, x.week);

  const star = Math.exp(b.starWeight * (x.leadDraw - 50) / 50);
  const franchise = x.franchiseFanbase > 0 ? Math.max(0.5, 1 + b.franchiseWeight * x.franchiseFanbase / 100 + x.fanReactionPct / 100) : 1;
  const reviews = Math.exp(b.criticsOpeningWeight * (x.criticScore - 60) / 40);
  const ratio = x.marketingSpend / Math.max(1, typicalMarketing(ctx, x.genre, x.year));
  const awareness = Math.max(b.marketingFloor, (1 - Math.exp(-b.marketingCurve * ratio)) / (1 - Math.exp(-b.marketingCurve)));
  const spectacle = Math.exp(b.spectacleWeight * x.genre.spectacle * clamp(Math.log2(Math.max(x.budgetRatio, 1e-6)), -1, 1));
  const distribution = 1 + b.distributionWeight * (x.distribution.domestic - b.distributionReference) / 100;
  const hype = Math.max(0.3, 1 + (x.hypePct + (x.inspired ? b.inspiredBuzz : 0)) / 100);
  const normal = normalCrowding(ctx, season);
  const competition = (1 + b.competitionWeight * normal / (season * b.releasesPerWeek)) / (1 + b.competitionWeight * x.crowdingBefore / (season * b.releasesPerWeek));
  const luck = Math.exp(rng.normal(0, b.luckSigma * x.genre.volatility));
  const rating = x.ratingMultiplier ?? 1;
  const campaign = x.campaignMultiplier ?? 1;

  const market = marketSize(ctx, x.year);
  const openingWeekend = b.baseOpening * market * tix * season * x.genre.audienceSize * star * franchise * reviews * awareness * spectacle * distribution * hype * competition * luck * rating * campaign;

  const laterCompetition = (1 + b.competitionWeight * 0.5 * normal / (season * b.releasesPerWeek)) / (1 + b.competitionWeight * 0.5 * x.crowdingAfter / (season * b.releasesPerWeek));
  const legs = clamp(
    b.legsBase * x.genre.legs * Math.exp(b.legsAudienceWeight * (x.audienceScore - 65) / 25) * Math.exp(b.criticsLegsWeight * (x.criticScore - 60) / 40)
      * laterCompetition * Math.exp(rng.normal(0, b.legsSigma)),
    b.legsMin, b.legsMax,
  );
  // Word of mouth, scaled by genre: loved spectacle becomes a phenomenon, small films stay small.
  const breakout = Math.exp(x.genre.breakout * b.breakoutWeight * (x.audienceScore - b.breakoutCenter) / 20);
  const domestic = openingWeekend * legs * breakout;

  const weekly = weeklyRun(ctx, openingWeekend, domestic);

  const intlRatio = keyframes(b.internationalRatio, x.year) * x.genre.internationalAppeal
    * (1 + b.internationalDistributionWeight * (x.distribution.international - b.distributionReference) / 100)
    * Math.exp(b.internationalStarWeight * (x.leadDraw - 50) / 50)
    * Math.exp(rng.normal(0, b.internationalSigma));
  const international = domestic * Math.max(0, intlRatio);

  return {
    openingWeekend: Math.round(openingWeekend),
    weekly,
    domestic: Math.round(domestic),
    international: Math.round(international),
    legs,
    factors: { market, season, genre: x.genre.audienceSize, breakout, star, franchise, reviews, marketing: awareness, spectacle, distribution, hype, competition, luck, rating, campaign, legs, internationalRatio: intlRatio, ticketPrice: tix },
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

/** What the studio actually takes home from a film's grosses. */
export function studioRevenue(ctx: SimContext, domestic: number, international: number, year: number): StudioRevenue {
  const b = ctx.cfg.boxOffice;
  const theatrical = domestic * b.studioShareDomestic + international * b.studioShareInternational;
  // Trial switch (absent = off): home video and TV also earn on part of the international gross.
  const intl = b.ancillaryInternationalWeight ? keyframes(b.ancillaryInternationalWeight, year) : 0;
  const ancillary = (domestic + intl * international) * keyframes(b.ancillaryShare, year);
  return { theatrical, ancillary, total: theatrical + ancillary };
}

export { convertMoney };
