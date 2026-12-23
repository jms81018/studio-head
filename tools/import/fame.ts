import type { BalanceConfig } from '../../engine';
import { priceIndex } from '../../engine/sim/economy';
import { genreShares } from './genres';
import type { SourceFilm, SourcePerson } from './sources';

/** What the data says about one person's career up to a year. Everything later in the importer is built on this. */
export interface CareerCredit { film: SourceFilm; weight: number; position: number; money: number }
export interface Fame {
  /** Box office pull: the films' takings in constant dollars, by billing, recent films counting most. */
  box: number;
  /** How well known the films are. */
  known: number;
  /** Major acting or directing awards and nominations. */
  awards: number;
  score: number;
}

/** Years for a hit to lose half its pull. */
export const HALF_LIFE = 5;
/** How much of the box office score is the whole career rather than lately: old hits still sell some tickets. */
const LIFETIME = 0.43;
/**
 * In a series the title sells the tickets, and the bigger the brand the less of it is the cast's. A series film proves at most
 * this much American box office (constant $M), only the best film of each series counts, and it counts at this share.
 */
const BRAND = 160;
const SERIES = 0.9;
/** Someone known for one series alone gets about one hit's worth of fame from it. */
const SERIES_ALONE = 1.6;
/** A film's two leads, a man and a woman, carry it together whoever's name comes first. */
const CO_LEAD = 0.95;
const CO_LEAD_THIRD = 0.8;
/** A voice in a cartoon sells fewer tickets than a face on the poster. */
const VOICE = 0.6;
/** How much of a film belongs to a person, by billing position (0 = first billed). */
export const billing = (film: SourceFilm, position: number) =>
  position >= film.billed && film.billed > 0 ? 0.03 : ([1, 0.55, 0.4, 0.2, 0.2][position] ?? 0.12);
export const animated = (f: SourceFilm) => (genreShares(f).animation ?? 0) > 0.4;

/** American takings in constant (first-year-of-play) dollars; worldwide takings are halved to compare. */
export function money(cfg: BalanceConfig, f: SourceFilm, baseYear: number): number {
  const d = f.domestic ?? (f.worldwide ? f.worldwide * 0.5 : 0);
  return (d * priceIndex(cfg, 'ticketPrice', baseYear)) / priceIndex(cfg, 'ticketPrice', f.year);
}

export function creditsByPerson(cfg: BalanceConfig, films: readonly SourceFilm[], job: 'cast' | 'directors', baseYear: number): Map<string, CareerCredit[]> {
  const out = new Map<string, CareerCredit[]>();
  for (const film of films) {
    film[job].forEach((id, position) => {
      const c: CareerCredit = { film, position, weight: job === 'cast' ? billing(film, position) : 1 / Math.sqrt(film.directors.length), money: money(cfg, film, baseYear) };
      const l = out.get(id);
      if (l) l.push(c); else out.set(id, [c]);
    });
  }
  return out;
}

/** Where a value falls in a list, 0–1. */
export function percentiles(values: readonly number[]): (v: number) => number {
  const s = [...values].sort((a, b) => a - b);
  return (v) => {
    let lo = 0;
    let hi = s.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (s[m]! < v) lo = m + 1; else hi = m; }
    return s.length > 1 ? Math.min(1, lo / (s.length - 1)) : 0.5;
  };
}

/** How many hits count, and how much less each one after the first adds. */
const BEST = 9;
const NEXT = 0.93;
/** No single film proves more than this (square root of constant $M, after billing and cost). */
const ONE_FILM = 18;
/** Years since they last sold a film before the public starts to forget, and what is left after each year more. */
const FORGET_AFTER = 3;
const FORGET = 0.95;
const best = (l: number[], n = BEST) => l.sort((a, b) => b - a).slice(0, n).reduce((a, b, i) => a + b * NEXT ** i, 0);

/**
 * What a film took for what it cost, around the usual two and a half times. A star is someone whose films outdo their size;
 * raw takings alone would mark down people who are mostly cast in cheaper films (in practice, women and comedians).
 */
export function outdid(f: SourceFilm): number {
  const gross = f.worldwide ?? (f.domestic ? f.domestic * 2 : 0);
  return f.budget && gross ? Math.min(1.7, Math.max(0.5, Math.sqrt(gross / f.budget / 2.5))) : 1;
}

