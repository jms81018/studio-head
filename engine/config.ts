import { z } from 'zod';
import rawBalance from '../config/balance.json';

const CurvePreset = z.object({
  peakAge: z.number().min(10).max(90),
  plateauYears: z.number().min(0).max(40),
  riseStart: z.number().min(0.1).max(1),
  declineMultiplier: z.number().min(0).max(5),
});

const StatClass = z.enum(['physical', 'persona', 'fame', 'craft']);
export type StatClass = z.infer<typeof StatClass>;

const PriceIndex = z.object({
  keyframes: z.record(z.string().regex(/^\d{4}$/), z.number().positive()),
  tailRate: z.number().min(0).max(0.5),
});

export const BalanceConfig = z.object({
  aging: z.object({
    curves: z.object({ early_bloomer: CurvePreset, steady: CurvePreset, late_bloomer: CurvePreset }),
    statClass: z.record(z.string(), StatClass),
    declinePerYear: z.record(StatClass, z.number().min(0).max(1)),
    declineAcceleration: z.number().min(0).max(0.1),
    physicalPeakAgeCap: z.number().min(10).max(90),
    floor: z.number().min(0).max(1),
  }),
  economy: z.object({
    baseYear: z.number().int(),
    ticketPrice: PriceIndex,
    productionCost: PriceIndex,
  }),
  quality: z.object({
    director: z.object({
      weights: z.object({ craft: z.number(), vision: z.number(), actorDirection: z.number() }),
      genreAffinityPoints: z.number(),
      liftShare: z.number().min(0).max(1),
      dragShare: z.number().min(0).max(1),
      inconsistencySd: z.number().min(0),
    }),
    cast: z.object({
      groupWeights: z.object({ lead: z.number(), voice: z.number(), supporting: z.number(), cameo: z.number() }),
      genreAffinityPoints: z.number(),
      directorInfluence: z.number().min(0).max(1),
      neutral: z.number().min(0).max(100),
      impactAbove: z.number().min(0),
      impactBelow: z.number().min(0),
      storyGate: z.number().min(1).max(100),
      inconsistencySd: z.number().min(0),
      maxPenalty: z.number().min(0),
      againstType: z.object({
        fitBelow: z.number().min(0).max(100),
        penalty: z.number(),
        sd: z.number().min(0),
        baseChance: z.number().min(0).max(1),
        rangeBonus: z.number(),
        maxChance: z.number().min(0).max(1),
        inspiredLift: z.number(),
      }),
    }),
    budget: z.object({
      underfundPenalty: z.number().min(0),
      spectacleBase: z.number().min(0),
      overfundBonus: z.number().min(0),
      overfundCap: z.number().min(1),
    }),
    noiseSd: z.number().min(0),
    events: z.object({
      magicChance: z.number().min(0).max(1),
      magicBonus: z.number(),
      troubledBaseChance: z.number().min(0).max(1),
      troubledRiskChance: z.number().min(0).max(1),
      troubledPenalty: z.number(),
    }),
  }),
  salary: z.object({
    minFee: z.number().min(0), maxFee: z.number().min(0), drawExponent: z.number().min(0.5), egoPremium: z.number(),
    clampMin: z.number().min(0), clampMax: z.number().min(1),
    roleShare: z.object({ lead: z.number(), voice: z.number(), supporting: z.number(), cameo: z.number() }),
    directorMinFee: z.number().min(0), directorMaxFee: z.number().min(0), directorExponent: z.number().min(0.5),
  }),
  pitch: z.object({
    qualityMean: z.number(), qualitySd: z.number().min(0), qualityMin: z.number(), qualityMax: z.number(),
    scopeSigma: z.number().min(0), scopeMin: z.number().min(0.1), scopeMax: z.number(),
    coverageSd: z.number().min(0),
    grades: z.array(z.tuple([z.number(), z.string()])).min(1),
  }),
  beats: z.object({ free: z.number().int().min(0), crowdingPenalty: z.number().min(0) }),
  critics: z.object({
    auteurThreshold: z.number(), starThreshold: z.number(), inspiredBonus: z.number(),
    tiers: z.object({ rave: z.number(), positive: z.number(), mixed: z.number() }),
  }),
  audience: z.object({
    base: z.number(), qualityWeight: z.number(), entertainmentWeight: z.number(),
    entertainmentMix: z.object({ charisma: z.number(), commercial: z.number(), spectacle: z.number() }),
    starWeight: z.number(), inspiredBonus: z.number(), noiseSd: z.number().min(0),
  }),
  boxOffice: z.object({
    baseOpening: z.number().positive(),
    season: z.record(z.string().regex(/^\d+$/), z.number().positive()),
    starWeight: z.number(), franchiseWeight: z.number(),
    criticsOpeningWeight: z.number(), criticsLegsWeight: z.number(),
    marketingTypicalShare: z.number().positive(), marketingCurve: z.number().positive(), marketingFloor: z.number().min(0),
    spectacleWeight: z.number(), distributionReference: z.number(), distributionWeight: z.number(), inspiredBuzz: z.number(),
    competitionWeight: z.number().min(0), releasesPerWeek: z.number().positive(), overlap: z.array(z.number().min(0)).min(1),
    luckSigma: z.number().min(0),
    legsBase: z.number().positive(), legsAudienceWeight: z.number(), legsSigma: z.number().min(0), legsMin: z.number().positive(), legsMax: z.number().positive(),
    openingWeekendShareOfWeek: z.number().min(0.1).max(1),
    internationalRatio: z.record(z.string().regex(/^\d{4}$/), z.number().min(0)),
    internationalDistributionWeight: z.number(), internationalStarWeight: z.number(), internationalSigma: z.number().min(0),
    studioShareDomestic: z.number().min(0).max(1), studioShareInternational: z.number().min(0).max(1),
    ancillaryShare: z.record(z.string().regex(/^\d{4}$/), z.number().min(0)),
    backgroundQualityMean: z.number(), backgroundQualitySd: z.number().min(0), backgroundDrawMean: z.number(), backgroundDrawSd: z.number().min(0),
  }),
  results: z.object({
    verdicts: z.array(z.tuple([z.number(), z.string()])).min(1),
    flopBelow: z.number(), flopMin: z.number(), flopMax: z.number(),
    hitFrom: z.number(), hitMin: z.number(), hitMax: z.number(),
    supportingShare: z.number(), inspiredDraw: z.number(),
    legacyCritic: z.number(), legacyAudience: z.number(), legacyBoxOffice: z.number(), eraTypicalOpenings: z.number().positive(),
    legacyInspired: z.number(), legacyMagic: z.number(),
    revealConsistency: z.number().min(0).max(1), revealProfessionalism: z.number().min(0).max(1), revealTroubled: z.number().min(0).max(1),
  }),
  discovery: z.object({ initialRangeWidth: z.number().min(0).max(100) }),
  history: z.object({ keepWeeklyYears: z.number().int().min(0).max(50) }),
});
export type BalanceConfig = z.infer<typeof BalanceConfig>;

/** The shipped balance config, validated at import time. Pass a modified copy to engine functions to experiment. */
export const defaultBalance: BalanceConfig = BalanceConfig.parse(rawBalance);
