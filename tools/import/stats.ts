import { feeBasis, actorMarketRate, personStatsAt, type Actor, type BalanceConfig, type Director, type SimContext } from '../../engine';
import { curveFactor } from '../../engine/sim/aging';
import { percentiles, type CareerCredit } from './fame';
import { GENRES, genreShares, type G } from './genres';
import type { Candidate } from './select';

/**
 * Turns careers into the game's numbers. The rules are written out in docs/importer.md; keep the two in step.
 *
 * The idea throughout: measure something real (box office, reviews, awards, kinds of film), rank people on it, and give each rank
 * the value that rank has in the base pack. The order comes from the data, the spread from the game, so the economy
 * keeps its balance.
 */
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const sum = (l: readonly number[]) => l.reduce((a, b) => a + b, 0);

/** The value at a rank (0–1) in a sorted list, between neighbours. */
export function quantile(sorted: readonly number[], q: number): number {
  const x = clamp(q, 0, 1) * (sorted.length - 1);
  const i = Math.floor(x);
  return sorted[i]! + ((sorted[i + 1] ?? sorted[i]!) - sorted[i]!) * (x - i);
}

/** Everyone's rank on a measure mapped onto the base pack's values. Ties are split by id so nobody is favoured. */
export function rankMap(ids: readonly string[], measure: (id: string) => number, base: readonly number[]): Map<string, number> {
  const sorted = [...base].sort((a, b) => a - b);
  const order = [...ids].sort((a, b) => measure(a) - measure(b) || a.localeCompare(b));
  return new Map(order.map((id, i) => [id, quantile(sorted, order.length > 1 ? i / (order.length - 1) : 0.5)]));
}

export interface PersonSummary {
  credits: CareerCredit[];
  weight: number;
  /** Share of the career in each genre, by billing. */
  share: Record<G, number>;
  /** Share of the career that is physical screen action. */
  actionWork: number;
  critic: number;
  audience: number;
  /** Critic and audience averages in one genre, pulled toward the person's own average when there are few films. */
  inGenre: (g: G) => { audience: number; critic: number };
  lead: number;
  acting: number;
}

/** Averages over a career up to the start, with few films pulled toward the ordinary film (60). */
export function summarize(c: Candidate, credits: readonly CareerCredit[], startYear: number, all: { critic: number; audience: number }): PersonSummary {
  // Films in one series say one thing about a person, not five: together they weigh about as much as one and a half.
  const inSeries = new Map<string, number>();
  const before = credits.filter((x) => x.film.year < startYear);
  for (const x of before) if (x.film.series) inSeries.set(x.film.series, (inSeries.get(x.film.series) ?? 0) + 1);
  const past = before.map((x) => { const n = x.film.series ? inSeries.get(x.film.series)! : 1; return n > 1 ? { ...x, weight: (x.weight * Math.min(n, 1.5)) / n } : x; });
  const w = (x: CareerCredit) => x.weight;
  const weight = sum(past.map(w));
  const avg = (of: (x: CareerCredit) => number | undefined, prior: number, k: number, on: (x: CareerCredit) => number = w) => {
    let n = k;
    let t = prior * k;
    for (const x of past) { const v = of(x); if (v !== undefined) { n += on(x); t += v * on(x); } }
    return t / n;
  };
  const share = Object.fromEntries(GENRES.map((g) => [g, 0])) as Record<G, number>;
  for (const x of past) for (const [g, s] of Object.entries(genreShares(x.film)) as [G, number][]) share[g] += (s * x.weight) / Math.max(1e-9, weight);
  // Screen action, film by film: none in a voice part, little in a comedy or a fairy tale with chases in it.
  const actionWork = sum(past.map((x) => {
    const s = genreShares(x.film);
    if ((s.animation ?? 0) > 0.4) return 0;
    return x.weight * ((s.action ?? 0) + 0.3 * (s.scifi ?? 0) + 0.25 * (s.thriller ?? 0)) * (1 - 0.8 * (s.comedy ?? 0)) * (1 - 0.6 * (s.fantasy ?? 0));
  })) / Math.max(1e-9, weight);
  const critic = avg((x) => x.film.critic, all.critic, 0.8);
  const audience = avg((x) => x.film.audience, all.audience, 0.8);
  return {
    credits: past, weight, share, actionWork, critic, audience,
    inGenre: (g) => {
      const on = (x: CareerCredit) => x.weight * (genreShares(x.film)[g] ?? 0);
      return { audience: avg((x) => x.film.audience, audience, 1, on), critic: avg((x) => x.film.critic, critic, 1, on) };
    },
    lead: sum(past.filter((x) => x.position === 0).map(w)) / Math.max(1e-9, weight),
    acting: sum(c.person.awards.filter((a) => a.year === undefined || a.year < startYear).map((a) => (a.won ? 2 : 1) * (/Academy/.test(a.name) ? 1.5 : 0.7))),
  };
}

