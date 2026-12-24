import { feeBasis, actorMarketRate, type BalanceConfig, type SimContext } from '../../engine';
import { fameAt, percentiles, type CareerCredit, type Fame, type FameMix } from './fame';
import type { Candidate } from './select';
import type { SourcePerson } from './sources';
import { actorMeasures, actorTags, directorMeasures, directorTag, genreFit, peakAge, poolShare, quantile, rankMap, starDiscount, type BaseSpread, type PersonSummary, type Rated } from './stats';

/**
 * The second batch: real people whose careers begin after the game opens. They arrive in the year of their first billed film, or the
 * January after they turn 18 if that is later. What they became decides who is worth having and how much promise they show; what
 * they turn into in any one game is up to that game.
 */
export interface Arrival extends Candidate { arrives: number }

/** The year someone can first work, or nothing if they were already working before the start (or can't be in the game). */
export function arrivalYear(p: SourcePerson, list: readonly CareerCredit[], startYear: number): number | undefined {
  if (!p.born) return undefined;
  const born = Number(p.born.slice(0, 4));
  const billed = list.filter((c) => c.weight > 0.1).map((c) => c.film.year);
  if (!billed.length) return undefined;
  const adult = born + 19;
  const first = Math.min(...billed);
  // Working before the start: only children then, who come back as adults if they are still working.
  if (first < startYear && adult <= startYear) return undefined;
  const year = first < startYear ? Math.max(adult, startYear) : Math.max(first, adult);
  if (!billed.some((y) => y >= startYear)) return undefined;
  if (p.died && Number(p.died.slice(0, 4)) <= year) return undefined;
  return year;
}

export function selectArrivals(
  credits: Map<string, CareerCredit[]>, people: ReadonlyMap<string, SourcePerson>, mix: FameMix,
  o: { startYear: number; endYear: number; perYear: number; always: ReadonlySet<string>; exclude: ReadonlySet<string> },
): Arrival[] {
  // Fame at its height so far, measured every other year against the biggest names of that year.
  const best = new Map<string, Fame>();
  for (let y = o.startYear + 2; y <= o.endYear; y += 2) for (const [id, f] of fameAt(credits, people, y, mix)) if (f.score > (best.get(id)?.score ?? -1)) best.set(id, f);
  const pool: Arrival[] = [];
  for (const [id, person] of people) {
    const list = credits.get(id);
    if (!list || o.exclude.has(id)) continue;
    const always = o.always.has(id);
    let arrives = arrivalYear(person, list, o.startYear);
    // Asked for by name: they count from their first film as an adult, even one too small to be in the data.
    const adult = Number((person.born ?? '9999').slice(0, 4)) + 19;
    if (always && arrives !== undefined && person.firstFilm && person.firstFilm >= adult) arrives = Math.min(arrives, Math.max(person.firstFilm, o.startYear));
    if (arrives === undefined || arrives > o.endYear) continue;
    // Past 60 it is a long career the source files under television or the stage, not a newcomer.
    if (!always && arrives - Number(person.born!.slice(0, 4)) > 60) continue;
    if (!always && list.filter((c) => c.weight > 0.1).length < 2) continue;
    const fame = best.get(id) ?? { box: 0, known: 0, awards: 0, score: 0 };
    pool.push({ id, person, fame, later: fame.score, arrives, why: always ? 'always include' : 'known name' });
  }
  pool.sort((a, b) => Number(b.why === 'always include') - Number(a.why === 'always include') || b.fame.score - a.fame.score || a.id.localeCompare(b.id));
  // The same number every year keeps the pool level; people asked for by name always come.
  const n = new Map<number, number>();
  return pool.filter((c) => { const k = n.get(c.arrives) ?? 0; if (c.why !== 'always include' && k >= o.perYear) return false; n.set(c.arrives, k + 1); return true; })
    .sort((a, b) => a.arrives - b.arrives || b.fame.score - a.fame.score || a.id.localeCompare(b.id));
}

/** How far someone went, 0–1, compared with people who arrived within two years of them: recent arrivals have had less time. */
export function promise(list: readonly Arrival[]): Map<string, number> {
  return new Map(list.map((c) => {
    const near = list.filter((x) => Math.abs(x.arrives - c.arrives) <= 2).map((x) => x.fame.score);
    return [c.id, percentiles(near)(c.fame.score)];
  }));
}

