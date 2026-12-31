import { buckets, chunks, type Net } from './net';
import { parseInfobox } from './infobox';

/** What the sources say, before any selection or estimating. Ids are Wikidata's (Q numbers). */
export interface SourceFilm {
  id: string;
  title: string;
  article?: string;
  /** How many Wikipedia languages cover it: a rough measure of how well known it is today. */
  links: number;
  year: number;
  month: number;
  day: number;
  directors: string[];
  /** Billing order where the infobox gives one, then the rest of the listed cast. */
  cast: string[];
  billed: number;
  genres: string[];
  distributors: string[];
  producers: string[];
  series?: string;
  /** Every series the source puts it in. */
  inSeries?: string[];
  mpa?: string;
  critic?: number;
  audience?: number;
  /** Dollars of the year. */
  budget?: number;
  worldwide?: number;
  domestic?: number;
  minutes?: number;
}

export interface SourcePerson {
  id: string;
  name: string;
  article?: string;
  links: number;
  born?: string;
  died?: string;
  gender?: string;
  countries: string[];
  image?: string;
  workStart?: number;
  firstFilm?: number;
  /** Major awards won and nominations, by year. */
  awards: { year?: number; name: string; won: boolean }[];
  occupations: string[];
}

const ANIMATED = 'wd:Q29168811 wd:Q202866 wd:Q20650540';
const usa = 'wd:Q30';
/** "Some Studio feature films" is a catalogue, not a series people follow. */
export const isStudioList = (series: string | undefined) => !series || /feature films|animated (features|films)|films? by|list of|filmography|classics|canon\b/i.test(series);
const say = (s: string) => process.stdout.write(`\r  ${s.padEnd(70)}`);
/** The English name of ?v, or the "all languages" one that Wikidata now uses for most names of people and films. */
/** A name in English, or the one name the source uses for every language. */
export const label = (v: string, as: string) => `OPTIONAL { ?${v} rdfs:label ?${as}En FILTER(lang(?${as}En) = "en") } OPTIONAL { ?${v} rdfs:label ?${as}Mul FILTER(lang(?${as}Mul) = "mul") } BIND(COALESCE(?${as}En, ?${as}Mul) AS ?${as})`;
const values = (ids: readonly string[]) => ids.map((i) => `wd:${i}`).join(' ');
const push = <T>(m: Map<string, T[]>, k: string, v: T) => { const l = m.get(k); if (!l) m.set(k, [v]); else if (!l.includes(v)) l.push(v); };

/** Names of streaming services. The source lists today's services as distributors of old films they only carry. */
export async function fetchStreamingServices(net: Net): Promise<string[]> {
  const rows = await net.sparql('SELECT DISTINCT ?n WHERE { ?s wdt:P31/wdt:P279* wd:Q59152282; rdfs:label ?n. FILTER(LANG(?n) IN ("en", "mul")) }');
  return [...new Set(rows.map((r) => r.n!))];
}

/** Films from before the first year, found only because they were shown again later, somewhere. One that reached America late still counts. */
export function reissues(ids: readonly string[], first: ReadonlyMap<string, string>, us: ReadonlyMap<string, string>, from: number): string[] {
  const before = (d: string | undefined) => d !== undefined && new Date(d).getUTCFullYear() < from;
  return ids.filter((id) => before(first.get(id)) && (us.get(id) === undefined || before(us.get(id))));
}

/** Whose page each title is. */
const peopleOf = async (net: Net, titles: readonly string[]) => new Map((await net.sparql(`SELECT ?t ?p WHERE { VALUES ?n { ${titles.map((t) => `${JSON.stringify(t)}@en`).join(' ')} } ?a schema:name ?n; schema:isPartOf <https://en.wikipedia.org/>; schema:about ?p. BIND(STR(?n) AS ?t) }`)).map((r) => [r.t!, r.p!]));