/** How the whole pool splits between genres: a person is a specialist when they differ from it. */
export function poolShare(list: Iterable<PersonSummary>): Record<G, number> {
  const t = Object.fromEntries(GENRES.map((g) => [g, 0])) as Record<G, number>;
  let n = 0;
  for (const s of list) { n++; for (const g of GENRES) t[g] += s.share[g]; }
  for (const g of GENRES) t[g] = Math.max(0.02, t[g] / Math.max(1, n));
  return t;
}

const NEAR: Partial<Record<G, [G, number][]>> = {
  thriller: [['horror', 0.6], ['action', 0.2]], horror: [['thriller', 0.25]], action: [['scifi', 0.35], ['thriller', 0.15]], scifi: [['action', 0.15], ['fantasy', 0.15]],
  fantasy: [['animation', 0.2], ['scifi', 0.15]], animation: [['fantasy', 0.25]], romance: [['drama', 0.15], ['comedy', 0.1]], drama: [['romance', 0.2]], comedy: [['romance', 0.2]],
};

/**
 * Genre fit for all nine genres. How much of their work is in it compared with everybody else's, plus how
 * well those films went over. `reach` is the span from weakest to strongest genre.
 */
export function genreFit(s: PersonSummary, pool: Record<G, number>, reach: number, mean: number): Record<G, number> {
  // Someone with one or two films is mostly unknown, so mostly average.
  const known = s.weight / (s.weight + 1.2);
  const raw = Object.fromEntries(GENRES.map((g) => {
    // Work in a neighbouring genre counts a little: a ghost story says something about thrillers.
    const near = (NEAR[g] ?? []).reduce((t, [n, k]) => t + k * s.share[n], 0);
    const nearPool = (NEAR[g] ?? []).reduce((t, [n, k]) => t + k * pool[n], 0);
    const mine = s.share[g] + near;
    const usual = pool[g] + nearPool;
    // Never having made one is a gap, not proof of being hopeless at it, so the low end stops sooner than the high end.
    const lean = clamp(Math.log2((mine * known + usual * (1 - known) + 0.03) / (usual + 0.03)), -1.6, 2.5);
    const q = s.inGenre(g);
    // What they do most is a strength even when many others do it too.
    return [g, lean + 3.5 * s.share[g] * known + 0.05 * (q.audience - s.audience) + 0.02 * (q.critic - s.critic)];
  })) as Record<G, number>;
  const v = Object.values(raw);
  const span = Math.max(0.5, Math.max(...v) - Math.min(...v));
  const avg = sum(v) / v.length;
  // Veterans with a clear pattern get the whole span; a thin or even career gets part of it.
  const scale = (reach * clamp(0.35 + 0.65 * known, 0, 1) * clamp(span / 3.5, 0.5, 1.15)) / span;
  return Object.fromEntries(GENRES.map((g) => [g, Math.round(clamp((raw[g] - avg) * scale * (raw[g] < avg ? 0.8 : 1) + mean, -28, 28))])) as Record<G, number>;
}

