import { z } from 'zod';
import type { Film, PastAward } from '../../engine';
import type { Net } from './net';

/**
 * Who really won, for the years before the game opens. Your awards.json says where: a category's `source` lists the
 * award's ids on Wikidata. Nothing is made up: a category without a source, or a year without a known winner, stays empty.
 */
const SOURCES = z.array(z.looseObject({ id: z.string(), closes: z.number().default(52), week: z.number(), categories: z.array(z.looseObject({ id: z.string(), source: z.array(z.string().regex(/^Q\d+$/)).default([]), for: z.string() })) }));

export interface WinnerRow { s: string; label?: string; film?: string; filmLabel?: string; isFilm?: string; won: string; t?: string }

export async function pastWinners(net: Net, awardsText: string, o: {
  startYear: number; pack: string; history: readonly Film[];
  /** The mod's id for a person, by their id in the source. */
  personId: (q: string, kind: 'actor' | 'director') => string | undefined;
}): Promise<{ records: Omit<PastAward, 'ext'>[]; missing: string[] }> {
  const bodies = SOURCES.parse(JSON.parse(awardsText.replace(/^\uFEFF/, '')));
  const films = new Map(o.history.map((f) => [f.id.slice(f.id.lastIndexOf('.') + 1).toUpperCase(), f]));
  const first = Math.min(...o.history.map((f) => f.year));
  const records: Omit<PastAward, 'ext'>[] = [], missing: string[] = [];
  for (const b of bodies) for (const c of b.categories) {
    if (!c.source.length) { missing.push(`${b.id.split('.').pop()} ${c.id}: no source in awards.json`); continue; }
    const rows: WinnerRow[] = [];
    // One award at a time: together they are too much for the source to answer.
    for (const q of c.source) {
      rows.push(...await net.sparql(`SELECT ?s ?label ?film ?filmLabel ?isFilm ?won ?t WHERE { { ?s p:P166 ?x. ?x ps:P166 wd:${q}. BIND("1" AS ?won) } UNION { ?s p:P1411 ?x. ?x ps:P1411 wd:${q}. BIND("0" AS ?won) }
        ?x pq:P585 ?t. BIND(EXISTS { ?s wdt:P57 ?d } AS ?isFilm) OPTIONAL { ?x pq:P1686 ?film. ?film rdfs:label ?filmLabel. FILTER(LANG(?filmLabel) = "en") } ?s rdfs:label ?label. FILTER(LANG(?label) = "en") } ORDER BY ?t ?s`) as unknown as WinnerRow[]);
    }
    const found = honoursOf(rows, { kind: c.for, nextYear: b.week <= b.closes });
    const byYear = new Map<number, typeof found>();
    for (const x of found) byYear.set(x.year, [...(byYear.get(x.year) ?? []), x]);
    for (const [year, list] of [...byYear].sort((x, y) => x[0] - y[0])) {
      if (year >= o.startYear || year < first) continue;
      list.forEach((x, i) => {
        const f = films.get(x.filmQ), person = x.personQ ? o.personId(x.personQ, c.for === 'director' ? 'director' : 'actor') : undefined;
        records.push({ id: `${o.pack}:honour.${b.id.split('.').pop()}_${c.id}_${year}_${i + 1}`, awardId: b.id, category: c.id, year, won: x.won, ...(f ? { filmId: f.id } : { film: x.film }), ...(person ? { personId: person } : x.person ? { person: x.person } : {}) });
      });
    }
    for (let y = o.startYear - 1; y >= o.startYear - 10; y--) if (!byYear.get(y)?.some((x) => x.won)) missing.push(`${b.id.split('.').pop()} ${c.id}: no winner found for the films of ${y}`);
  }
  return { records, missing };
}

const idOf = (u: string) => u.split('/').pop()!;
/** The rows of one category, tidied: a year's films or people once each, with whoever won marked. */
export function honoursOf(rows: readonly WinnerRow[], o: { kind: string; nextYear: boolean }): { year: number; won: boolean; filmQ: string; film: string; personQ?: string; person?: string }[] {
  const people = o.kind === 'lead' || o.kind === 'supporting' || o.kind === 'director' || o.kind === 'newcomer';
  const out = new Map<string, { year: number; won: boolean; filmQ: string; film: string; personQ?: string; person?: string }>();
  for (const r of rows) {
    const isFilm = r.isFilm === 'true', filmQ = isFilm ? r.s : r.film, film = isFilm ? r.label : r.filmLabel;
    // Named for a film, or for a person with the film they were named for. A person without one can't be placed.
    if (!r.t || !filmQ || !film || (people && isFilm)) continue;
    // A ceremony early in the year is for the films of the year before; one dated in autumn or later already is that year.
    const d = new Date(r.t), stamp = d.getUTCMonth() === 0 && d.getUTCDate() === 1, year = o.nextYear && (stamp || d.getUTCMonth() < 9) ? d.getUTCFullYear() - 1 : d.getUTCFullYear();
    const key = `${year}|${idOf(filmQ)}|${people ? idOf(r.s) : ''}`, old = out.get(key);
    out.set(key, { year, won: r.won === '1' || !!old?.won, filmQ: idOf(filmQ), film, ...(people ? { personQ: idOf(r.s), person: r.label! } : {}) });
  }
  return [...out.values()].sort((a, b) => a.year - b.year || Number(b.won) - Number(a.won) || a.film.localeCompare(b.film));
}
