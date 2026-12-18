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
  discovery: z.object({ initialRangeWidth: z.number().min(0).max(100) }),
  history: z.object({ keepWeeklyYears: z.number().int().min(0).max(50) }),
});
export type BalanceConfig = z.infer<typeof BalanceConfig>;

/** The shipped balance config, validated at import time. Pass a modified copy to engine functions to experiment. */
export const defaultBalance: BalanceConfig = BalanceConfig.parse(rawBalance);