type Curve = 'early_bloomer' | 'steady' | 'late_bloomer';

/** Where the career's box office centres: the age people came to see them at. */
export function peakAge(s: PersonSummary, born: number): number | undefined {
  const m = (x: CareerCredit) => x.weight * Math.sqrt(x.money / 1e6);
  const total = sum(s.credits.map(m));
  return total ? sum(s.credits.map((x) => m(x) * (x.film.year - born))) / total : undefined;
}

/**
 * The curve and peak age whose fame at the start is `ratio` of its peak. For most people that is the career's own centre;
 * for someone still climbing, one that has the rise ahead of them.
 */
export function fitCurve(cfg: BalanceConfig, o: { age: number; debutAge: number; centre: number; ratio: number }): { curve: Curve; peakAge: number; factor: number } {
  const own: Curve = o.centre < 30 ? 'early_bloomer' : o.centre > 42 ? 'late_bloomer' : 'steady';
  const factor = (curve: Curve, peak: number) => curveFactor(cfg, curve, 'fame', o.age, o.debutAge, peak, false);
  if (o.ratio > 0.97) {
    // At their height or past it: the centre of the career, but never so early that the fame they have now is impossible.
    const peak = Math.round(clamp(o.centre, 24, 58));
    return { curve: own, peakAge: peak, factor: factor(own, peak) };
  }
  let best = { curve: own, peakAge: Math.round(clamp(o.centre, 24, 58)), factor: 1 };
  let miss = Infinity;
  for (const curve of [own, 'steady', 'late_bloomer', 'early_bloomer'] as Curve[]) {
    for (let peak = Math.max(24, o.age); peak <= o.age + 14; peak++) {
      const f = factor(curve, peak);
      const d = Math.abs(f - o.ratio);
      if (d < miss - 0.005) { miss = d; best = { curve, peakAge: peak, factor: f }; }
    }
  }
  return best;
}

export interface BaseSpread { actor: Record<string, number[]>; director: Record<string, number[]> }

/** The base pack's spread of each stat among people working in its first year, as they are that year. */
export function baseSpread(ctx: SimContext, year: number): BaseSpread {
  const now = (people: (Actor | Director)[]) => {
    const out: Record<string, number[]> = {};
    for (const p of people) if (p.debutYear <= year) for (const [k, v] of Object.entries(personStatsAt(ctx.cfg, p, { year, week: 1 }).stats)) (out[k] ??= []).push(v);
    return out;
  };
  return { actor: now(Object.values(ctx.db.actors)), director: now(Object.values(ctx.db.directors)) };
}

/**
 * What the biggest names cost, against the going rate. Under the opening-led box office a star moves a film's takings less, so
 * at the full rate they aren't worth hiring: full price up to a draw of 40, sliding to 40% less at 80 and above.
 */
export const starDiscount = (draw: number) => 1 - 0.4 * clamp((draw - 40) / 40, 0, 1);

export interface Rated { stats: Record<string, number>; genres: Record<G, number>; career: { curve: Curve; peakAge?: number; retireAge?: number }; tags: string[]; fee: number; now: Record<string, number> }
export interface RateInput { startYear: number; feeYear: number; universe: SimContext; base: BaseSpread }

/** From the value now to the value at the career's peak, which is what the game stores. */
function atPeak(cfg: BalanceConfig, now: Record<string, number>, c: { curve: Curve; peakAge: number }, age: number, debutAge: number): Record<string, number> {
  return Object.fromEntries(Object.entries(now).map(([k, v]) => {
    const f = curveFactor(cfg, c.curve, cfg.aging.statClass[k] ?? 'craft', age, debutAge, c.peakAge, false);
    return [k, Math.round(clamp(v / f, 1, 99))];
  }));
}