/** The spread of peak draw among the newcomers the base game invents: most ordinary, a few stars in the making. */
export function newcomerDraw(cfg: BalanceConfig): number[] {
  const t = cfg.talent;
  const bell = (mean: number, sd: number, n: number) => Array.from({ length: n }, (_, i) => mean + sd * probit((i + 0.5) / n));
  const stars = Math.round(200 * t.starChance);
  return [...bell(t.drawMean, t.drawSd, 200 - stars), ...bell(t.starDrawMean, t.starDrawSd, stars)].map((v) => Math.min(97, Math.max(8, v))).sort((a, b) => a - b);
}
/** The normal curve's inverse (Acklam's middle and tail fits, plenty for a spread of 200). */
function probit(p: number): number {
  if (p > 0.5) return -probit(1 - p);
  const t = Math.sqrt(-2 * Math.log(p));
  return -(t - (2.515517 + 0.802853 * t + 0.010328 * t * t) / (1 + 1.432788 * t + 0.189269 * t * t + 0.001308 * t ** 3));
}

const bornIn = (c: Candidate) => Number(c.person.born!.slice(0, 4));

/** Someone's own best years if the record is long enough to show them; otherwise the curve's usual ones. */
function career(c: Arrival, s: PersonSummary, endYear: number, lo: number, hi: number) {
  const centre = peakAge(s, bornIn(c));
  if (endYear - c.arrives < 8 || centre === undefined) return { curve: 'steady' as const };
  // The record stops today, in mid-career for most, so the height is put a little past its centre.
  const peak = Math.round(Math.min(hi, Math.max(lo, centre + 2)));
  return { curve: peak < 30 ? 'early_bloomer' as const : peak > 44 ? 'late_bloomer' as const : 'steady' as const, peakAge: peak };
}

export function rateNewActors(list: readonly Arrival[], sums: ReadonlyMap<string, PersonSummary>, o: { endYear: number; feeYear: number; universe: SimContext; base: BaseSpread }): Map<string, Rated> {
  const ids = list.map((c) => c.id);
  const { measures, rank } = actorMeasures(list, sums, () => 0);
  const skills = Object.fromEntries(Object.entries(measures).filter(([k]) => k !== 'draw').map(([k, m]) => [k, rankMap(ids, m, o.base.actor[k]!)]));
  const far = promise(list);
  const spread = newcomerDraw(o.universe.cfg);
  const pool = poolShare(sums.values());
  return new Map(list.map((c) => {
    const s = sums.get(c.id)!;
    const stats: Record<string, number> = { draw: Math.round(quantile(spread, far.get(c.id)!)), ...Object.fromEntries(Object.entries(skills).map(([k, m]) => [k, Math.round(m.get(c.id)!)])) };
    const fee = Math.round(actorMarketRate(o.universe, feeBasis(o.universe, stats, 1), 50, o.feeYear) * starDiscount(stats.draw!) / 1000) * 1000;
    return [c.id, { stats, now: stats, fee, genres: genreFit(s, pool, 13, 2), tags: actorTags(s, { action: rank.action(c.id), comedy: rank.comedy(c.id), drama: rank.drama(c.id), lead: rank.lead(c.id), age: 25 }), career: career(c, s, o.endYear, 25, 50) }];
  }));
}

export function rateNewDirectors(list: readonly Arrival[], sums: ReadonlyMap<string, PersonSummary>, o: { endYear: number; base: BaseSpread }): Map<string, Rated> {
  const ids = list.map((c) => c.id);
  const { measures, rank } = directorMeasures(list, sums);
  const skills = Object.fromEntries(Object.entries(measures).map(([k, m]) => [k, rankMap(ids, m, o.base.director[k]!)]));
  const pool = poolShare(sums.values());
  return new Map(list.map((c) => {
    const s = sums.get(c.id)!;
    const stats = Object.fromEntries(Object.entries(skills).map(([k, m]) => [k, Math.round(m.get(c.id)!)]));
    return [c.id, { stats, now: stats, fee: 0, genres: genreFit(s, pool, 45, 0), tags: [directorTag(rank, c.id)], career: career(c, s, o.endYear, 34, 56) }];
  }));
}
