/**
 * Networks and shows: what was on the air as the game opens, and what started later. Facts only: how a show does in the game is
 * rolled in every save. Reach, patience and tastes are estimates.
 */
import type { Network, TvShow } from '../../engine';
import { GENRES, genreShares, mainGenre, type G } from './genres';
import { credited, field, linkTargets, names } from './infobox';
import { barred } from './select';
import { buckets, chunks, type Net } from './net';
import type { SourcePerson } from './sources';
import { studioKey, type StudioPick } from './studios';

/** Importer/networks.json, yours to edit: networks to change or skip, and which companies belong to a studio. */
export interface TvSettings { networks?: { name: string; shortName?: string; kind?: Network['kind']; reach?: number; patience?: number; from?: number; /** The name it went by when the game opens. */ called?: string; skip?: boolean }[]; makers?: Record<string, string[]>; /** Titles to leave out. */ skipShows?: string[] }
export interface SourceShow {
  id: string; title: string; article?: string; links: number; start: string; end?: string; networks: string[]; genres: string[]; minutes?: 30 | 60; companies: string[]; starring: { title: string; plain: boolean }[]; cast: string[]; premise?: string;
}
interface SourceNetwork { id: string; name: string; kinds: string[]; from?: number; country?: string }

const usa = 'wd:Q30';
/** Shows a network can have at the start (half as many new ones a year), and the fewest that make a network worth having. */
const MOST: Record<Network['kind'], number> = { broadcast: 11, cable: 6, premium: 5, streaming: 8 };
const FEWEST = 8, ADULT = 19;
/** Series, sitcoms, animated series, miniseries left out. */
const SERIES = 'wd:Q5398426 wd:Q21191270 wd:Q581714 wd:Q117467246 wd:Q526877';
const NOT_DRAMA = /reality|game show|talk show|quiz|news|documentary|docu|variety|sports|soap opera|telenovela|late-night|children|preschool|kids|teen sitcom|educational|sketch|talent|cooking|professional wrestling|anime|web series|miniseries|awards/i;
const KIDS_NETWORK = /children|kids|preschool/i;
/** An infobox's genre field as plain words, with the ones television uses turned into the film list's. */
const genreWords = (raw: string) => raw.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>/gi, '').replace(/<ref[\s\S]*?<\/ref>/gi, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/\{\{[a-z ]+\|/gi, '*').split(/[*\n,]|<br[^>]*>/).map((x) => x.replace(/[{}|]/g, '').trim().toLowerCase()).filter(Boolean)
  .map((x) => (/sitcom|mockument/.test(x) ? `${x} comedy` : /procedural|detective|police/.test(x) ? `${x} crime` : x));
/** What a show is first said to be: its genres are listed in order, unlike a film's. */
export function showGenre(s: { genres: readonly string[] }): G {
  if (s.genres.some((g) => /animat/i.test(g))) return 'animation';
  for (const g of s.genres) { const m = mainGenre({ genres: [g] }); if (m !== 'drama' || /drama/i.test(g)) return m; }
  return mainGenre({ genres: [...s.genres] });
}
const yearOf = (d: string) => new Date(d).getUTCFullYear();
const weekOf = (d: string) => { const x = new Date(d); return Math.min(52, Math.max(1, Math.ceil((x.getUTCMonth() * 30.4 + x.getUTCDate()) / 7.02))); };
const say = (s: string) => process.stdout.write(`\r  ${s.padEnd(70)}`);

/** What sort of network the source's words describe. Paying viewers can't be told from cable for certain: networks.json settles it. */
export function networkKind(labels: readonly string[]): Network['kind'] {
  const l = labels.join('; ').toLowerCase();
  if (/streaming|over-the-top|video on demand/.test(l)) return 'streaming';
  if (/cable channel/.test(l)) return 'cable';
  if (/subscription television channel|premium/.test(l)) return 'premium';
  if (/television network|public broadcaster/.test(l)) return 'broadcast';
  return 'cable';
}

/** "''[[Some Show (TV series)|Some Show]]'' {{small|(8/10.5)}}" on a season's schedule page: article → percent of homes watching. */
export function seasonRatings(article: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const m of article.matchAll(/''\[\[([^\]|#]+)(?:\|[^\]]*)?\]\]'+\s*(?:<br\s*\/?>)?\s*(?:\{\{small\|\([\d:]+ [ap]\.m\.\)\}\}\s*)?\{\{small\|\s*\(\d+\/(\d+(?:\.\d+)?)\)/g)) if (!out.has(m[1]!.trim())) out.set(m[1]!.trim(), Number(m[2]));
  return out;
}

/** A show's runs, oldest first. Moving network between seasons is the same run; one that came back years later has two ("first_aired2" and so on). An open run has no end. */
export function runs(text: string): { from: string; to?: string }[] {
  const out: { from: string; to?: string }[] = [];
  for (const k of ['', '2', '3', '4']) {
    const dates = (f: string) => [...field(text, f + k).matchAll(/\|\s*(\d{4})\s*\|\s*(\d{1,2})\s*\|\s*(\d{1,2})/g)].map((m) => `${m[1]}-${m[2]!.padStart(2, '0')}-${m[3]!.padStart(2, '0')}`);
    const [from, sameField] = dates('first_aired'), to = dates('last_aired').at(-1) ?? sameField;
    const before = out.at(-1);
    if (from && before?.to && Date.parse(from) - Date.parse(before.to) < 450 * 864e5) { if (to) before.to = to; else delete before.to; } else if (from) out.push({ from, ...(to ? { to } : {}) });
  }
  return out;
}
/** Made for children, or not a scripted show at all, by its own opening words. */
export const leftOut = (text: string): boolean => {
  const words = `${/\{\{short description\|([^{}]*)/i.exec(text)?.[1] ?? ''} ${text.slice(Math.max(0, text.search(/\n'''/)), Math.max(0, text.search(/\n'''/)) + 500)}`;
  return /children's|preschool|for kids|educational|reality|game show|talk show|variety|music (?:video|television|program)|wrestling|clip show|documentary|docuseries|news program|sports|late-night|miniseries|limited series|anthology of/i.test(words) || NOT_DRAMA.test(field(text, 'genre'));
};

/** Minutes with the breaks: under forty is a half-hour show. */
export const showLength = (raw: string): 30 | 60 | undefined => { const m = [...raw.matchAll(/(\d{2,3})/g)].map((x) => Number(x[1])).filter((v) => v >= 15 && v <= 120); const two = m.slice(0, 2); return two.length ? (two.reduce((a, b) => a + b, 0) / two.length < 37 ? 30 : 60) : undefined; };

export async function fetchShows(net: Net, startYear: number, endYear: number, minLinks: number): Promise<{ shows: SourceShow[]; networks: Map<string, SourceNetwork> }> {
  say('television shows');
  const found = await net.sparql(`SELECT ?s (MIN(?d) AS ?start) (MAX(?e) AS ?end) (SAMPLE(?l) AS ?links) WHERE { VALUES ?k { ${SERIES} } ?s wdt:P31 ?k; wdt:P495 ${usa}; wikibase:sitelinks ?l. FILTER(?l >= ${minLinks}) ?s wdt:P580 ?d. OPTIONAL { ?s wdt:P582 ?e } } GROUP BY ?s`);
  const open = `${startYear}-01-14`;
  const shows = new Map<string, SourceShow>();
  for (const r of found) {
    if (!r.start || yearOf(r.start) > endYear || (r.end && r.end.slice(0, 10) < open)) continue;
    shows.set(r.s!, { id: r.s!, title: '', links: Number(r.links), start: r.start.slice(0, 10), ...(r.end ? { end: r.end.slice(0, 10) } : {}), networks: [], genres: [], companies: [], starring: [], cast: [] });
  }
  const label = (v: string, as: string) => `OPTIONAL { ?${v} rdfs:label ?${as}En FILTER(lang(?${as}En) = "en") } OPTIONAL { ?${v} rdfs:label ?${as}Mul FILTER(lang(?${as}Mul) = "mul") } BIND(COALESCE(?${as}En, ?${as}Mul) AS ?${as})`;
  let n = 0;
  for (const part of buckets([...shows.keys()], 120)) {
    say(`television facts ${(n += part.length)} of ${shows.size}`);
    const v = part.map((i) => `wd:${i}`).join(' ');
    for (const r of await net.sparql(`SELECT ?s ?title ?article WHERE { VALUES ?s { ${v} } OPTIONAL { ?a schema:about ?s; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?article } ${label('s', 'title')} }`)) { const s = shows.get(r.s!)!; if (r.title) s.title = r.title; if (r.article) s.article = r.article; }
    for (const r of await net.sparql(`SELECT ?s ?p ?v ?vl WHERE { VALUES ?s { ${v} } VALUES ?p { wdt:P449 wdt:P136 wdt:P272 wdt:P31 } ?s ?p ?v. ${label('v', 'vl')} }`)) {
      const s = shows.get(r.s!)!, p = r.p!.split('/').pop(), add = (l: string[], x?: string) => { if (x && !l.includes(x)) l.push(x); };
      if (p === 'P449') add(s.networks, r.v); else if (p === 'P272') add(s.companies, r.vl); else add(s.genres, r.vl);
    }
  }
  const list = [...shows.values()].filter((s) => s.title && s.article && s.networks.length && !s.genres.some((g) => NOT_DRAMA.test(g))).sort((a, b) => a.id.localeCompare(b.id));
  n = 0;
  for (const part of chunks(list, 50)) {
    say(`television articles ${(n += part.length)} of ${list.length}`);
    const text = await net.intros(part.map((s) => s.article!));
    for (const s of part) {
      const t = text.get(s.article!) ?? '';
      s.starring = credited(field(t, 'starring') || field(t, 'voices'));
      const by = names(field(t, 'company')); if (by.length) s.companies = [...by, ...s.companies.filter((c) => !by.includes(c))];
      const len = showLength(field(t, 'runtime')); if (len) s.minutes = len;
      const told = field(t, 'genre'); if (told) s.genres = [...genreWords(told), ...s.genres.filter((g) => /animat/i.test(g))];
      // The source runs a show and its comeback together. The article knows each run: the one on the air at the start, or the next.
      const r = runs(t), run = r.find((x) => !x.to || x.to >= open) ?? (r.length ? undefined : { from: s.start, ...(s.end ? { to: s.end } : {}) });
      if (!run || leftOut(t)) { shows.delete(s.id); continue; }
      s.start = run.from; if (run.to) s.end = run.to; else delete s.end;
    }
  }
  const kept = list.filter((s) => shows.has(s.id) && s.starring.length && yearOf(s.start) <= endYear);
  // Who was in it, and who made it, as the article stood when the game opens. Old versions come one at a time, so only for shows that can get a slot.
  const count = new Map<string, number>(), asked = new Map<string, number>();
  for (const s of kept) for (const n of s.networks) count.set(n, (count.get(n) ?? 0) + 1);
  const early = kept.filter((s) => s.start < open).sort((a, b) => b.links - a.links || a.id.localeCompare(b.id)).filter((s) => {
    const home = s.networks.filter((n) => count.get(n)! >= FEWEST && (asked.get(n) ?? 0) < MOST.broadcast + 1);
    for (const n of home) asked.set(n, (asked.get(n) ?? 0) + 1);
    return home.length > 0;
  });
  n = 0;
  for (const s of early) {
    say(`shows as they stood at the start ${++n} of ${early.length}`);
    const then = await net.introAsOf(s.article!, `${startYear}-01-15`), cast = credited(field(then, 'starring')).filter((x) => x.title !== s.article && !/^(List of|Characters of|See )| characters$/i.test(x.title)), made = names(field(then, 'company'));
    if (cast.length) s.starring = cast;
    if (made.length) s.companies = [...made, ...s.companies];
  }
  const titles = [...new Set(kept.flatMap((s) => s.starring.slice(0, 6).map((x) => x.title)))];
  const ids = new Map<string, string>();
  n = 0;
  for (const part of buckets(titles, 150)) {
    say(`matching television casts ${(n += part.length)} of ${titles.length}`);
    for (const r of await net.sparql(`SELECT ?t ?p WHERE { VALUES ?n { ${part.map((t) => `${JSON.stringify(t)}@en`).join(' ')} } ?a schema:name ?n; schema:isPartOf <https://en.wikipedia.org/>; schema:about ?p. ?p wdt:P31 wd:Q5. BIND(STR(?n) AS ?t) }`)) ids.set(r.t!, r.p!);
  }
  for (const s of kept) s.cast = [...new Set(s.starring.slice(0, 6).flatMap((x) => { const p = x.plain ? undefined : ids.get(x.title); return p ? [p] : []; }))];
  const networks = new Map<string, SourceNetwork>();
  for (const part of buckets([...new Set(kept.flatMap((s) => s.networks))], 150)) {
    for (const r of await net.sparql(`SELECT ?n ?name ?kl ?i ?c WHERE { VALUES ?n { ${part.map((i) => `wd:${i}`).join(' ')} } ${label('n', 'name')} OPTIONAL { ?n wdt:P31 ?k. ?k rdfs:label ?kl FILTER(lang(?kl) = "en") } OPTIONAL { ?n wdt:P571 ?i } OPTIONAL { ?n wdt:P17 ?c } }`)) {
      if (!r.name) continue;
      const x = networks.get(r.n!) ?? { id: r.n!, name: r.name, kinds: [] };
      if (r.kl && !x.kinds.includes(r.kl)) x.kinds.push(r.kl);
      if (r.i) x.from = Math.min(x.from ?? 9999, yearOf(r.i));
      if (r.c) x.country = x.country === 'Q30' ? 'Q30' : r.c;
      networks.set(r.n!, x);
    }
  }
  say('');
  return { shows: kept, networks };
}


export interface TvOptions {
  startYear: number; settings: TvSettings; picks: readonly StudioPick[]; ratings: ReadonlyMap<string, number>; homes: number;
  people: ReadonlyMap<string, SourcePerson>; personId: (id: string) => string | undefined; genreId: (g: G) => string; studioId: (p: StudioPick) => string; networkId: (id: string) => string; showId: (id: string) => string;
}
/** The networks worth having and their shows, as pack records. */
export function television(src: { shows: readonly SourceShow[]; networks: ReadonlyMap<string, SourceNetwork> }, o: TvOptions): { networks: Network[]; shows: TvShow[]; unplaced: Map<string, number> } {
  const own = new Map((o.settings.networks ?? []).map((n) => [n.name.toLowerCase(), n]));
  const by = new Map<string, SourceShow[]>();
  // The first network that is in the running gets a show listed under several.
  for (const s of src.shows) for (const n of s.networks) by.set(n, [...(by.get(n) ?? []), s]);
  const chosen = [...by].flatMap(([id, l]) => {
    const n = src.networks.get(id), said = n && own.get(n.name.toLowerCase());
    if (!n || said?.skip || (!said && (l.length < FEWEST || n.country !== 'Q30' || n.kinds.some((k) => KIDS_NETWORK.test(k)) || l.filter((s) => (genreShares(s).animation ?? 0) > 0.4).length > l.length / 2))) return [];
    // A show from before the network existed ran somewhere else first.
    const since = said?.from;
    return [{ n, said, shows: since === undefined ? l : l.filter((s) => yearOf(s.start) >= since), kind: said?.kind ?? networkKind(n.kinds) }];
  }).sort((a, b) => b.shows.length - a.shows.length || a.n.id.localeCompare(b.n.id));
  const all = genreMix(src.shows), most = Math.max(...chosen.map((c) => c.shows.length), 1);
  const networks = chosen.map(({ n, said, shows, kind }): Network => {
    const mix = genreMix(shows), first = Math.min(...shows.map((s) => yearOf(s.start)));
    const tastes = Object.fromEntries(GENRES.flatMap((g) => { const v = Math.round(Math.max(-15, Math.min(15, 8 * Math.log2((mix[g] * shows.length + 1) / (all[g] * shows.length + 1))))); return Math.abs(v) >= 3 ? [[o.genreId(g), v]] : []; }));
    return {
      id: o.networkId(n.id), name: said?.called ?? n.name, ...(said?.shortName ? { shortName: said.shortName } : {}), kind,
      // A streaming service buys shows from its first one, not from the day the company began.
      from: said?.from ?? (kind === 'streaming' ? first : Math.min(n.from ?? first, first)),
      reach: said?.reach ?? Math.round(62 + 18 * Math.sqrt(shows.length / most)), patience: said?.patience ?? 60, tastes, bio: '', ext: { source: n.id, estimated: [...(said?.reach ? [] : ['reach']), ...(said?.patience ? [] : ['patience']), 'tastes'] },
    } as Network;
  });
  const alias = new Map<string, StudioPick>();
  for (const p of o.picks) for (const x of [p.choice.name, ...(p.choice.aliases ?? []), ...(o.settings.makers?.[p.choice.name] ?? [])]) alias.set(studioKey(x), p);
  const unplaced = new Map<string, number>(), kindOf = new Map(networks.map((n) => [String(n.ext!.source), n]));
  const maker = (s: SourceShow) => { for (const c of s.companies) { const p = alias.get(studioKey(c)) ?? alias.get(studioKey(c.replace(/\b(Domestic |Network )?(Television|TV)\b.*$/i, ''))); if (p) return p; } for (const c of s.companies.slice(0, 3)) unplaced.set(c, (unplaced.get(c) ?? 0) + 1); return undefined; };
  const room = new Map<string, number>(), shows: TvShow[] = [];
  const skip = new Set((o.settings.skipShows ?? []).map((x) => x.toLowerCase()));
  for (const s of [...src.shows].filter((x) => !skip.has(x.title.toLowerCase())).sort((a, b) => b.links - a.links || a.id.localeCompare(b.id))) {
    const home = s.networks.map((n) => kindOf.get(n)).find(Boolean);
    if (!home) continue;
    const year = yearOf(s.start), week = weekOf(s.start), running = year < o.startYear || s.start < `${o.startYear}-01-05`;
    if (year < home.from) continue;
    // Those running are the best known a network can hold; later ones, the best known of each year.
    const key = `${home.id}:${running ? 'on' : year}`, held = room.get(key) ?? 0;
    if (held >= (running ? MOST[home.kind] : Math.ceil(MOST[home.kind] / 2))) continue;
    room.set(key, held + 1);
    const made = maker(s), rating = running ? o.ratings.get(s.article ?? '') : undefined;
    const cast = s.cast.flatMap((id) => {
      const p = o.people.get(id), known = o.personId(id);
      if (!p || (!known && (!p.born || Number(p.born.slice(0, 4)) > Math.max(o.startYear, year) - ADULT || (running && barred({ ...p, firstFilm: 1900, workStart: 1900 }, o.startYear))))) return [];
      return [{ ...(known ? { personId: known } : {}), name: p.name }];
    }).slice(0, 4);
    shows.push({
      id: o.showId(s.id), title: s.title, networkId: home.id, ...(made ? { studioId: o.studioId(made) } : {}), genre: o.genreId(showGenre(s)), minutes: s.minutes ?? (showGenre(s) === 'comedy' ? 30 : 60), premise: '', year, week,
      ...(rating ? { viewers: Math.round(rating * o.homes) / 100 } : {}), cast, ext: { source: s.id },
    });
  }
  return { networks, shows: shows.sort((a, b) => a.year - b.year || a.week - b.week || a.id.localeCompare(b.id)), unplaced };
}
function genreMix(l: readonly SourceShow[]): Record<G, number> {
  const out = Object.fromEntries(GENRES.map((g) => [g, 0])) as Record<G, number>;
  for (const s of l) out[showGenre(s)] += 1 / l.length;
  return out;
}
/** Who might lead a show: looked up so that ages are known. */
export const showPeople = (l: readonly SourceShow[]): string[] => [...new Set(l.flatMap((s) => s.cast))];