/** People over 45 keep working for as long as the data suggests they do: at least a few more years, longer for the famous. */
const retire = (age: number, rank: number) => (age >= 45 ? { retireAge: Math.round(Math.min(90, Math.max(62 + 10 * rank, age + 4 + 6 * rank))) } : {});

const bornIn = (c: Candidate) => Number(c.person.born!.slice(0, 4));
export const debutOf = (c: Candidate, s: PersonSummary, youngest = 5) => {
  const first = Math.min(c.person.firstFilm ?? 9999, ...s.credits.map((x) => x.film.year));
  // A "work period" is only trusted when it is near the first film; before age 5 it is a family photo.
  const start = c.person.workStart && c.person.workStart < first && first - c.person.workStart <= 8 ? c.person.workStart : first;
  return Math.max(start, bornIn(c) + youngest);
};

/** How people compare on each acting stat, and their ranks (0–1) on the kinds of work behind them. */
export function actorMeasures(list: readonly Candidate[], sums: ReadonlyMap<string, PersonSummary>, age: (id: string) => number) {
  const ids = list.map((c) => c.id);
  const by = new Map(list.map((c) => [c.id, c]));
  const S = (id: string) => sums.get(id)!;
  const pct = (f: (id: string) => number) => { const p = percentiles(ids.map(f)); return (id: string) => p(f(id)); };
  const fame = pct((id) => by.get(id)!.fame.score);
  const awards = pct((id) => S(id).acting);
  const critic = pct((id) => S(id).critic);
  const audience = pct((id) => S(id).audience);
  const lead = pct((id) => S(id).lead * Math.min(1, S(id).weight / 2));
  const variety = pct((id) => sum(GENRES.map((g) => { const p = S(id).share[g]; return p > 0 ? -p * Math.log(p) : 0; })) * Math.min(1, S(id).weight / 2));
  const lean = (g: (s: PersonSummary) => number) => pct((id) => { const s = S(id); return (g(s) * s.weight) / (s.weight + 0.8); });
  const drama = lean((s) => s.share.drama + 0.4 * s.share.thriller + 0.3 * s.share.romance);
  const comedy = lean((s) => s.share.comedy + 0.2 * s.share.romance + 0.25 * s.share.animation);
  const action = lean((s) => s.actionWork);
  const measures: Record<string, (id: string) => number> = {
    draw: (id) => by.get(id)!.fame.score,
    range: (id) => 0.45 * awards(id) + 0.3 * critic(id) + 0.25 * variety(id),
    charisma: (id) => 0.45 * fame(id) + 0.3 * lead(id) + 0.25 * audience(id),
    drama: (id) => 0.45 * drama(id) + 0.35 * awards(id) + 0.2 * critic(id),
    comedy: (id) => 0.75 * comedy(id) + 0.15 * audience(id) + 0.1 * fame(id),
    action: (id) => 0.75 * action(id) + 0.15 * fame(id) - 0.012 * Math.max(0, age(id) - 45),
  };
  return { measures, rank: { fame, lead, drama, comedy, action } };
}