/** Theatrical-scale American films (including co-productions) first shown in these years. */
export async function fetchFilms(net: Net, from: number, to: number, minLinks: number): Promise<SourceFilm[]> {
  const films = new Map<string, SourceFilm>();
  // Two quick lists: live-action films year by year (by date, which the service can look up fast), then all animated ones.
  const found = new Map<string, { links: number; date: string }>();
  const note = (rows: Record<string, string>[]) => {
    for (const r of rows) { const h = found.get(r.f!); if (!h || r.dt! < h.date) found.set(r.f!, { links: Number(r.sl), date: r.dt! }); }
  };
  for (let y = from; y <= to; y++) {
    say(`film list ${y}`);
    note(await net.sparql(`SELECT DISTINCT ?f ?sl ?dt WHERE { ?f wdt:P577 ?dt. hint:Prior hint:rangeSafe true.
      FILTER(?dt >= "${y}-01-01T00:00:00Z"^^xsd:dateTime && ?dt < "${y + 1}-01-01T00:00:00Z"^^xsd:dateTime)
      ?f wdt:P495 ${usa}; wdt:P31 wd:Q11424; wikibase:sitelinks ?sl. FILTER(?sl >= ${minLinks}) }`));
  }
  const drawn = await net.sparql(`SELECT DISTINCT ?f ?sl ?dt WHERE { VALUES ?k { ${ANIMATED} } ?f wdt:P31 ?k; wdt:P495 ${usa}; wikibase:sitelinks ?sl; wdt:P577 ?dt. FILTER(?sl >= ${minLinks}) }`);
  note(drawn);
  // Often the only place the source says a film is animated.
  const animated = new Set(drawn.map((r) => r.f!));
  const inRange = [...found].filter(([, f]) => { const y = new Date(f.date).getUTCFullYear(); return y >= from && y <= to; });
  let n = 0;
  for (const part of buckets(inRange.map(([id]) => id), 200)) {
    say(`film titles ${(n += part.length)} of ${inRange.length}`);
    // Television films, shorts and documentaries are left out.
    const rows = await net.sparql(`SELECT ?f ?title ?article WHERE { VALUES ?f { ${values(part)} } FILTER NOT EXISTS { ?f wdt:P31 wd:Q506240 } FILTER NOT EXISTS { ?f wdt:P31 wd:Q24862 } FILTER NOT EXISTS { ?f wdt:P136 wd:Q93204 }
      OPTIONAL { ?a schema:about ?f; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?article } ${label('f', 'title')} }`);
    for (const r of rows) {
      if (!r.title) continue;
      const { links, date } = found.get(r.f!)!;
      const d = new Date(date);
      films.set(r.f!, { id: r.f!, title: r.title!, article: r.article, links, year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), directors: [], cast: [], billed: 0, genres: animated.has(r.f!) ? ['animated film'] : [], distributors: [], producers: [] });
    }
  }
  const ids = [...films.keys()].sort();
  const usDate = new Map<string, string>(), firstDate = new Map<string, string>();
  const scores = new Map<string, { by: string; how: string; v: string }[]>();
  n = 0;
  for (const part of buckets(ids, 120)) {
    say(`film details ${(n += part.length)} of ${ids.length}`);
    const v = values(part);
    const facts = await net.sparql(`SELECT ?f ?p ?v ?vl WHERE { VALUES ?f { ${v} } VALUES ?p { wdt:P57 wdt:P161 wdt:P725 wdt:P136 wdt:P750 wdt:P272 wdt:P179 wdt:P1657 } ?f ?p ?v. ${label('v', 'vl')} }`);
    for (const r of facts) {
      const f = films.get(r.f!)!;
      const add = (l: string[], x: string | undefined) => { if (x && !l.includes(x)) l.push(x); };
      switch (r.p!.split('/').pop()) {
        case 'P57': add(f.directors, r.v); break;
        case 'P161': case 'P725': add(f.cast, r.v); break;
        case 'P136': add(f.genres, r.vl); break;
        case 'P750': add(f.distributors, r.vl); break;
        case 'P272': add(f.producers, r.vl); break;
        case 'P179': if (!isStudioList(r.vl)) f.series ??= r.vl; if (r.vl) add(f.inSeries ??= [], r.vl); break;
        case 'P1657': f.mpa ??= r.vl; break;
      }
    }
    for (const r of await net.sparql(`SELECT ?f ?by ?how ?v WHERE { VALUES ?f { ${v} } VALUES ?by { wd:Q105584 wd:Q150248 wd:Q37312 wd:Q2972775 } ?f p:P444 ?s. ?s ps:P444 ?v; pq:P447 ?by. OPTIONAL { ?s pq:P459 ?how } }`)) {
      push(scores as Map<string, unknown[]>, r.f!, { by: r.by!, how: r.how ?? '', v: r.v! });
    }
    for (const r of await net.sparql(`SELECT ?f (MIN(?d) AS ?date) WHERE { VALUES ?f { ${v} } ?f p:P577 ?s. ?s ps:P577 ?d; pq:P291 ${usa} } GROUP BY ?f`)) usDate.set(r.f!, r.date!);
    for (const r of await net.sparql(`SELECT ?f (MIN(?d) AS ?date) WHERE { VALUES ?f { ${v} } ?f wdt:P577 ?d } GROUP BY ?f`)) firstDate.set(r.f!, r.date!);
    for (const r of await net.sparql(`SELECT ?f ?p (MAX(?a) AS ?amount) WHERE { VALUES ?f { ${v} } VALUES (?p ?n) { (p:P2142 psv:P2142) (p:P2130 psv:P2130) } ?f ?p ?s. ?s ?n ?x. ?x wikibase:quantityAmount ?a; wikibase:quantityUnit wd:Q4917 } GROUP BY ?f ?p`)) {
      const f = films.get(r.f!)!;
      if (r.p!.endsWith('P2142')) f.worldwide = Number(r.amount); else f.budget = Number(r.amount);
    }
  }
  for (const id of reissues([...films.keys()], firstDate, usDate, from)) films.delete(id);
  for (const f of films.values()) {
    const d = usDate.get(f.id);
    if (d && Math.abs(new Date(d).getUTCFullYear() - f.year) <= 1) { const x = new Date(d); f.year = x.getUTCFullYear(); f.month = x.getUTCMonth() + 1; f.day = x.getUTCDate(); }
    Object.assign(f, readScores(scores.get(f.id) ?? []));
  }

  // Wikipedia's infobox: money, billing order, distributor.
  const withArticle = [...films.values()].filter((f) => f.article).sort((a, b) => a.id.localeCompare(b.id));
  const stars = new Map<string, { title: string; plain: boolean }[]>();
  n = 0;
  for (const part of chunks(withArticle, 50)) {
    say(`film articles ${(n += part.length)} of ${withArticle.length}`);
    const text = await net.intros(part.map((f) => f.article!));
    for (const f of part) {
      const box = parseInfobox(text.get(f.article!) ?? '');
      if (box.budget) f.budget = box.budget;
      if (box.minutes) f.minutes = box.minutes;
      if (box.worldwide) f.worldwide = box.worldwide;
      if (box.domestic) f.domestic = box.domestic;
      // Wikidata often gives the American gross as the only one: then nobody has reported the rest of the world.
      if (f.domestic && f.worldwide && f.worldwide <= f.domestic * 1.02) delete f.worldwide;
      // Wikidata mixes in foreign distributors, so the article's list wins.
      if (box.distributors.length) f.distributors = box.distributors;
      // A bare year comes through as January 1: the article knows the day.
      if (f.month === 1 && f.day === 1 && box.released && Math.abs(box.released.year - f.year) <= 1) Object.assign(f, box.released);
      if (box.starring.length) stars.set(f.id, box.starring);
    }
  }
  const titles = [...new Set([...stars.values()].flat().map((x) => x.title))].sort();
  const people = new Map<string, string>();
  n = 0;
  for (const part of buckets(titles, 150)) {
    say(`matching cast names ${(n += part.length)} of ${titles.length}`);
    for (const [t, p] of await peopleOf(net, part)) people.set(t, p);
  }
  // A page renamed since the film's article was written still means the same person.
  const linked = new Set([...stars.values()].flat().filter((x) => !x.plain).map((x) => x.title));
  say('following renamed pages');
  const moved = await net.moved(titles.filter((t) => linked.has(t) && !people.has(t)));
  for (const part of buckets([...new Set(moved.values())].sort(), 150)) {
    const now = await peopleOf(net, part);
    for (const [from, to] of moved) { const p = now.get(to); if (p) people.set(from, p); }
  }
  for (const [id, names] of stars) {
    const f = films.get(id)!;
    const billed = [...new Set(names.flatMap((x) => { const p = people.get(x.title); return p && (!x.plain || f.cast.includes(p)) ? [p] : []; }))];
    f.cast = [...billed, ...f.cast.filter((c) => !billed.includes(c))];
    f.billed = billed.length;
  }
  say('');
  return [...films.values()].sort((a, b) => a.id.localeCompare(b.id));
}