interface Pull { v: number; series?: string | undefined; whole?: number }
/** Best films outside a series plus the best of up to three series; or, if that is worth more, the one series they are known for. */
function pull(items: Pull[]): number {
  const own = best(items.filter((x) => !x.series).map((x) => x.v));
  const top = new Map<string, number>();
  let alone = 0;
  for (const x of items) if (x.series) { top.set(x.series, Math.max(top.get(x.series) ?? 0, x.v)); alone = Math.max(alone, x.whole ?? x.v); }
  return Math.max(own + SERIES * best([...top.values()], 3), SERIES_ALONE * alone);
}

/** How the parts of fame add up. Directors sell fewer tickets by name, so what they made and won counts for more. */
export interface FameMix { box: number; known: number; awards: number }
export const ACTOR_MIX: FameMix = { box: 0.86, known: 0.1, awards: 0.04 };
export const DIRECTOR_MIX: FameMix = { box: 0.4, known: 0.35, awards: 0.25 };

/** Fame at the end of `year`, for everyone at once. */
export function fameAt(credits: Map<string, CareerCredit[]>, people: ReadonlyMap<string, SourcePerson>, year: number, mix: FameMix = ACTOR_MIX): Map<string, Fame> {
  const out = new Map<string, Fame>();
  for (const [id, list] of credits) {
    const past = list.filter((c) => c.film.year <= year);
    if (!past.length) continue;
    const fade = (c: CareerCredit) => (1 - LIFETIME) * 0.5 ** ((year - c.film.year) / HALF_LIFE) + LIFETIME * 0.5 ** ((year - c.film.year) / 20);
    const sex = (x: string | undefined) => { const g = x ? people.get(x)?.gender : undefined; return g ? /female|woman/.test(g) : undefined; };
    // The leading man and the leading woman: whoever is billed first, and the next of the other sex if in the top three.
    const coLead = (c: CareerCredit) => {
      if (c.position < 1 || c.position > 2 || c.film.billed <= c.position || c.film.cast[c.position] !== id) return false;
      const [a, b] = [sex(c.film.cast[0]), sex(id)];
      return a !== undefined && b !== undefined && a !== b && (c.position === 1 || sex(c.film.cast[1]) === a);
    };
    const w = (c: CareerCredit) => (coLead(c) ? (c.position === 1 ? CO_LEAD : CO_LEAD_THIRD) : c.weight) * fade(c) * (animated(c.film) ? VOICE : 1);
    const sold = Math.max(0, ...past.filter((c) => c.money >= 25e6 && (coLead(c) || c.weight >= 0.3)).map((c) => c.film.year));
    const remembered = FORGET ** Math.max(0, Math.min(12, year - sold - FORGET_AFTER));
    const box = remembered * pull(past.map((c) => {
      const whole = Math.min(ONE_FILM * fade(c), w(c) * Math.sqrt(c.money / 1e6) * outdid(c.film));
      return c.film.series ? { v: w(c) * Math.sqrt(Math.min(BRAND, c.money / 1e6)) * Math.min(1, outdid(c.film)), series: c.film.series, whole } : { v: whole };
    }));
    const known = pull(past.map((c) => ({ v: w(c) * Math.log1p(Math.max(0, c.film.links - 8)), series: c.film.series })));
    let awards = 0;
    for (const a of people.get(id)?.awards ?? []) if (a.year === undefined || a.year <= year) awards += (a.won ? 2 : 1) * (/Academy/.test(a.name) ? 1.5 : 0.7);
    out.set(id, { box, known, awards, score: 0 });
  }
  const all = [...out.values()];
  // Compared with everyone who has had at least one billed part, on a scale that keeps the gaps at the top.
  const top = (k: 'box' | 'known' | 'awards') => { const s = all.map((f) => f[k]).sort((a, b) => b - a); return Math.max(1e-9, s[Math.min(s.length - 1, 9)]!); };
  const [tb, tk, ta] = [top('box'), top('known'), top('awards')];
  for (const f of all) f.score = mix.box * (f.box / tb) + mix.known * (f.known / tk) + mix.awards * Math.sqrt(Math.min(1.5, f.awards / ta));
  return out;
}