export function rateActors(list: readonly Candidate[], sums: ReadonlyMap<string, PersonSummary>, o: RateInput): Map<string, Rated> {
  const cfg = o.universe.cfg;
  const ids = list.map((c) => c.id);
  const by = new Map(list.map((c) => [c.id, c]));
  const S = (id: string) => sums.get(id)!;
  const pool = poolShare(sums.values());
  const age = (id: string) => o.startYear - bornIn(by.get(id)!);
  const { measures, rank: { fame, lead, drama, comedy, action } } = actorMeasures(list, sums, age);
  const now = Object.fromEntries(Object.entries(measures).map(([k, m]) => [k, rankMap(ids, m, o.base.actor[k]!)]));
  // What the next four years made of them, on the same scale: where someone on the way up is heading.
  const later = rankMap(ids, (id) => by.get(id)!.later, o.base.actor.draw!);

  return new Map(list.map((c) => {
    const s = S(c.id);
    const a = age(c.id);
    const debut = debutOf(c, s);
    const stats = Object.fromEntries(Object.entries(now).map(([k, m]) => [k, m.get(c.id)!]));
    // Halfway toward what came next: a promise, not a certainty.
    const rises = a <= 40 ? Math.max(0, later.get(c.id)! - stats.draw!) * 0.6 : 0;
    const curve = fitCurve(cfg, { age: a, debutAge: debut - bornIn(c), centre: peakAge(s, bornIn(c)) ?? a, ratio: stats.draw! / (stats.draw! + rises) });
    const peak = atPeak(cfg, stats, curve, a, debut - bornIn(c));
    const genres = genreFit(s, pool, 13, 2);
    // Priced at the going rate, moved up to 15% either way by how the last three years compare with the whole career.
    const w = (l: CareerCredit[]) => sum(l.map((x) => x.weight * Math.sqrt(x.money / 1e6))) / Math.max(1, new Set(l.map((x) => x.film.year)).size);
    const heat = clamp(w(s.credits.filter((x) => x.film.year >= o.startYear - 3)) / Math.max(0.5, w(s.credits)) - 1, -1, 1);
    const fee = Math.round((actorMarketRate(o.universe, feeBasis(o.universe, peak, 1), 50, o.feeYear) * (1 + 0.15 * heat) * starDiscount(peak.draw!)) / 1000) * 1000;
    return [c.id, {
      stats: peak, genres, fee, now: stats, tags: actorTags(s, { action: action(c.id), comedy: comedy(c.id), drama: drama(c.id), lead: lead(c.id), age: a }),
      career: { curve: curve.curve, peakAge: curve.peakAge, ...retire(a, fame(c.id)) },
    }];
  }));
}

/** Screen persona, from the kinds of parts and films only. Nothing is ever said about anyone's private life or behaviour. */
export function actorTags(s: PersonSummary, r: { action: number; comedy: number; drama: number; lead: number; age: number }): string[] {
  const w = (f: (x: CareerCredit) => boolean) => sum(s.credits.filter(f).map((x) => x.weight)) / Math.max(1e-9, s.weight);
  const family = w((x) => x.film.mpa === 'G' || x.film.mpa === 'PG' || (genreShares(x.film).animation ?? 0) > 0.4);
  const adult = w((x) => x.film.mpa === 'R');
  const tags: string[] = [];
  if (r.action > 0.8) tags.push(r.lead > 0.6 ? 'action_hero' : 'tough');
  if (r.action > 0.6) tags.push('action');
  if (r.comedy > 0.85) tags.push('clown');
  if (r.comedy > 0.6) tags.push('comedy');
  if (r.drama > 0.8) tags.push('serious');
  if (r.drama > 0.6) tags.push('drama');
  if (family > 0.45) tags.push('wholesome');
  if (adult > 0.45 && s.share.horror + s.share.thriller > 0.3) tags.push('edgy');
  if (s.share.romance > 0.2 && r.lead > 0.5 && r.age < 45) tags.push('heartthrob');
  if (!tags.length || (r.action < 0.6 && r.drama < 0.8 && r.comedy < 0.85)) tags.push('everyman');
  return tags.slice(0, 4);
}