/** Critics: the review aggregators' percentages, averaged. Audience: the user rating or the exit-poll grade. */
export function readScores(rows: { by: string; how: string; v: string }[]): { critic?: number; audience?: number } {
  const critic: number[] = [];
  const audience: number[] = [];
  for (const { by, v } of rows) {
    const pct = /^(\d{1,3})\s*%$/.exec(v);
    const of = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+)$/.exec(v);
    const grade = /^([A-F])([+-]?)$/.exec(v);
    if (grade) audience.push(Math.max(20, 92 - (grade[1]!.charCodeAt(0) - 65) * 15 + (grade[2] === '+' ? 5 : grade[2] === '-' ? -5 : 0)));
    else if (by === 'Q37312' && of) audience.push((Number(of[1]) / Number(of[2])) * 100);
    else if (pct && Number(pct[1]) <= 100) critic.push(Number(pct[1]));
    else if (of && Number(of[2]) === 100) critic.push(Number(of[1]));
  }
  const mean = (l: number[]) => (l.length ? Math.round(l.reduce((a, b) => a + b, 0) / l.length) : undefined);
  return { ...(critic.length ? { critic: mean(critic) } : {}), ...(audience.length ? { audience: mean(audience) } : {}) };
}

export async function fetchPeople(net: Net, ids: readonly string[]): Promise<Map<string, SourcePerson>> {
  const out = new Map<string, SourcePerson>();
  let n = 0;
  for (const part of buckets(ids, 150)) {
    say(`people ${(n += part.length)} of ${ids.length}`);
    const v = values(part);
    for (const r of await net.sparql(`SELECT ?p ?name ?article ?links ?human WHERE { VALUES ?p { ${v} } ?p wikibase:sitelinks ?links. BIND(EXISTS { ?p wdt:P31 wd:Q5 } AS ?human) OPTIONAL { ?a schema:about ?p; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?article } ${label('p', 'name')} }`)) {
      if (r.name && r.human === 'true') out.set(r.p!, { id: r.p!, name: r.name, article: r.article, links: Number(r.links), countries: [], awards: [], occupations: [] });
    }
    for (const r of await net.sparql(`SELECT ?p ?k ?v ?vl ?prec WHERE { VALUES ?p { ${v} } { VALUES ?k { wdt:P21 wdt:P18 wdt:P2031 wdt:P106 wdt:P570 } ?p ?k ?v. ${label('v', 'vl')} } UNION { ?p wdt:P27 ?c. ?c wdt:P297 ?v. BIND(wdt:P27 AS ?k) } UNION { ?p p:P569/psv:P569 ?b. ?b wikibase:timeValue ?v; wikibase:timePrecision ?prec. BIND(wdt:P569 AS ?k) } }`)) {
      const p = out.get(r.p!);
      if (!p) continue;
      switch (r.k!.split('/').pop()) {
        case 'P21': p.gender ??= r.vl; break;
        case 'P18': p.image ??= decodeURIComponent(r.v!.split('/').pop()!); break;
        case 'P2031': { const y = new Date(r.v!).getUTCFullYear(); if (y > 1800) p.workStart = Math.min(p.workStart ?? 9999, y); break; }
        case 'P106': if (r.vl && !p.occupations.includes(r.vl)) p.occupations.push(r.vl); break;
        case 'P27': if (!p.countries.includes(r.v!)) p.countries.push(r.v!); break;
        // A birth year is enough; vaguer dates (precision below 9) are not used.
        case 'P569': if (Number(r.prec) >= 9) p.born = !p.born || r.v! < p.born ? r.v!.slice(0, Number(r.prec) >= 11 ? 10 : 4) : p.born; break;
        case 'P570': p.died = r.v!.slice(0, 10); break;
      }
    }
    for (const r of await net.sparql(`SELECT ?p (MIN(YEAR(?d)) AS ?first) WHERE { VALUES ?p { ${v} } { ?f wdt:P161 ?p } UNION { ?f wdt:P57 ?p } UNION { ?f wdt:P725 ?p } ?f wdt:P577 ?d } GROUP BY ?p`)) {
      const p = out.get(r.p!);
      if (p && Number(r.first) > 1800) p.firstFilm = Number(r.first);
    }
    // The big four film awards: anything whose award belongs to them (Q19020 Academy, Q1011547 Golden Globe, Q732997 BAFTA, Q268200 SAG).
    for (const r of await net.sparql(`SELECT ?p ?won ?name ?year WHERE { VALUES ?p { ${v} } { ?p p:P166 ?s. ?s ps:P166 ?a. BIND(1 AS ?won) } UNION { ?p p:P1411 ?s. ?s ps:P1411 ?a. BIND(0 AS ?won) }
      ?a (wdt:P31|wdt:P361|wdt:P279) ?body. VALUES ?body { wd:Q19020 wd:Q1011547 wd:Q732997 wd:Q268200 } ${label('a', 'name')} OPTIONAL { ?s pq:P585 ?t. BIND(YEAR(?t) AS ?year) } }`)) {
      if (/\b(Act(or|ress)|Direct(or|ing))\b/.test(r.name!)) out.get(r.p!)?.awards.push({ ...(r.year ? { year: Number(r.year) } : {}), name: r.name!, won: r.won === '1' });
    }
  }
  say('');
  return out;
}

