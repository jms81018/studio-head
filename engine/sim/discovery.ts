import type { BalanceConfig } from '../config';
import type { DiscoveredStats, KnownRange } from '../model/world';
import { Rng } from '../rng/rng';

/**
 * Hidden stat discovery.
 *
 * The player sees a range, never the value. The true value sits at a RANDOM
 * position inside the range, so the midpoint tells you nothing: a range of
 * 40–100 is as likely to hide a 41 as a 99. Each new result narrows the range,
 * again with the truth placed randomly inside the new, smaller range.
 */

/** Place a range of `width` around `truth` at a uniformly random offset, inside 1–100. */
export function placeRange(rng: Rng, truth: number, width: number): KnownRange {
  const w = Math.max(0, Math.min(99, Math.round(width)));
  const loMin = Math.max(1, truth - w);
  const loMax = Math.min(truth, 100 - w);
  const lo = loMin >= loMax ? loMin : rng.int(loMin, loMax);
  return { lo, hi: lo + w };
}

/**
 * The range a player starts with for one hidden stat of one person.
 * Derived from the save's seed, so it is stable across reloads without being stored.
 */
export function initialRange(cfg: BalanceConfig, saveSeed: string, personId: string, stat: string, truth: number, width = cfg.discovery.initialRangeWidth): KnownRange {
  return placeRange(new Rng(`${saveSeed}|disc|${personId}|${stat}`), truth, width);
}

/** What the player currently knows about one hidden stat. */
export function knownRange(
  cfg: BalanceConfig, discovered: DiscoveredStats, saveSeed: string, personId: string, stat: string, truth: number,
): KnownRange {
  return discovered[personId]?.[stat] ?? initialRange(cfg, saveSeed, personId, stat, truth);
}

/**
 * Narrow a known range after a revealing event. The new range has `newWidth`,
 * lies inside the old one, contains the truth, and sits at a random offset.
 * Returns the old range unchanged if it is already that narrow.
 */
export function narrowRange(rng: Rng, current: KnownRange, truth: number, newWidth: number): KnownRange {
  const w = Math.max(0, Math.round(newWidth));
  if (w >= current.hi - current.lo) return current;
  const loMin = Math.max(current.lo, truth - w, 1);
  const loMax = Math.min(truth, current.hi - w, 100 - w);
  const lo = loMin >= loMax ? Math.min(loMin, truth) : rng.int(loMin, loMax);
  return { lo, hi: lo + w };
}

/** Record a narrowed range in the save's discovery table. */
export function reveal(
  cfg: BalanceConfig, discovered: DiscoveredStats, rng: Rng, saveSeed: string,
  personId: string, stat: string, truth: number, newWidth: number,
): KnownRange {
  const cur = knownRange(cfg, discovered, saveSeed, personId, stat, truth);
  const next = narrowRange(rng, cur, truth, newWidth);
  (discovered[personId] ??= {})[stat] = next;
  return next;
}
