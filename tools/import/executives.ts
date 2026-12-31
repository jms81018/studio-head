import type { BalanceConfig, Executive } from '../../engine';
import { money } from './fame';
import { GENRES, genreShares, type G } from './genres';
import { field, linkTargets, withoutNotes } from './infobox';
import { buckets, chunks, type Net } from './net';
import { barred } from './select';
import { genderOf } from './slate';
import type { SourceFilm, SourcePerson } from './sources';

/**
 * Producers and studio bosses. Producers come from the films' producer credits; bosses from each studio's Wikipedia page as it stood
 * when the game starts ("key people"), or from `heads` in the private studios.json. Nobody is written in this file.
 */
export interface Boss { person: string; title: string; from?: number }

const CHIEF = /chair|chief exec|\bCEO\b|president|\bhead\b|founder|partner|manag|\bCOO\b|chief operat|director/i;
/** Lower is higher up. */
export const seniority = (title: string) => (/vice|former|assistant|\bVP\b/i.test(title) ? 9 : /chair|chief exec|\bCEO\b/i.test(title) ? 0 : /president|\bhead\b/i.test(title) ? 1 : /founder/i.test(title) ? 2 : 3);

/** The bosses in a company page's infobox, highest first: article title and job. */
export function keyPeople(text: string): { article: string; title: string }[] {
  // Older pages end each line with the bar instead of starting the next one with it.
  const t = withoutNotes(text).replace(/\|[ \t]*\n\s*(\w+)\s*=/g, '\n|$1 =');
  const raw = field(t, 'key_people') || field(t, 'key people');
  const items = raw.replace(/\{\{(?:plainlist|ubl|unbulleted list|plain list|flatlist)\s*\|?/gi, '\n').replace(/\[\[[^\]]*\]\]/g, (m) => m.replace(/\|/g, '\u0001')).split(/\n\s*\*|\n|<br\s*\/?>|\||\}\}|;/i);
  const out: { article: string; title: string }[] = [];
  let waiting: { article: string; title: string } | undefined;
  for (const item of items) {
    const plain = /^\s*((?:[A-Z][\w.'’-]+\s+){1,3}[A-Z][\w.'’-]+)\s*[,(]/.exec(item)?.[1];
    const linked = /^\W*\[\[/.test(item) ? linkTargets(item.replace(/\u0001/g, '|'))[0] : undefined;
    const article = plain ?? (linked && !CHIEF.test(linked.replace(/\s*\(.*\)$/, '')) ? linked : undefined);
    const title = (plain ? item.slice(item.indexOf(plain) + plain.length) : article ? item.replace(/^[^[]*\[\[[^\]]*\]\]/, '') : item).replace(/\[\[(?:[^\]\u0001]*\u0001)?([^\]]*)\]\]/g, '$1').replace(/'{2,}|<[^>]+>|[()]/g, ' ').replace(/^[\s,:;–—-]+|[\s,:;.–—-]+$/g, '').replace(/\s+/g, ' ');
    // The job is often on the line below the name.
    if (article) { waiting = { article, title }; out.push(waiting); } else if (waiting && !waiting.title) waiting.title = title;
  }
  return out.filter((x) => CHIEF.test(x.title) && seniority(x.title) < 9 && x.title.length <= 60 && !/ of /i.test(x.title)).sort((a, b) => seniority(a.title) - seniority(b.title));
}

/** Film → its producers. */
export async function fetchProducers(net: Net, films: readonly string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  for (const part of buckets(films, 250)) {
    for (const r of await net.sparql(`SELECT ?f ?p WHERE { VALUES ?f { ${part.map((i) => `wd:${i}`).join(' ')} } ?f wdt:P162 ?p }`)) {
      const l = out.get(r.f!);
      if (!l) out.set(r.f!, [r.p!]); else if (!l.includes(r.p!)) l.push(r.p!);
    }
  }
  for (const l of out.values()) l.sort();
  return out;
}

/** People by article title. */
export async function personIds(net: Net, titles: readonly string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const part of chunks([...new Set(titles)].sort(), 40)) {
    for (const r of await net.sparql(`SELECT ?t ?p WHERE { VALUES ?n { ${part.map((t) => `${JSON.stringify(t)}@en`).join(' ')} } ?a schema:name ?n; schema:isPartOf <https://en.wikipedia.org/>; schema:about ?p. ?p wdt:P31 wd:Q5. BIND(STR(?n) AS ?t) }`)) out.set(r.t!, r.p!);
  }
  return out;
}

/** How much a producer has put on screens lately: takings of the last ten years, the older the less. */
export function producerScores(cfg: BalanceConfig, films: readonly SourceFilm[], producers: ReadonlyMap<string, readonly string[]>, startYear: number): Map<string, { score: number; films: SourceFilm[] }> {
  const out = new Map<string, { score: number; films: SourceFilm[] }>();
  for (const f of films) for (const id of producers.get(f.id) ?? []) {
    const x = out.get(id) ?? { score: 0, films: [] };
    x.films.push(f);
    const age = startYear - f.year;
    if (age <= 10) x.score += Math.sqrt(Math.max(0, money(cfg, f, startYear)) / 1e6) * (1 - age * 0.05);
    out.set(id, x);
  }
  return out;
}

export function executives(o: {
  startYear: number;
  id: (q: string) => string;
  genreId: (g: G) => string;
  people: ReadonlyMap<string, SourcePerson>;
  scores: ReturnType<typeof producerScores>;
  /** Asked for by name. */
  always: ReadonlySet<string>;
  /** In as actors or directors already, or asked to be left out. */
  skip: ReadonlySet<string>;
  bosses: readonly { studioId: string; boss: Boss }[];
  count: number;
}): Executive[] {
  // Someone running a company is an adult: with no birth date in the source, they are taken to be 48, and flagged.
  const bosses = new Set(o.bosses.map((b) => b.boss.person));
  const bornOf = (id: string) => o.people.get(id)?.born ?? (bosses.has(id) ? String(o.startYear - 48) : undefined);
  const jobs = new Map<string, { studioId: string; boss: Boss }[]>();
  for (const b of o.bosses) jobs.set(b.boss.person, [...(jobs.get(b.boss.person) ?? []), b]);
  const ok = (id: string) => { const p = o.people.get(id); const born = bornOf(id); return !!p && !!born && !barred({ ...p, born }, o.startYear) && Number(born.slice(0, 4)) > o.startYear - 90; };
  const must = [...new Set([...jobs.keys(), ...o.always])].filter(ok);
  const best = [...o.scores].filter(([id, s]) => s.films.length >= 3 && !o.skip.has(id) && !must.includes(id) && ok(id)).sort((a, b) => b[1].score - a[1].score || a[0].localeCompare(b[0])).slice(0, Math.max(0, o.count - must.length)).map(([id]) => id);
  return [...must, ...best].sort().map((id) => {
    const p = o.people.get(id)!;
    const films = o.scores.get(id)?.films ?? [];
    const born = Number(bornOf(id)!.slice(0, 4));
    const mine = jobs.get(id) ?? [];
    const [first, ...rest] = p.name.replace(/\s*\(.*\)$/, '').split(' ');
    const share = GENRES.map((g) => [g, films.reduce((s, f) => s + (genreShares(f)[g] ?? 0), 0) / Math.max(1, films.length)] as const).filter(([, v]) => v >= 0.2).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const firstYear = Math.min(...films.map((f) => f.year), ...(p.workStart && p.workStart >= born + 16 ? [p.workStart] : []));
    const estimated = [...(p.born ? [] : ['birthYear']), ...(p.gender ? [] : ['gender']), ...(firstYear === Infinity ? ['debutYear'] : []), ...(mine.some((j) => !j.boss.from) ? ['jobs'] : [])];
    const debut = Math.min(o.startYear - 1, firstYear === Infinity ? born + 25 : firstYear, ...mine.flatMap((j) => (j.boss.from ? [j.boss.from] : [])));
    return {
      id: o.id(id), name: { first: first!, last: rest.join(' ') || first!, ...(rest.length ? {} : { billing: first! }) }, gender: genderOf(p.gender), birthYear: born, debutYear: debut,
      nationality: p.countries.includes('US') ? 'US' : p.countries[0] ?? 'US', bio: '',
      roles: [...(films.length || !mine.length || o.always.has(id) ? ['producer' as const] : []), ...(mine.length ? ['executive' as const] : [])],
      jobs: mine.map((j) => ({ studioId: j.studioId, title: j.boss.title[0]!.toUpperCase() + j.boss.title.slice(1), from: j.boss.from ?? o.startYear - 1 })),
      genres: Object.fromEntries(share.map(([g, v]) => [o.genreId(g), Math.round(20 * v)])),
      ext: { ...(/^Q\d+$/.test(id) ? { source: id } : {}), ...(estimated.length ? { estimated } : {}) },
    } satisfies Executive;
  });
}
