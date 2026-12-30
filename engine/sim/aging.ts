import type { BalanceConfig, StatClass } from '../config';
import type { CareerCurve } from '../model/common';
import type { Actor, Director } from '../model/entities';
import { dateKey, type GameDate, type StatChange } from '../model/world';
import { Rng } from '../rng/rng';

type Person = Actor | Director;

/** personId → that person's stat changes, sorted by date. Build once per save load. */
export type StatChangeIndex = Map<string, StatChange[]>;

export function indexStatChanges(changes: readonly StatChange[]): StatChangeIndex {
  const idx: StatChangeIndex = new Map();
  for (const c of changes) {
    const list = idx.get(c.personId);
    if (list) list.push(c);
    else idx.set(c.personId, [c]);
  }
  for (const list of idx.values()) list.sort((a, b) => dateKey(a.date) - dateKey(b.date));
  return idx;
}

/**
 * How much of their peak a person shows at a given age, for one stat class.
 * Rises from riseStart at debut to 1.0, holds for the plateau, then declines
 * (faster for physical stats, barely for craft) down to a floor.
 */
export function curveFactor(
  cfg: BalanceConfig, curve: CareerCurve, statClass: StatClass, age: number, debutAge: number, peakAgeOverride?: number,
  fameRamp = true,
): number {
  const a = cfg.aging;
  const preset = a.curves[curve];
  let peak = peakAgeOverride ?? preset.peakAge;
  if (statClass === 'physical') peak = Math.min(peak, a.physicalPeakAgeCap);
  const start = peak - preset.plateauYears / 2;
  const end = Math.max(peak + preset.plateauYears / 2, a.declineStartAge[statClass] ?? 0);

  // aging.fameRise: fame starts low at debut whatever the curve (for people debuting from fromDebutYear).
  const fr = statClass === 'fame' && fameRamp ? a.fameRise : undefined;
  const fameCap = fr && fr.start !== null
    ? (() => { const t = clamp((age - debutAge) / fr.years, 0, 1); return fr.start + (1 - fr.start) * t * t * (3 - 2 * t); })()
    : 1;
  if (age < start) {
    const span = Math.max(1, start - debutAge);
    const t = clamp((age - debutAge) / span, 0, 1);
    const smooth = t * t * (3 - 2 * t);
    return Math.min(fameCap, preset.riseStart + (1 - preset.riseStart) * smooth);
  }
  if (age <= end) return fameCap;
  const y = age - end;
  const m = preset.declineMultiplier;
  return Math.max(a.floor, 1 - a.declinePerYear[statClass]! * m * (y + a.declineAcceleration * y * y));
}

export interface PersonStats {
  stats: Record<string, number>;
  hidden: Record<string, number>;
}

/**
 * A person's stats at a date: peak × curve factor + every permanent stat change
 * up to and including that date. Hidden stats don't follow the curve, but changes
 * apply to them (e.g. a scandal raising leakRisk).
 */
export function personStatsAt(
  cfg: BalanceConfig, person: Person, date: GameDate, changes?: StatChangeIndex | readonly StatChange[],
): PersonStats {
  // One-entry cache per person: a film reads the same person's stats several times in a row.
  // Results are frozen so a caller can't corrupt the cache.
  const key = dateKey(date);
  const hit = statsCache.get(person);
  if (hit && hit.key === key && hit.cfg === cfg && hit.changes === changes) return hit.value;
  const value = computeStatsAt(cfg, person, date, changes);
  Object.freeze(value.stats);
  Object.freeze(value.hidden);
  statsCache.set(person, { key, cfg, changes, value });
  return value;
}

const statsCache = new WeakMap<Person, { key: number; cfg: BalanceConfig; changes: unknown; value: PersonStats }>();

