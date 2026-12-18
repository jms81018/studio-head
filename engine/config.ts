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
  discovery: z.object({ initialRangeWidth: z.number().min(0).max(100) }),
  history: z.object({ keepWeeklyYears: z.number().int().min(0).max(50) }),
});
export type BalanceConfig = z.infer<typeof BalanceConfig>;

/** The shipped balance config, validated at import time. Pass a modified copy to engine functions to experiment. */
export const defaultBalance: BalanceConfig = BalanceConfig.parse(rawBalance);