/** People by typed name (the "always include" list): the best-known person with exactly that English name and a film job. */
export async function findPeople(net: Net, names: readonly string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const list = [...new Set(names)].sort();
  const film = 'FILTER(EXISTS { ?f wdt:P161 ?p } || EXISTS { ?f wdt:P57 ?p })';
  for (const part of chunks(list, 40)) {
    // The exact article title first ("Pat Smith (actor)" is unambiguous), then the name.
    for (const r of await net.sparql(`SELECT ?t ?p WHERE { VALUES ?n { ${part.map((t) => `${JSON.stringify(t)}@en`).join(' ')} } ?a schema:name ?n; schema:isPartOf <https://en.wikipedia.org/>; schema:about ?p. ?p wdt:P31 wd:Q5. ${film} BIND(STR(?n) AS ?t) }`)) out.set(r.t!, r.p!);
    const rows = await net.sparql(`SELECT ?t ?p ?links WHERE { VALUES ?n { ${part.flatMap((t) => [`${JSON.stringify(t)}@en`, `${JSON.stringify(t)}@mul`]).join(' ')} } ?p rdfs:label ?n; wdt:P31 wd:Q5; wikibase:sitelinks ?links. ${film} BIND(STR(?n) AS ?t) }`);
    for (const r of rows.sort((a, b) => Number(b.links) - Number(a.links))) if (!out.has(r.t!)) out.set(r.t!, r.p!);
  }
  // An article that has since been renamed ("Pat Smith (actor)" to "Pat Smith"): the best known of that plain name.
  const plain = new Map(list.filter((t) => !out.has(t) && / \([^)]*\)$/.test(t)).map((t) => [t, t.replace(/ \([^)]*\)$/, '')]));
  if (plain.size) {
    const again = await findPeople(net, [...plain.values()]);
    for (const [t, short] of plain) { const p = again.get(short); if (p) out.set(t, p); }
  }
  return out;
}

/** People who had stopped working before a year, with the year they stopped (the source's end of their working life). */
export async function stoppedBefore(net: Net, ids: readonly string[], year: number): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  for (const part of chunks([...ids].sort(), 200)) {
    for (const r of await net.sparql(`SELECT ?p (MAX(YEAR(?e)) AS ?end) WHERE { VALUES ?p { ${values(part)} } ?p wdt:P2032 ?e } GROUP BY ?p`)) if (Number(r.end) < year) out.set(r.p!, Number(r.end) + 1);
  }
  return out;
}
export const weekOfDate = (d: string): { year: number; week: number } => ({ year: Number(d.slice(0, 4)), week: Math.min(52, Math.max(1, Math.ceil(((Number(d.slice(5, 7)) - 1) * 30.4 + Number(d.slice(8, 10))) / 7.02))) });