function computeStatsAt(
  cfg: BalanceConfig, person: Person, date: GameDate, changes?: StatChangeIndex | readonly StatChange[],
): PersonStats {
  const age = date.year - person.birthYear;
  const debutAge = person.debutYear - person.birthYear;
  const stats: Record<string, number> = {};
  for (const [key, peakValue] of Object.entries(person.stats)) {
    const cls = cfg.aging.statClass[key] ?? 'craft';
    stats[key] = peakValue * curveFactor(cfg, person.career.curve, cls, age, debutAge, person.career.peakAge, person.debutYear >= (cfg.aging.fameRise?.fromDebutYear ?? 0));
  }
  const hidden: Record<string, number> = { ...person.hidden };

  const list = changes === undefined ? [] : Array.isArray(changes) ? changes : (changes as StatChangeIndex).get(person.id) ?? [];
  const limit = dateKey(date);
  for (const c of list) {
    if (c.personId !== person.id || dateKey(c.date) > limit) continue;
    if (c.stat in stats) stats[c.stat]! += c.delta;
    else if (c.stat in hidden) hidden[c.stat]! += c.delta;
  }
  for (const k of Object.keys(stats)) stats[k] = clampStat(stats[k]!);
  for (const k of Object.keys(hidden)) hidden[k] = clampStat(hidden[k]!);
  return { stats, hidden };
}

export function ageAt(person: Person, year: number): number {
  return year - person.birthYear;
}

const retireCache = new WeakMap<BalanceConfig, Map<string, number>>();
/** The age at which a person stops taking work (see balance.json retirement). */
export function retireAge(cfg: BalanceConfig, person: Person): number {
  const r = cfg.retirement;
  if (person.career.retireAge !== undefined) return person.career.retireAge;
  if (!('range' in person.stats)) return r.directorMaxAge;
  if (r.exemptProfiled && person.ext?.profile) return r.actorMaxAge;
  let byId = retireCache.get(cfg);
  if (!byId) retireCache.set(cfg, (byId = new Map()));
  // The same person can have another peak in another save (aging.newcomerRoll).
  const key = `${person.id}|${(person.stats as Record<string, number>).draw ?? 0}`;
  let age = byId.get(key);
  if (age === undefined) {
    const rng = new Rng(`retire:${person.id}`);
    // People who never break through (peak draw below lowDraw) drift out earlier, from lowFromDebutYear's debuts on.
    const low = r.lowDraw != null && person.debutYear >= (r.lowFromDebutYear ?? 0) && ((person.stats as Record<string, number>).draw ?? 0) < r.lowDraw;
    const mean = low ? (r.lowMeanAge ?? r.actorMeanAge) : r.actorMeanAge;
    age = Math.round(Math.min(r.actorMaxAge, Math.max(low ? 30 : r.actorMinAge, rng.normal(mean, r.actorSd))));
    if (((person.stats as Record<string, number>).draw ?? 0) >= r.starDraw) age = Math.min(r.actorMaxAge, age + r.starExtraYears);
    byId.set(key, age);
  }
  return age;
}

/** Dead by then. In the year itself the game marks them on the week (`gone`, play/passing.ts); a year alone can't tell. */
export const hasDied = (person: Person, year: number): boolean => 'gone' in person || (person.died !== undefined && person.died.year < year);

/** Working in a given year and open to any film: debuted, old enough, not yet retired, not tied to particular films. */
export function isWorking(cfg: BalanceConfig, person: Person, year: number, minAge = 18): boolean {
  if (person.attachedTo || hasDied(person, year)) return false;
  const age = ageAt(person, year);
  return person.debutYear <= year && age >= minAge && age < retireAge(cfg, person);
}

/** Can they be hired for this film? Anyone working, and whoever comes attached to it. */
export const canHire = (cfg: BalanceConfig, person: Person, year: number, planId: string | undefined, minAge = 18): boolean =>
  person.attachedTo ? !hasDied(person, year) && !!planId && person.attachedTo.includes(planId) : isWorking(cfg, person, year, minAge);

function clampStat(v: number) {
  return Math.round(clamp(v, 1, 100));
}

function clamp(v: number, lo: number, hi: number) {
  return v < lo ? lo : v > hi ? hi : v;
}