/** How directors compare on each stat, and their ranks (0–1) on the record behind them. `among`: who they are ranked against. */
export function directorMeasures(list: readonly Candidate[], sums: ReadonlyMap<string, PersonSummary>, among: readonly Candidate[] = list) {
  const ids = among.map((c) => c.id);
  const by = new Map([...among, ...list].map((c) => [c.id, c]));
  const S = (id: string) => sums.get(id)!;
  const pct = (f: (id: string) => number) => { const p = percentiles(ids.map(f)); return (id: string) => p(f(id)); };
  const critic = pct((id) => S(id).critic);
  const audience = pct((id) => S(id).audience);
  const awards = pct((id) => S(id).acting);
  const box = pct((id) => by.get(id)!.fame.box);
  const films = pct((id) => S(id).credits.length);
  // Takings against cost, film by film.
  const returns = pct((id) => { const l = S(id).credits.filter((x) => x.film.budget && x.film.worldwide); return l.length ? sum(l.map((x) => Math.log(x.film.worldwide! / x.film.budget!))) / (l.length + 1) : 0; });
  const performances = pct((id) => { const s = S(id); return s.share.drama + s.critic / 100; });
  const measures: Record<string, (id: string) => number> = {
    vision: (id) => 0.5 * critic(id) + 0.35 * awards(id) + 0.15 * audience(id),
    craft: (id) => 0.35 * audience(id) + 0.3 * films(id) + 0.2 * critic(id) + 0.15 * box(id),
    actorDirection: (id) => 0.45 * performances(id) + 0.4 * awards(id) + 0.15 * films(id),
    commercial: (id) => 0.6 * box(id) + 0.3 * returns(id) + 0.1 * audience(id),
  };
  return { measures, rank: { critic, awards, box, films } };
}

export const directorTag = (r: ReturnType<typeof directorMeasures>['rank'], id: string) =>
  r.critic(id) + r.awards(id) > 1.4 && r.box(id) < 0.75 ? 'auteur' : r.box(id) > 0.75 ? 'commercial' : r.films(id) > 0.6 ? 'craftsman' : 'journeyman';

/** One or two films don't prove much either way: a short record is mostly an ordinary director, a long one speaks for itself. */
const outsider = (rated: number, ordinary: number, films: number) => ordinary + (rated - ordinary) * (films / (films + SHORT_RECORD));
/** Films at which the record counts for half. */
const SHORT_RECORD = 2;

/**
 * Directors' numbers. With `among`, the list is rated against that group instead of each other: the group's own ratings don't change,
 * however many others are added (`sums` must hold both).
 */
export function rateDirectors(list: readonly Candidate[], sums: ReadonlyMap<string, PersonSummary>, o: RateInput, among: readonly Candidate[] = list): Map<string, Rated> {
  const cfg = o.universe.cfg;
  const ids = among.map((c) => c.id);
  const by = new Map([...among, ...list].map((c) => [c.id, c]));
  const S = (id: string) => sums.get(id)!;
  const pool = poolShare(among.map((c) => S(c.id)));
  const { measures, rank } = directorMeasures(list, sums, among);
  // Someone outside the group gets the value of the place in it their record would earn. Nobody in the group moves.
  const now = Object.fromEntries(Object.entries(measures).map(([k, m]) => {
    const inside = rankMap(ids, m, o.base.director[k]!);
    const place = percentiles(ids.map(m));
    const spread = [...o.base.director[k]!].sort((a, b) => a - b);
    return [k, new Map([...by.keys()].map((id) => [id, inside.get(id) ?? outsider(quantile(spread, place(m(id))), quantile(spread, 0.5), S(id).credits.length)]))];
  }));
  const byFame = percentiles(ids.map((id) => by.get(id)!.fame.score));
  const fame = (id: string) => byFame(by.get(id)!.fame.score);
  return new Map(list.map((c) => {
    const s = S(c.id);
    const a = o.startYear - bornIn(c);
    const debut = debutOf(c, s);
    const stats = Object.fromEntries(Object.entries(now).map(([k, m]) => [k, m.get(c.id)!]));
    const centre = peakAge(s, bornIn(c)) ?? a;
    const curve = { curve: (centre < 36 ? 'early_bloomer' : centre > 48 ? 'late_bloomer' : 'steady') as Curve, peakAge: Math.round(clamp(centre, 30, 60)) };
    const peak = atPeak(cfg, stats, curve, a, debut - bornIn(c));
    return [c.id, {
      stats: peak, now: stats, genres: genreFit(s, pool, 45, 0), fee: 0,
      tags: [directorTag(rank, c.id)],
      career: { ...curve, ...retire(a, fame(c.id)) },
    }];
  }));
}
