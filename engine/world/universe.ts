import type { BalanceConfig } from '../config';
import type { LoadResult } from '../content/loader';
import type { Actor, Director } from '../model/entities';
import type { Database, UniverseRules } from '../model/pack';
import { Rng } from '../rng/rng';
import type { SimContext } from '../sim/quality';
import { clamp } from '../sim/util';

/**
 * Universes. The base pack is one; a pack whose manifest has a `universe` block is another, and replaces the
 * base pack's people, studios and films completely (the loader keeps only the neutral content: genres, rules, word lists,
 * invented critics, gossip sources and agents). Exactly one universe is loaded at a time.
 */

/** The hand-made history of the base universe ends in 1984. */
export const FIRST_START_YEAR = 1985;
export const LAST_START_YEAR = 2025;
/** Games open in early March unless the universe says otherwise. */
export const START_WEEK = 10;

export const firstStartYear = (ctx: Pick<SimContext, 'universe'>) => ctx.universe?.startYear ?? FIRST_START_YEAR;
export const startWeek = (ctx: Pick<SimContext, 'universe'>) => ctx.universe?.startWeek ?? START_WEEK;
export const lastStartYear = (ctx: Pick<SimContext, 'universe'>) => Math.max(firstStartYear(ctx), ctx.universe?.lastStartYear ?? LAST_START_YEAR);

/**
 * The balance settings for a universe. Two aging rules apply to "people who debut from the first year of play on"
 * (fame that is earned, and early exits for people who never break through). That year is the universe's own;
 * otherwise real careers from before the start would be marked down as if they were newcomers.
 */
export function universeConfig(cfg: BalanceConfig, u: UniverseRules | undefined): BalanceConfig {
  if (!u) return cfg;
  return {
    ...cfg,
    aging: { ...cfg.aging, ...(cfg.aging.fameRise ? { fameRise: { ...cfg.aging.fameRise, fromDebutYear: u.startYear } } : {}) },
    retirement: { ...cfg.retirement, lowFromDebutYear: u.startYear },
  };
}

/** The engine context for a loaded universe. */
export function contextFor(res: Pick<LoadResult, 'db' | 'currencyYears' | 'universe'>, cfg: BalanceConfig): SimContext {
  const u = res.universe?.rules;
  return { cfg: universeConfig(cfg, u), db: res.db, currencyYears: res.currencyYears, ...(u ? { universe: u } : {}) };
}

/** A hidden trait at exactly this value in a `rollHidden` universe means "not set: roll it". */
export const UNSET_HIDDEN = 50;

const rolledDbs = new WeakMap<Database, Map<string, Database>>();

/**
 * Hidden traits rolled for this save. A pack about real people never says who is difficult: it leaves every hidden trait at
 * 50, and each save draws its own from the same spread as generated people, from the save's seed and the person's id alone.
 * A value a player sets in the editor (anything but 50) is kept.
 */
export function withRolledHidden(ctx: SimContext, saveSeed: string): SimContext {
  if (!ctx.universe?.rollHidden) return ctx;
  // The past is built under "<seed>:world": the same people, so the same traits.
  const seed = saveSeed.replace(/:world$/, '');
  let bySeed = rolledDbs.get(ctx.db);
  if (!bySeed) rolledDbs.set(ctx.db, (bySeed = new Map()));
  let db = bySeed.get(seed);
  if (!db) {
    const roll = <P extends Actor | Director>(people: Record<string, P>): Record<string, P> =>
      Object.fromEntries(Object.entries(people).map(([id, p]) => {
        if (id.startsWith('gen:')) return [id, p];
        const hidden = Object.fromEntries(Object.entries(p.hidden).map(([k, v]) => {
          if (v !== UNSET_HIDDEN) return [k, v];
          const [mean, sd] = SPREAD[k] ?? [50, 15];
          return [k, Math.round(clamp(new Rng(`${seed}:hidden:${id}:${k}`).normal(mean, sd), 1, 100))];
        }));
        return [id, { ...p, hidden } as P];
      }));
    db = { ...ctx.db, actors: roll(ctx.db.actors), directors: roll(ctx.db.directors) };
    if (bySeed.size > 4) bySeed.clear();
    bySeed.set(seed, db);
    rolledDbs.set(db, new Map([[seed, db]]));
  }
  return db === ctx.db ? ctx : { ...ctx, db };
}

/** Mean and spread of each trait, as for generated people (world/talent.ts), but never tied to fame. */
const SPREAD: Record<string, [number, number]> = {
  consistency: [60, 15], ego: [45, 16], leakRisk: [32, 16], professionalism: [66, 15], budgetDiscipline: [58, 16],
};
