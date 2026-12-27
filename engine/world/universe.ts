import type { BalanceConfig } from '../config';
import type { LoadResult } from '../content/loader';
import type { Actor, Director } from '../model/entities';
import type { Database, ScarceStars, UniverseRules } from '../model/pack';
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
    ...withoutBaseSystems(cfg, u),
    aging: { ...cfg.aging, ...(cfg.aging.fameRise ? { fameRise: { ...cfg.aging.fameRise, fromDebutYear: u.startYear } } : {}) },
    retirement: { ...cfg.retirement, lowFromDebutYear: u.startYear },
  };
}

/** The base game's own systems, switched off unless this universe asks for them, and the ones only a universe that asks gets. */
function withoutBaseSystems(cfg: BalanceConfig, u: UniverseRules): BalanceConfig {
  const asked = (names: Record<string, string[]>, want: boolean) => Object.entries(names).filter(([name]) => !!u.systems?.includes(name) === want).flatMap(([, p]) => p);
  let out = cfg as unknown as Record<string, unknown>;
  const set = (o: Record<string, unknown>, [k, ...rest]: string[], v: boolean): Record<string, unknown> => ({ ...o, [k!]: rest.length ? set(o[k!] as Record<string, unknown>, rest, v) : v });
  for (const path of asked(cfg.universes.systems, false)) out = set(out, path.split('.'), false);
  for (const path of asked(cfg.universes.extra, true)) out = set(out, path.split('.'), true);
  return out as unknown as BalanceConfig;
}

/** What scarce stars means in this universe, or undefined where it means nothing (the base game and most packs). */
export function scarceRules(ctx: Pick<SimContext, 'cfg' | 'universe'>): ScarceStars | undefined {
  const u = ctx.universe, c = ctx.cfg.difficulty.scarceStars;
  return u?.scarceStars ?? (u?.boxOffice === 'opening_led' && c.startYears.includes(u.startYear) ? c : undefined);
}

/** On the people of a game that already has the cut, so that applying it again changes nothing. Copies of the database keep it. */
const CUT = Symbol('scarce stars');
const scarceDbs = new WeakMap<Database, Map<string, Database>>();
/**
 * The people of a game played with scarce stars: fame and directors' skills above a line move back towards it, and actors cost less because
 * they bring in less. Nobody passes anybody, and people who arrive later get the same.
 */
export function withScarceStars(ctx: SimContext): SimContext {
  const r = scarceRules(ctx);
  if (!r || CUT in ctx.db) return ctx;
  const key = `${r.above}|${r.keep}|${r.fees}`;
  let by = scarceDbs.get(ctx.db);
  if (!by) scarceDbs.set(ctx.db, (by = new Map()));
  let db = by.get(key);
  if (!db) {
    const cut = (v: number) => (v > r.above ? Math.round(r.above + (v - r.above) * r.keep) : v);
    const each = <P>(people: Record<string, P>, f: (p: P) => P) => Object.fromEntries(Object.entries(people).map(([id, p]) => [id, f(p)]));
    const next = {
      ...ctx.db,
      actors: each(ctx.db.actors, (a) => ({ ...a, stats: { ...a.stats, draw: cut(a.stats.draw) }, salary: { ...a.salary, base: Math.round((a.salary.base * r.fees) / 1000) * 1000 } })),
      [CUT]: true,
      directors: each(ctx.db.directors, (d) => ({ ...d, stats: Object.fromEntries(Object.entries(d.stats).map(([k, v]) => [k, cut(v)])) as Director['stats'] })),
    };
    db = next;
    by.set(key, db);
  }
  return { ...ctx, db };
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
  const potential = ctx.universe && ctx.cfg.aging.newcomerRoll?.enabled ? ctx.cfg.aging.newcomerRoll : undefined;
  if (!ctx.universe || (!ctx.universe.rollHidden && !potential)) return ctx;
  const rollHidden = ctx.universe.rollHidden;
  // The past is built under "<seed>:world": the same people, so the same traits.
  const seed = saveSeed.replace(/:world$/, '');
  const slot = potential ? `${seed}|potential:${potential.luck}:${potential.years}` : seed;
  let bySeed = rolledDbs.get(ctx.db);
  if (!bySeed) rolledDbs.set(ctx.db, (bySeed = new Map()));
  let db = bySeed.get(slot);
  if (!db) {
    const roll = <P extends Actor | Director>(people: Record<string, P>): Record<string, P> =>
      Object.fromEntries(Object.entries(people).map(([id, p]) => {
        if (!rollHidden || id.startsWith('gen:')) return [id, p];
        const hidden = Object.fromEntries(Object.entries(p.hidden).map(([k, v]) => {
          if (v !== UNSET_HIDDEN) return [k, v];
          const [mean, sd] = SPREAD[k] ?? [50, 15];
          return [k, Math.round(clamp(new Rng(`${seed}:hidden:${id}:${k}`).normal(mean, sd), 1, 100))];
        }));
        return [id, { ...p, hidden } as P];
      }));
    const actors = roll(ctx.db.actors);
    db = { ...ctx.db, actors: potential ? rollPotential(actors, seed, ctx.universe.startYear, potential) : actors, directors: roll(ctx.db.directors) };
    if (bySeed.size > 4) bySeed.clear();
    bySeed.set(slot, db);
    rolledDbs.set(db, new Map([[slot, db]]));
  }
  return db === ctx.db ? ctx : { ...ctx, db };
}

/**
 * How famous (aging.newcomerRoll) the people who arrive after the start can get, rolled for this save.
 * Within each group of arrival years the same peaks are handed out again in a new order: where the pack ranks someone, plus luck. So big
 * names still tend to do well, some fizzle, some unknowns break out, and there are exactly as many future stars as before. Skills stay.
 */
export function rollPotential(actors: Record<string, Actor>, seed: string, from: number, o: { luck: number; years: number }): Record<string, Actor> {
  const groups = new Map<number, Actor[]>();
  for (const a of Object.values(actors)) {
    if (a.debutYear < from || a.id.startsWith('gen:')) continue;
    const g = Math.floor((a.debutYear - from) / o.years);
    groups.set(g, [...(groups.get(g) ?? []), a]);
  }
  const out = { ...actors };
  for (const group of groups.values()) {
    const ranked = [...group].sort((a, b) => b.stats.draw - a.stats.draw || (a.id < b.id ? -1 : 1));
    const place = new Map(ranked.map((a, i) => [a.id, i / ranked.length + new Rng(`${seed}:potential:${a.id}`).normal(0, o.luck)]));
    [...ranked].sort((a, b) => place.get(a.id)! - place.get(b.id)!).forEach((a, i) => { out[a.id] = { ...a, stats: { ...a.stats, draw: ranked[i]!.stats.draw } }; });
  }
  return out;
}

/** Mean and spread of each trait, as for generated people (world/talent.ts), but never tied to fame. */
const SPREAD: Record<string, [number, number]> = {
  consistency: [60, 15], ego: [45, 16], leakRisk: [32, 16], professionalism: [66, 15], budgetDiscipline: [58, 16],
};
