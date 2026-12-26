/**
 * Difficulty (step 8a). Each game carries its own settings in the save; they are applied to a
 * per-game copy of the balance numbers, so the rest of the engine reads `ctx.cfg` as always.
 * Normal changes nothing: a save without settings plays exactly as before.
 */
import type { BalanceConfig } from '../config';

export type Preset = 'easy' | 'normal' | 'hard' | 'custom';
export type RivalLevel = 'low' | 'normal' | 'high';
export type ScandalLevel = 'off' | 'normal' | 'high';
export type Patience = 'patient' | 'normal' | 'impatient';
export type HiddenStats = 'wide' | 'normal' | 'narrow' | 'shown';
export type NetLevel = 'none' | 'standard' | 'big';
export type Firing = 'never' | 'warned' | 'zero';

export interface Difficulty {
  preset: Preset;
  /** Multiplies starting cash. */
  cash: number;
  rivals: RivalLevel;
  /** Multiplies the chances of shoot trouble, over-budget days, overruns and post delays. */
  events: number;
  scandals: ScandalLevel;
  patience: Patience;
  hiddenStats: HiddenStats;
  net: NetLevel;
  firing: Firing;
  /** Free Play: no board goals, no firing. */
  freePlay: boolean;
  /** Job security: the board never fires you, whatever the difficulty. */
  jobSecurity: boolean;
  /** Star fame, directors' skills and actors' fees cut, in packs that have the numbers for it (world/universe.ts). Left out: usual. */
  stars?: 'usual' | 'scarce' | undefined;
}

/** A preset's full settings. */
export function presetDifficulty(cfg: BalanceConfig, preset: Exclude<Preset, 'custom'>, extra: Partial<Pick<Difficulty, 'freePlay' | 'jobSecurity'>> = {}): Difficulty {
  return { preset, ...cfg.difficulty.presets[preset]!, freePlay: false, jobSecurity: false, ...extra };
}

/** The settings in force for a save: its own, else Normal. */
export function difficultyOf(cfg: BalanceConfig, settings: { difficulty?: Difficulty } | undefined): Difficulty {
  return settings?.difficulty ?? presetDifficulty(cfg, 'normal');
}

/** How the board may fire you under these settings. */
export function firingRule(d: Difficulty): Firing {
  return d.freePlay || d.jobSecurity ? 'never' : d.firing;
}

/** The safety net under these settings (Free Play always has at least the standard net). */
export function netLevel(d: Difficulty): NetLevel {
  return d.freePlay && d.net === 'none' ? 'standard' : d.net;
}

const isNormal = (cfg: BalanceConfig, d: Difficulty) => {
  const n = cfg.difficulty.presets.normal!;
  return !d.freePlay && d.cash === n.cash && d.rivals === n.rivals && d.events === n.events && d.scandals === n.scandals
    && d.patience === n.patience && d.hiddenStats === n.hiddenStats && firingRule(d) === cfg.board.firing;
};

/** On numbers that already have a difficulty applied: a week applies its settings again whenever somebody's fame changes, and must not count them twice. */
const APPLIED = Symbol('difficulty');
const cache = new WeakMap<BalanceConfig, Map<string, BalanceConfig>>();

/** The balance numbers for a game played at this difficulty. Cached; Normal returns `cfg` itself. */
export function difficultyConfig(cfg: BalanceConfig, d: Difficulty): BalanceConfig {
  if (APPLIED in cfg || isNormal(cfg, d)) return cfg;
  let byKey = cache.get(cfg);
  if (!byKey) cache.set(cfg, (byKey = new Map()));
  const key = JSON.stringify(d);
  const hit = byKey.get(key);
  if (hit) return hit;
  const c: BalanceConfig = Object.assign(JSON.parse(JSON.stringify(cfg)), { [APPLIED]: true });
  const D = cfg.difficulty;
  c.boxOffice.releasesPerWeek *= D.rivals[d.rivals];
  const e = d.events;
  c.quality.events.troubledBaseChance *= e;
  c.quality.events.troubledRiskChance *= e;
  c.production.incidents.overage.chance = Math.min(1, c.production.incidents.overage.chance * e);
  c.production.post.overrun.base *= e;
  c.production.post.overrun.professionalismScale *= e;
  c.production.post.postDelay.base *= e;
  c.production.post.postDelay.spectacleScale *= e;
  const sc = D.scandals[d.scandals];
  c.production.incidents.troubleWeights.clash *= sc;
  c.production.incidents.troubleWeights.walkout *= sc;
  c.board.lossScale = D.patience[d.patience];
  c.board.firing = firingRule(d);
  if (d.freePlay) c.board.enabled = false;
  c.discovery.initialRangeWidth = Math.min(100, cfg.discovery.initialRangeWidth * D.hiddenStats[d.hiddenStats]);
  byKey.set(key, c);
  return c;
}
