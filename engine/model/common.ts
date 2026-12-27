import { z } from 'zod';

/** 1–100 visible/hidden stat. */
export const Stat = z.number().int().min(1).max(100);
/** 0–100 score or meter (critic score, brand axis, prestige). */
export const Score = z.number().min(0).max(100);
/** Signed bonus/penalty, e.g. genre affinity. */
export const Bonus = z.number().int().min(-50).max(50);

export const Year = z.number().int().min(1880).max(2200);
/** When a story or character first appeared: some are centuries old. */
export const OldYear = z.number().int().min(1).max(2200);
export const Week = z.number().int().min(1).max(52);

/**
 * Money. Data files store money in "that year's dollars":
 *  - historical films: dollars of the film's release year
 *  - salaries, studio cash, typical budgets: dollars of the pack's `currencyYear`
 * The engine converts with the price indices in config/balance.json.
 */
export const Money = z.number().nonnegative();

/**
 * Namespaced id: `<pack>:<type>.<slug>`, e.g. `base:actor.dana_whitlock`.
 * The pack prefix keeps two packs from colliding by accident.
 */
export const ID_PATTERN = /^[a-z0-9_-]+:[a-z_]+\.[a-z0-9_.-]+$/;
export const Id = z.string().regex(ID_PATTERN, 'id must look like pack:type.slug');

/** Parse the parts of an id. Returns null if malformed. */
export function parseId(id: string): { pack: string; type: string; slug: string } | null {
  if (!ID_PATTERN.test(id)) return null;
  const colon = id.indexOf(':');
  const dot = id.indexOf('.', colon);
  return { pack: id.slice(0, colon), type: id.slice(colon + 1, dot), slug: id.slice(dot + 1) };
}

/** Free-form extension bag. The engine ignores keys it does not know (future features, mods). */
export const Ext = z.record(z.string(), z.unknown()).optional();

export const Gender = z.enum(['female', 'male', 'nonbinary']);

/** Career shape. See engine/sim/aging.ts and config/balance.json → aging.curves. */
export const CareerCurve = z.enum(['early_bloomer', 'steady', 'late_bloomer']);
export type CareerCurve = z.infer<typeof CareerCurve>;

/** MPA-style ratings. "NR" = unrated / not submitted. Era availability is a rules concern, not a schema one. */
export const Rating = z.enum(['G', 'PG', 'PG-13', 'R', 'NC-17', 'X', 'NR']);
export type Rating = z.infer<typeof Rating>;

export const HexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'expected #rrggbb');

/** Map of genre id → bonus. Keys are checked against loaded genres by the reference validator. */
export const GenreBonusMap = z.record(z.string(), Bonus);
