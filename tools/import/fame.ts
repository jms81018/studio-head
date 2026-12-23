import type { BalanceConfig } from '../../engine';
import { priceIndex } from '../../engine/sim/economy';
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

export const HALF_LIFE = 5;
/** How much of a film belongs to a person, by billing position (0 = first billed). */
export const billing = (film: SourceFilm, position: number) =>
  position >= film.billed && film.billed > 0 ? 0.04 : ([1, 0.75, 0.55, 0.4, 0.3][position] ?? 0.18);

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

/** Fame at the end of `year`, for everyone at once. 60% box office, 25% how known the films are, 15% awards. */
export function fameAt(credits: Map<string, CareerCredit[]>, people: ReadonlyMap<string, SourcePerson>, year: number): Map<string, Fame> {
  const out = new Map<string, Fame>();
  for (const [id, list] of credits) {
    let box = 0;
    let known = 0;
    let cap = 0;
    for (const c of list) {
      if (c.film.year > year) continue;
      const w = c.weight * 0.5 ** ((year - c.film.year) / HALF_LIFE);
      // Square root: ten good hits make a star, one giant film with a big cast doesn't.
      box += w * Math.sqrt(c.money / 1e6);
      known += w * Math.log1p(Math.max(0, c.film.links - 8));
      cap++;
    }
    if (!cap) continue;
    let awards = 0;
    for (const a of people.get(id)?.awards ?? []) if (a.year === undefined || a.year <= year) awards += (a.won ? 2 : 1) * (/Academy/.test(a.name) ? 1.5 : 0.7);
    out.set(id, { box, known, awards, score: 0 });
  }
  const all = [...out.values()];
  // Compared with everyone who has had at least one billed part, on a scale that keeps the gaps at the top.
  const top = (k: 'box' | 'known' | 'awards') => { const s = all.map((f) => f[k]).sort((a, b) => b - a); return Math.max(1e-9, s[Math.min(s.length - 1, 9)]!); };
  const [tb, tk, ta] = [top('box'), top('known'), top('awards')];
  for (const f of all) f.score = 0.6 * (f.box / tb) + 0.25 * (f.known / tk) + 0.15 * Math.sqrt(Math.min(1.5, f.awards / ta));
  return out;
}
