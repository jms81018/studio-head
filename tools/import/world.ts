/**
 * Builds a private "replacement universe" mod from open data: real studios, people and film history up to a start year.
 *   npm run import:world                     # first run and every rerun
 *   npm run import:world -- --start 2008 --out "D:\Somewhere"
 * Nothing it writes may be put in this repo (which is public); it refuses to write inside a git checkout.
 * How every number is worked out: docs/importer.md.
 */
import { readAwards } from './awards';
import { pastWinners } from './winners';
import { franchises, readFranchises } from './franchises';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { contextFor, convertMoney, defaultBalance, directorFee, loadPacks, type Actor, type Director, type Film } from '../../engine';
import { universeConfig } from '../../engine/world/universe';
import { fsPackSource } from '../../platform/node/fsPackSource';
import { arg, dataRoot } from './paths';
import { readSettings, warningBox } from './settings';
import { ACTOR_MIX, DIRECTOR_MIX, billing, creditsByPerson, fameAt, type FameMix } from './fame';
import { executives, fetchProducers, keyPeople, personIds, producerScores, type Boss } from './executives';
import { filmMaker } from './films';
import { GENRES, type G } from './genres';
import { Net } from './net';
import { applyTopGrosses, fetchOpenings, fetchReissued, fetchTopGrosses } from './openings';
import { rateNewActors, rateNewDirectors, selectArrivals, type Arrival } from './arrivals';
import { barred, select, type Candidate, type Selection } from './select';
import { fetchFilms, fetchStreamingServices, fetchPeople, findPeople, type SourceFilm, stoppedBefore, weekOfDate } from './sources';
import { baseSpread, debutOf, rateActors, rateDirectors, summarize, type PersonSummary, type Rated } from './stats';
import { isNonfiction, plannedFilms, slatePeople } from './slate';
import { pickStudios, studioKey, rateStudios, type StudioChoice } from './studios';
import { fetchShows, seasonRatings, showPeople, television, type TvSettings } from './shows';
import { keyframes } from '../../engine/sim/util';

const START = Number(arg('start') ?? 2008);
const ACTORS = Number(arg('actors') ?? 650);
const DIRECTORS = Number(arg('directors') ?? 75);
const STUDIOS = 18;
/** New people a year, keeping the working pool about level (docs/importer.md). */
const NEW_ACTORS = Number(arg('new-actors') ?? 15);
const NEW_DIRECTORS = Number(arg('new-directors') ?? 3);
/** The last full year of real films. */
const END = Math.max(START + 4, new Date().getUTCFullYear() - 1);
/** Years of real releases after the start that studios have planned. */
const PLANNED_YEARS = 3;
/** Films kept per later year as ideas (film_ideas.json). */
const IDEAS_PER_YEAR = 40;
const FILMS_PER_YEAR = 150;
/** Producers and studio bosses kept. */
const EXECUTIVES = Number(arg('executives') ?? 80);
const MIN_LINKS = 10;

const write = (file: string, data: unknown) => writeFileSync(file, typeof data === 'string' ? data : `${JSON.stringify(data, null, 1)}\n`, 'utf8');

const ALWAYS = `# Always include
#
# Type one name per line, spelled as on the person's English Wikipedia page, then run
#   npm run import:world
# again. Everyone here is added whatever their fame, taking a place from the least famous.
# To be sure of the right person, use the page's exact title (for example "Pat Smith (actor)") or their Wikidata number (Q123).
# Someone who acts and directs: add ", director" to make sure the directing half is in too (Pat Smith, director).
# For a producer or studio boss, add ", producer" (Pat Smith, producer).
# Put a minus in front of a name to leave that person out.
#
`;

/** "Pat Smith, director": the directing record of someone who also acts. */
const DIRECTOR = /\s*,\s*director$/i;
const PRODUCER = /\s*,\s*producer$/i;

async function main() {
  const { root } = dataRoot();
  const work = join(root, 'Importer');
  const mod = join(root, 'Mods', `real-${START}`);
  mkdirSync(work, { recursive: true });
  const alwaysFile = join(work, 'always-include.txt');
  const studioFile = join(work, 'studios.json');
  const { studios: settings, lines: typed, warnings } = readSettings(work);
  const lines = typed.filter((l) => !PRODUCER.test(l));
  const askedProducers = typed.filter((l) => PRODUCER.test(l) && !l.startsWith('-')).map((l) => l.replace(PRODUCER, ''));
  if (!existsSync(alwaysFile)) write(alwaysFile, ALWAYS);
  console.log(`Settings folder: ${work}\n  studios.json: ${settings.length} studios\n  always-include.txt: ${typed.length} names`);
  if (warnings.length) console.log(`${warningBox(warnings)}To fix this first, press Ctrl+C, put the files in that folder, and run the command again.\n`);

  console.log(`Building the ${START} universe. The first run downloads for a while; reruns reuse it.\n`);
  const net = new Net(join(work, 'cache'));
  const base = await loadPacks(fsPackSource(fileURLToPath(new URL('../../packs', import.meta.url))));
  const franchiseFile = join(work, 'franchises.json');
  const asked = existsSync(franchiseFile) ? readFranchises(readFileSync(franchiseFile, 'utf8')) : undefined;
  const universe = { startYear: START, startWeek: 1, inventNewcomers: false, rollHidden: true, boxOffice: 'opening_led' as const, systems: ['planned_films', ...(asked ? ['known_characters', 'shared_characters', 'rights_market'] : [])] };
  const ctx = { ...contextFor(base, universeConfig(defaultBalance, universe)), universe };
  const cfg = ctx.cfg;

  // 1. Films, from well before the start (so careers have a past) to four years after (to spot rising names).
  const films = await fetchFilms(net, 1980, START + 4, MIN_LINKS);
  const biggest = await fetchTopGrosses(net);
  const reissued = await fetchReissued(net, biggest);
  applyTopGrosses(films, biggest, reissued);
  const past = films.filter((f) => f.year < START);
  const actorCredits = creditsByPerson(cfg, films, 'cast', START);
  const directorCredits = creditsByPerson(cfg, films, 'directors', START);

  // 2. The people worth looking up, and the ones asked for by name.
  const wanted = lines.filter((l) => !l.startsWith('-')).map((l) => l.replace(DIRECTOR, ''));
  const unwanted = lines.filter((l) => l.startsWith('-')).map((l) => l.slice(1).trim());
  const plain = lines.map((l) => l.replace(/^-\s*/, '').replace(DIRECTOR, ''));
  const named = await findPeople(net, plain.filter((l) => !/^Q\d+$/.test(l)));
  const idOf = (l: string) => (/^Q\d+$/.test(l) ? l : named.get(l));
  const always = new Set(wanted.map(idOf).filter((x): x is string => !!x));
  const never = new Set(unwanted.map(idOf).filter((x): x is string => !!x));
  const asDirector = new Set(lines.filter((l) => DIRECTOR.test(l)).map((l) => idOf(l.replace(DIRECTOR, ''))).filter((x): x is string => !!x));
  const notFound = plain.filter((l) => !idOf(l));
  const look = new Set(always);
  for (const [id, l] of actorCredits) if (l.filter((c) => c.weight > 0.1 && c.film.year >= 1990).length >= 2) look.add(id);
  for (const [id, l] of directorCredits) if (l.filter((c) => c.film.year >= 1990).length >= 2) look.add(id);
  const people = await fetchPeople(net, [...look]);

  // The second batch: films since, and the people whose careers began in them. Asked for separately, so the first batch stays as it is.
  const known = new Set(films.map((f) => f.id));
  const allFilms = END > START + 4 ? [...films, ...(await fetchFilms(net, START + 5, END, MIN_LINKS)).filter((f) => !known.has(f.id))] : films;
  if (allFilms !== films) applyTopGrosses(allFilms.filter((f) => !known.has(f.id)), biggest, reissued);
  const allCast = creditsByPerson(cfg, allFilms, 'cast', START);
  const allCrew = creditsByPerson(cfg, allFilms, 'directors', START);
  const extra = new Set<string>();
  for (const [id, l] of allCast) if (!people.has(id) && l.filter((c) => c.weight > 0.1 && c.film.year >= START).length >= 2) extra.add(id);
  for (const [id, l] of allCrew) if (!people.has(id) && l.filter((c) => c.film.year >= START).length >= 2) extra.add(id);
  const allPeople = new Map([...people, ...(await fetchPeople(net, [...extra]))]);

  // 3. Fame at the start, and four years on; directors first, so nobody is in twice.
  const rank = (credits: typeof actorCredits, count: number, rising: number, exclude: ReadonlySet<string>, who: ReadonlySet<string>, minBilled: number, mix: FameMix): Selection =>
    select(credits, people, fameAt(credits, people, START - 1, mix), fameAt(credits, people, START + 4, mix), { count, rising, startYear: START, always: who, exclude, activeSince: START - 5, minBilled, voices: credits === directorCredits });
  const actorFame = fameAt(actorCredits, people, START - 1);
  const directorFame = fameAt(directorCredits, people, START - 1, DIRECTOR_MIX);
  // An actor whose directing earns a place of its own is in as both. A director who only takes small parts is in once.
  const mostlyDirects = new Set<string>();
  for (const id of directorCredits.keys()) {
    const a = actorFame.get(id)?.score ?? 0;
    const d = directorFame.get(id)?.score ?? 0;
    if (a > 0 && d > 0 && a * 1.5 <= d) mostlyDirects.add(id);
  }
  const directors = rank(directorCredits, DIRECTORS, 4, never, new Set([...always].filter((i) => asDirector.has(i) || mostlyDirects.has(i) || (directorCredits.has(i) && !actorCredits.has(i)))), 2, DIRECTOR_MIX);
  const taken = new Set([...never, ...mostlyDirects]);
  const actors = rank(actorCredits, ACTORS, Math.round(ACTORS * 0.2), taken, new Set([...always].filter((i) => !taken.has(i))), 3, ACTOR_MIX);

  // The second batch, by year of arrival. Someone who arrives as both is in as the one they are best known for.
  const inAlready = new Set([...never, ...actors.chosen.map((c) => c.id), ...directors.chosen.map((c) => c.id)]);
  const arrive = (credits: typeof allCast, mix: FameMix, perYear: number, exclude: ReadonlySet<string>) =>
    selectArrivals(credits, allPeople, mix, { startYear: START, endYear: END, perYear, always, exclude });
  const ownDirecting = new Set([...allCrew].filter(([id, l]) => l.length > (allCast.get(id)?.filter((c) => c.weight > 0.1).length ?? 0)).map(([id]) => id));
  const actorsDirecting = new Set([...allCrew.keys()].filter((id) => allCast.has(id) && !ownDirecting.has(id) && !asDirector.has(id)));
  const newDirectors = arrive(allCrew, DIRECTOR_MIX, NEW_DIRECTORS, new Set([...inAlready, ...actorsDirecting]));
  const newActors = arrive(allCast, ACTOR_MIX, NEW_ACTORS, new Set([...inAlready, ...newDirectors.map((c) => c.id)]));

  // 4. Studios.
  const streaming = new Set((await fetchStreamingServices(net)).map(studioKey));
  for (const f of past) f.distributors = f.distributors.filter((d) => !streaming.has(studioKey(d)));
  const { picks, byFilm, left, studioOf, partnersOf } = pickStudios(cfg, past, START, settings, STUDIOS);
  if (!picks.length) throw new Error('No studios found in the downloaded films.');
  const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'x';
  const PACK = `real_${START}`;
  const pid = (kind: 'actor' | 'director', id: string) => `${PACK}:${kind}.${id.toLowerCase()}`;
  const genreId = (g: G) => `base:genre.${g}`;
  const coming = films.filter((f) => f.year >= START && f.year < START + PLANNED_YEARS && !isNonfiction(f));
  for (const f of coming) f.distributors = f.distributors.filter((d) => !streaming.has(studioKey(d)));
  const later = new Map(picks.map((p) => [p, coming.filter((f) => studioOf(f) === p || partnersOf(f).includes(p))]));
  const founded = await foundedYears(net, picks.map((p) => p.choice.name));
  const studios = rateStudios(cfg, picks, Object.values(base.db.studios), { startYear: START, id: (k) => `${PACK}:studio.${slug(k)}`, genreId, founded, later, toFeeYear: (v) => convertMoney(cfg, v, 1985, START, 'productionCost') });

  // 5. Stats.
  const mid = { critic: mean(past.map((f) => f.critic)), audience: mean(past.map((f) => f.audience)) };
  const sumUp = (l: Candidate[], credits: typeof actorCredits) => new Map(l.map((c) => [c.id, summarize(c, credits.get(c.id)!, START, mid)]));
  const aSum = sumUp(actors.chosen, actorCredits);
  const dSum = sumUp(directors.chosen, directorCredits);
  const spread = baseSpread(contextFor(base, defaultBalance), 1985);
  const input = { startYear: START, feeYear: START, universe: ctx, base: spread };
  const aRated = rateActors(actors.chosen, aSum, input);
  const dRated = rateDirectors(directors.chosen, dSum, input);

  const allMid = { critic: mean(allFilms.map((f) => f.critic)), audience: mean(allFilms.map((f) => f.audience)) };
  const sumLater = (l: Arrival[], credits: typeof allCast) => new Map(l.map((c) => [c.id, summarize(c, credits.get(c.id)!, END + 1, allMid)]));
  const naSum = sumLater(newActors, allCast);
  const ndSum = sumLater(newDirectors, allCrew);
  const naRated = rateNewActors(newActors, naSum, { endYear: END, feeYear: START, universe: ctx, base: spread });
  const ndRated = rateNewDirectors(newDirectors, ndSum, { endYear: END, base: spread });

  // Who had stopped working before the game opens, by the source's own dates. Some of those dates are wrong: whoever has a film since hadn't stopped.
  const retired = await stoppedBefore(net, [...actors.chosen, ...directors.chosen].map((c) => c.id), START);
  for (const id of [...retired.keys()]) if ([...(allCast.get(id) ?? []), ...(allCrew.get(id) ?? [])].some((c) => c.film.year >= START)) retired.delete(id);
  if (retired.size) console.log(`Already retired in ${START}: ${[...retired.keys()].map((id) => people.get(id)!.name).join(', ')}.`);
  /** Directors who come with one of the studios' upcoming films (6b). */
  let xdSum = new Map<string, PersonSummary>();
  const person = (c: Candidate, r: Rated, kind: 'actor' | 'director', hidden: string[], arrives?: number) => {
    const s = (kind === 'actor' ? [aSum, naSum] : [dSum, ndSum, xdSum]).map((m) => m.get(c.id)).find((x) => x)!;
    const [first, ...rest] = c.person.name.replace(/\s*\(.*\)$/, '').split(' ');
    const estimated = [!c.person.gender && 'gender', !c.person.countries.length && 'nationality', !c.person.firstFilm && 'debutYear', c.person.born!.length <= 4 && 'birthYear'].filter(Boolean);
    return {
      id: pid(kind, c.id), name: { first: first!, last: rest.join(' ') || first!, ...(rest.length ? {} : { billing: first! }) },
      gender: /female|woman/.test(c.person.gender ?? '') ? 'female' : /^(male|man|cisgender man|trans man)/.test(c.person.gender ?? '') ? 'male' : 'nonbinary',
      birthYear: Number(c.person.born!.slice(0, 4)), debutYear: arrives ?? Math.min(START - 1, debutOf(c, s, kind === 'actor' ? 5 : 16)),
      nationality: c.person.countries.includes('US') ? 'US' : c.person.countries[0] ?? 'US', bio: '',
      career: retired.has(c.id) ? { ...r.career, retireAge: Math.max(15, retired.get(c.id)! - Number(c.person.born!.slice(0, 4))) } : r.career, ...(c.person.died ? { died: weekOfDate(c.person.died) } : {}), salary: { base: r.fee }, genres: Object.fromEntries(GENRES.filter((g) => r.genres[g] !== 0).map((g) => [genreId(g), r.genres[g]])), tags: r.tags,
      stats: r.stats, hidden: Object.fromEntries(hidden.map((k) => [k, 50])),
      ext: { source: c.id, ...(estimated.length ? { estimated } : {}) },
    };
  };
  const ACTOR_TRAITS = ['consistency', 'ego', 'leakRisk', 'professionalism'];
  const DIRECTOR_TRAITS = ['consistency', 'ego', 'budgetDiscipline', 'professionalism'];
  const actorRecs = [
    ...actors.chosen.map((c) => person(c, aRated.get(c.id)!, 'actor', ACTOR_TRAITS)),
    ...newActors.map((c) => person(c, naRated.get(c.id)!, 'actor', ACTOR_TRAITS, c.arrives)),
  ] as unknown as Actor[];
  const directorRec = (c: Candidate, r: Rated, at?: number): Director => {
    const d = person(c, r, 'director', DIRECTOR_TRAITS, at) as unknown as Director;
    // The going rate for what they deliver: ask the game itself, with an open price.
    const probe = { ...ctx, currencyYears: { ...ctx.currencyYears, [PACK]: START } };
    const [lo, hi] = [0, 1e12].map((baseFee) => directorFee(probe, { ...d, id: d.id, debutYear: Math.min(d.debutYear, START - 1), salary: { base: baseFee } }, { year: START, week: 1 }));
    const market = lo! / cfg.salary.clampMin;
    d.salary = { base: Math.round(Math.min(hi!, market) / 1000) * 1000 };
    r.fee = d.salary.base;
    return d;
  };
  const directorRecs = [...directors.chosen.map((c) => ({ c, r: dRated.get(c.id)!, at: undefined as number | undefined })), ...newDirectors.map((c) => ({ c: c as Candidate, r: ndRated.get(c.id)!, at: c.arrives as number | undefined }))].map(({ c, r, at }) => directorRec(c, r, at));

  // 6. Film history: the best known and biggest films of each year from the chosen studios, crediting the people who are in.
  const inA = new Set(actors.chosen.map((c) => c.id));
  const inD = new Set(directors.chosen.map((c) => c.id));
  const make = filmMaker(ctx, cfg, past, await fetchOpenings(net, START - 1));
  const byYear = new Map<number, SourceFilm[]>();
  for (const f of past) if (byFilm.has(f.id)) { const l = byYear.get(f.year); if (l) l.push(f); else byYear.set(f.year, [f]); }
  const history: Film[] = [];
  const debuts = new Map(actorRecs.map((r) => [r.ext!.source as string, r.debutYear]));
  for (const list of byYear.values()) {
    const worth = (f: SourceFilm) => Math.log1p((f.worldwide ?? f.domestic ?? 0) / 1e6) + Math.log1p(f.links) + 0.6 * f.cast.filter((c, i) => inA.has(c) && billing(f, i) > 0.1).length + (f.directors.some((d) => inD.has(d)) ? 0.6 : 0);
    for (const f of [...list].sort((a, b) => worth(b) - worth(a) || a.id.localeCompare(b.id)).slice(0, FILMS_PER_YEAR)) {
      const voice = (mainShare(f) ?? 0) > 0.4;
      const cast = f.cast.map((id, i) => ({ id, i })).filter((c) => inA.has(c.id) && f.year >= debuts.get(c.id)!).slice(0, 10).map(({ id, i }) => ({ personId: pid('actor', id), role: voice ? 'voice' as const : i < (f.billed ? 1 : 0) ? 'lead' as const : 'supporting' as const }));
      const crew = f.directors.filter((d) => inD.has(d)).map((id) => ({ personId: pid('director', id), role: 'director' as const }));
      history.push(make(f, `${PACK}:film.${f.id.toLowerCase()}`, `${PACK}:studio.${slug(byFilm.get(f.id)!.key)}`, [...cast, ...crew], genreId));
    }
  }
  history.sort((a, b) => a.year - b.year || (a.week ?? 0) - (b.week ?? 0) || a.id.localeCompare(b.id));

  // 6a. Producers, and who runs each studio as the game opens.
  const made = await fetchProducers(net, history.map((f) => f.id.slice(f.id.lastIndexOf('.') + 1).toUpperCase()));
  const ofFilm = new Map(past.map((f) => [f.id, f]));
  const scores = producerScores(cfg, [...made.keys()].map((id) => ofFilm.get(id)!), made, START);
  const found: { studioId: string; article: string; title: string; from?: number; read?: boolean }[] = [];
  for (const p of picks) {
    const studioId = `${PACK}:studio.${slug(p.key)}`;
    if (p.choice.heads) found.push(...p.choice.heads.map((h) => ({ studioId, article: h.person, title: h.title, ...(h.from ? { from: h.from } : {}) })));
    else found.push(...keyPeople(await net.introAsOf(p.choice.name, `${START}-01-15`)).slice(0, 3).map((k) => ({ studioId, ...k, read: true })));
  }
  const exIds = await personIds(net, [...found.map((x) => x.article), ...askedProducers].filter((x) => !/^Q\d+$/.test(x)));
  // Someone named in studios.json whom the source doesn't know is taken at the file's word, under an id made from their name.
  const typedHeads = new Set(found.filter((x) => !x.read).map((x) => x.article));
  const exId = (x: string) => (/^Q\d+$/.test(x) ? x : exIds.get(x) ?? (typedHeads.has(x) ? `name_${slug(x)}` : undefined));
  const bosses = found.flatMap((x) => { const person = exId(x.article); return person && !never.has(person) ? [{ studioId: x.studioId, read: x.read, boss: { person, title: x.title, ...(x.from ? { from: x.from } : {}) } satisfies Boss }] : []; });
  const askedIds = new Set(askedProducers.map(exId).filter((x): x is string => !!x));
  notFound.push(...askedProducers.filter((x) => !exId(x)).map((x) => `${x}, producer`));
  const top = [...scores].filter(([, s]) => s.films.length >= 3).sort((a, b) => b[1].score - a[1].score || a[0].localeCompare(b[0])).slice(0, EXECUTIVES * 3).map(([id]) => id);
  const exPeople = await fetchPeople(net, [...new Set([...top, ...askedIds, ...bosses.map((b) => b.boss.person)])].filter((q) => /^Q\d+$/.test(q)));
  for (const x of typedHeads) { const id = exId(x)!; if (id.startsWith('name_')) exPeople.set(id, { id, name: x, links: 0, countries: [], awards: [], occupations: [] }); }
  const execs = executives({
    startYear: START, count: EXECUTIVES, people: exPeople, scores, always: askedIds,
    // A name read off a page must belong to somebody in business or film, not a namesake.
    bosses: bosses.filter((b) => !b.read || exPeople.get(b.boss.person)?.occupations.some((x) => /produc|business|execut|entrepren|manager|agent|banker|lawyer|director/i.test(x))), genreId, id: (q) => `${PACK}:executive.${q.toLowerCase()}`,
    skip: new Set([...never, ...actors.chosen.map((c) => c.id), ...directors.chosen.map((c) => c.id)]),
  });
  const execIds = new Map(execs.map((x) => [String(x.ext!.source ?? x.id), x]));
  for (const f of history) {
    const l = (made.get(f.id.slice(f.id.lastIndexOf('.') + 1).toUpperCase()) ?? []).flatMap((q) => { const x = execIds.get(q); return x && x.debutYear <= f.year ? [x.id] : []; });
    if (l.length) f.producers = l;
  }
  const unled = studios.filter((s) => !execs.some((x) => x.jobs.some((j) => j.studioId === s.id))).map((s) => s.name);

  // 6b. The studios' own upcoming films.
  const theirs = coming.filter((f) => studioOf(f));
  const castPeople = new Map([...allPeople, ...(await fetchPeople(net, slatePeople(theirs).filter((id) => !allPeople.has(id))))]);
  const everyA = new Set([...inA, ...newActors.map((c) => c.id)]);
  const visitorFame = fameAt(directorCredits, castPeople, START - 1, DIRECTOR_MIX);
  const everyD = new Set([...inD, ...newDirectors.map((c) => c.id)]);
  // Their directors who didn't make the list but have a record: rated on it, against the ones who did, and tied to their own films.
  const visiting: Candidate[] = [...new Set(theirs.flatMap((f) => f.directors.slice(0, 2)))].flatMap((id) => {
    const p = castPeople.get(id);
    const before = directorCredits.get(id)?.some((c) => c.film.year < START);
    return p && before && !everyD.has(id) && !never.has(id) && !barred(p, START) ? [{ id, person: p, fame: visitorFame.get(id)!, later: 0, why: 'known name' as const }] : [];
  });
  xdSum = sumUp(visiting, directorCredits);
  const xdRated = rateDirectors(visiting, new Map([...dSum, ...xdSum]), input, directors.chosen);
  for (const c of visiting) {
    const d = directorRec(c, xdRated.get(c.id)!);
    directorRecs.push({ ...d, attachedTo: theirs.filter((f) => f.directors.slice(0, 2).includes(c.id)).map((f) => `${PACK}:film.${f.id.toLowerCase()}`), ext: { ...d.ext, ...(xdSum.get(c.id)!.credits.length < 2 ? { estimated: [...((d.ext?.estimated as string[]) ?? []), 'stats'] } : {}) } });
    everyD.add(c.id);
    // Their earlier films in the history were made before they were on any list: credit them.
    for (const f of history) if (f.year >= d.debutYear && ofFilm.get(f.id.slice(f.id.lastIndexOf('.') + 1).toUpperCase())?.directors.includes(c.id)) f.credits.push({ personId: d.id, role: 'director' });
  }
  const slateOptions: Parameters<typeof plannedFilms>[1] = {
    studioOf, partnersOf, people: castPeople, genreId, studioId: (k) => `${PACK}:studio.${slug(k)}`, filmId: (f) => `${PACK}:film.${f.id.toLowerCase()}`,
    known: (kind, id) => ((kind === 'actor' ? everyA : everyD).has(id) ? pid(kind, id) : undefined),
  };
  const planned = plannedFilms(theirs, slateOptions);

  // 6c. The biggest and best known films of later years, as ideas: on nobody's calendar until someone makes them.
  const possible = Array.from({ length: Math.max(0, END - START - PLANNED_YEARS + 1) }, (_, i) => START + PLANNED_YEARS + i).flatMap((y) =>
    allFilms.filter((f) => f.year === y && !isNonfiction(f)).map((f) => ({ ...f, distributors: f.distributors.filter((d) => !streaming.has(studioKey(d))) }))
      .filter((f) => studioOf(f)).sort((a, b) => b.links - a.links || a.id.localeCompare(b.id)).slice(0, IDEAS_PER_YEAR));
  for (const [id, p] of await fetchPeople(net, slatePeople(possible).filter((id) => !castPeople.has(id)))) castPeople.set(id, p);
  const ideas = plannedFilms(possible, slateOptions);

  // 6d. Television: the networks, what is on them as the game opens, and what started later.
  const tvFile = join(work, 'networks.json');
  const tvSettings: TvSettings = existsSync(tvFile) ? JSON.parse(readFileSync(tvFile, 'utf8').replace(/^\uFEFF/, '')) as TvSettings : {};
  const tvSource = await fetchShows(net, START, END, 12);
  const schedule = `${START - 1}–${String(START).slice(2)} United States network television schedule`;
  const tvPeople = new Map([...allPeople, ...castPeople]);
  for (const [id, p] of await fetchPeople(net, showPeople(tvSource.shows).filter((id) => !tvPeople.has(id)))) tvPeople.set(id, p);
  const tv = television(tvSource, {
    startYear: START, settings: tvSettings, picks, ratings: seasonRatings((await net.articles([schedule])).get(schedule) ?? ''), homes: keyframes(cfg.tv.homes, START), people: tvPeople, genreId,
    personId: (id) => (everyA.has(id) ? pid('actor', id) : undefined), studioId: (p) => `${PACK}:studio.${slug(p.key)}`, networkId: (id) => `${PACK}:network.${id.toLowerCase()}`, showId: (id) => `${PACK}:show.${id.toLowerCase()}`,
  });

  // 6e. Awards: yours, copied as they are. The importer names none, and no winners are made up for the years before the start.
  const awardsFile = join(work, 'awards.json');
  const awards = existsSync(awardsFile) ? readAwards(readFileSync(awardsFile, 'utf8')) : undefined;
  const winners = awards && await pastWinners(net, readFileSync(awardsFile, 'utf8'), { startYear: START, pack: PACK, history, personId: (q, kind) => ((kind === 'actor' ? everyA : everyD).has(q) ? pid(kind, q) : undefined) });
  if (winners) console.log(`Past awards: ${winners.records.length} nominations, ${winners.records.filter((r) => r.won).length} winners.${winners.missing.length ? ` Not found: ${winners.missing.join('; ')}.` : ''}`);
  console.log(awards ? `Awards: ${awards.map((a) => a.name).join(', ')}.` : `No awards.json in ${work}: this mod will have no awards season.`);

  // 6f. Known characters and franchises: yours to list, with who holds the film rights.
  const nameKey = (s: string) => studioKey(s).toLowerCase();
  const known2 = asked && await franchises(net, asked, {
    startYear: START, pack: PACK, films: allFilms, history, planned, ideas, genreId: (g) => genreId(g as G), toStart: (v, y) => convertMoney(cfg, v, y, START, 'ticketPrice'),
    studioId: (n) => { const p = picks.find((x) => [x.key, x.choice.name, x.choice.shortName, ...(x.choice.aliases ?? [])].some((k) => k && nameKey(k) === nameKey(n))); return p && `${PACK}:studio.${slug(p.key)}`; },
    about: ((by) => (n: string) => by.get(n))(new Map([...castPeople.values()].map((p) => [p.name.replace(/\s*\(.*\)$/, ''), { gender: p.gender, born: p.born ? Number(p.born.slice(0, 4)) : undefined }]))),
    actorId: ((by) => (n: string) => by.get(n))(new Map(actorRecs.map((a) => [`${a.name.first} ${a.name.last}`.trim(), a.id]))),
  });
  console.log(known2 ? `Characters: ${known2.characters.length}, in ${known2.properties.length} franchises.` : `No franchises.json in ${work}: this mod will have no known characters or franchises.`);

  // 7. Write the mod. Only the importer's own files are replaced; edits live in their own mod and load on top.
  mkdirSync(mod, { recursive: true });
  for (const f of ['actors.json', 'directors.json', 'executives.json', 'studios.json', 'networks.json', 'shows.json', 'awards.json', 'past_awards.json', 'rights_holders.json', 'properties.json', 'characters.json', 'rights.json', 'films.json', 'planned_films.json', 'film_ideas.json', 'reality.json', 'titles.json', 'pack.json']) rmSync(join(mod, f), { force: true });
  write(join(mod, 'actors.json'), actorRecs);
  write(join(mod, 'directors.json'), directorRecs);
  write(join(mod, 'executives.json'), execs);
  write(join(mod, 'studios.json'), studios);
  write(join(mod, 'networks.json'), tv.networks);
  write(join(mod, 'shows.json'), tv.shows);
  if (awards) write(join(mod, 'awards.json'), awards);
  if (winners) write(join(mod, 'past_awards.json'), winners.records);
  if (known2) {
    write(join(mod, 'rights_holders.json'), known2.holders);
    write(join(mod, 'properties.json'), known2.properties);
    write(join(mod, 'characters.json'), known2.characters);
    write(join(mod, 'rights.json'), known2.rights);
    write(join(work, 'franchises-report.txt'), [`${known2.characters.length} characters in ${known2.properties.length} franchises.`, '', 'NOT CERTAIN', ...known2.notes, ''].join('\n'));
  }
  write(join(mod, 'films.json'), history);
  write(join(mod, 'planned_films.json'), planned);
  write(join(mod, 'film_ideas.json'), ideas);
  // How they really did, as published and never estimated. Only the timeline screen reads this file; the simulation can't.
  const laterOpenings = await fetchOpenings(net, END);
  write(join(mod, 'reality.json'), Object.fromEntries([...theirs, ...possible].flatMap((f) => {
    const [opening, gross] = [laterOpenings.known(f), f.worldwide];
    return opening || gross ? [[`${PACK}:film.${f.id.toLowerCase()}`, { ...(opening ? { opening: Math.round(opening) } : {}), ...(gross ? { gross: Math.round(gross) } : {}) }]] : [];
  })));
  write(join(mod, 'titles.json'), { taken: [...new Set(allFilms.map((f) => f.title.replace(/^(The|A|An) /, '')))].sort() });
  write(join(mod, 'SOURCES.txt'), 'Facts from Wikidata (public domain, CC0) and English Wikipedia (CC BY-SA 4.0, https://en.wikipedia.org).\nRatings, fees and studio numbers are worked out by formula and are not anyone\'s opinion of a real person. Hidden traits are random in every save.\nFor private use: do not publish this folder.\n');
  write(join(mod, 'pack.json'), {
    id: PACK, name: `Real world, ${START}`, version: '1.0.0', formatVersion: 1, author: 'importer', description: `Real studios, people and films up to the end of ${START - 1}. Private.`,
    dependencies: ['base'], loadAfter: [], currencyYear: START, historyThroughYear: START - 1, universe,
  });

  // 8. Check it the way the game will.
  const { combinePackSources } = await import('../../engine');
  const check = await loadPacks(combinePackSources(fsPackSource(fileURLToPath(new URL('../../packs', import.meta.url))), fsPackSource(join(root, 'Mods'))), { universe: PACK, enabled: ['base', PACK] });
  const bad = check.issues.filter((i) => i.severity !== 'info');

  const report = { START, newActors, newDirectors, naRated, ndRated, actors, directors, aRated, dRated, picks, left, notFound, history, genres: GENRES };
  write(join(work, 'who-made-the-cut.txt'), cutReport(report));
  write(join(work, 'ratings.txt'), ratingsReport(report));
  if (!existsSync(studioFile)) write(join(work, 'studios-suggested.json'), { _readme: 'Rename to studios.json to choose studios yourself: list them, merge labels with "aliases", set "tier" (major, mini_major, indie).', studios: picks.map((p) => ({ name: p.choice.name, tier: p.tier, aliases: [] })) });

  console.log(`\n${actors.chosen.length} actors and ${directors.chosen.length} directors at the start, ${newActors.length} actors and ${newDirectors.length} directors arriving by ${END}, ${visiting.length} more directors with their own upcoming films, ${studios.length} studios, ${history.length} past films, ${planned.length} planned for ${START} to ${START + PLANNED_YEARS - 1}, ${ideas.length} later films as ideas (${net.downloads} downloads, ${net.cached} from the cache).`);
  console.log(`${execs.length} producers and studio bosses.${unled.length ? ` No boss found for: ${unled.join(', ')}. Name one with "heads" in studios.json (docs/importer.md).` : ''}`);
  console.log(`${tv.networks.length} television networks, ${tv.shows.filter((s) => s.year < START).length} shows on the air at the start and ${tv.shows.filter((s) => s.year >= START).length} that start later. ${tv.shows.filter((s) => !s.studioId).length} come from companies outside your studios list; the commonest are in ${join(work, 'television.txt')}.`);
  write(join(work, 'television.txt'), `Networks\n${tv.networks.map((n) => `  ${n.name} (${n.kind}), reach ${n.reach}`).join('\n')}\n\nCompanies that make shows here but belong to no studio in studios.json. Give them one under "makers" in networks.json.\n${[...tv.unplaced].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([c, n]) => `  ${c}: ${n}`).join('\n')}\n`);
  if (notFound.length) console.log(`Not found on the always-include list: ${notFound.join(', ')}`);
  const arriving = new Map([...newActors, ...newDirectors].map((c) => [c.person.name, c.arrives]));
  const chosen = new Set([...actors.chosen, ...directors.chosen].map((c) => c.person.name));
  for (const r of [...actors.refused, ...directors.refused].filter((x) => !chosen.has(x.name))) console.log(arriving.has(r.name) ? `${r.name} arrives in ${arriving.get(r.name)}: ${r.why}` : `Can't include ${r.name}: ${r.why}`);
  console.log(bad.length ? `The pack checker found ${bad.length} problems:\n${bad.slice(0, 10).map((i) => `  ${i.path ?? i.file}: ${i.message}`).join('\n')}` : 'The pack checker found no problems.');
  console.log(`\nThe mod:   ${mod}\nReports:   ${join(work, 'who-made-the-cut.txt')} and ratings.txt\nAdd names: ${alwaysFile}`);
  const unused = settings.filter((s) => !s.skip && !picks.some((p) => p.choice === s)).map((s) => s.name);
  if (unused.length) warnings.push(`These studios in studios.json matched no films, so they are not in the mod: ${unused.join(', ')}. Check their names and aliases.`);
  if (warnings.length) console.log(warningBox(warnings));
  if (bad.some((i) => i.severity === 'error')) process.exitCode = 1;
}

const mean = (l: (number | undefined)[]) => { const v = l.filter((x): x is number => x !== undefined); return v.reduce((a, b) => a + b, 0) / Math.max(1, v.length); };
const mainShare = (f: SourceFilm) => (f.genres.some((g) => /animat/i.test(g)) ? 1 : 0);

async function foundedYears(net: Net, names: string[]): Promise<Map<string, number>> {
  const rows = await net.sparql(`SELECT ?n ?y ?links WHERE { VALUES ?n { ${names.map((n) => `${JSON.stringify(n)}@en`).join(' ')} } ?s rdfs:label|skos:altLabel ?n; wdt:P571 ?d; wikibase:sitelinks ?links. BIND(YEAR(?d) AS ?y) } ORDER BY DESC(?links)`);
  const out = new Map<string, number>();
  for (const r of rows) if (!out.has(r.n!)) out.set(r.n!, Number(r.y));
  return out;
}

interface Report { START: number; newActors: Arrival[]; newDirectors: Arrival[]; naRated: Map<string, Rated>; ndRated: Map<string, Rated>; actors: Selection; directors: Selection; aRated: Map<string, Rated>; dRated: Map<string, Rated>; picks: ReturnType<typeof pickStudios>['picks']; left: ReturnType<typeof pickStudios>['left']; notFound: string[]; genres: readonly G[] }

function cutReport(r: Report): string {
  const line = (c: Candidate, i: number) => `${String(i + 1).padStart(4)}  ${c.person.name.padEnd(30)} fame ${(100 * c.fame.score).toFixed(0).padStart(3)}  age ${r.START - Number(c.person.born!.slice(0, 4))}  ${c.why}${c.person.died?.startsWith(String(r.START)) ? `  (died during ${r.START}: put a minus in front of the name in always-include.txt to leave them out)` : ''}`;
  const part = (title: string, s: Selection) => [`${title}: ${s.chosen.length} IN`, ...s.chosen.map(line), '', `${title}: JUST MISSED (most famous first)`, ...s.missed.map(line), ''];
  const later = (title: string, l: Arrival[], rated: Map<string, Rated>, stat: string) => [`${title}: ${l.length}`, ...l.map((c) => `  ${c.arrives}  ${c.person.name.padEnd(30)} age ${c.arrives - Number(c.person.born!.slice(0, 4))}  promise ${String(rated.get(c.id)!.stats[stat]).padStart(2)}${c.why === 'always include' ? '  (you asked)' : ''}`), ''];
  return [...part('ACTORS', r.actors), ...part('DIRECTORS', r.directors), ...later('ACTORS ARRIVING LATER', r.newActors, r.naRated, 'draw'), ...later('DIRECTORS ARRIVING LATER', r.newDirectors, r.ndRated, 'commercial'), 'STUDIOS IN', ...r.picks.map((p) => `  ${p.choice.name.padEnd(34)} ${p.tier.padEnd(11)} ${(100 * p.share).toFixed(1)}% of takings, ${p.films.length} films`), '', 'DISTRIBUTORS LEFT OUT', ...r.left.map((l) => `  ${l.name.padEnd(34)} ${(100 * l.share).toFixed(1)}%, ${l.films} films in 5 years`), '', ...(r.notFound.length ? ['NOT FOUND', ...r.notFound] : [])].join('\n');
}

function ratingsReport(r: Report): string {
  const table = (s: Selection, rated: Map<string, Rated>) => {
    const rows = s.chosen.map((c) => ({ c, r: rated.get(c.id)! })).sort((a, b) => b.c.fame.score - a.c.fame.score);
    const keys = Object.keys(rows[0]!.r.now);
    return [['name'.padEnd(28), 'age', ...keys.map((k) => k.slice(0, 6).padStart(6)), 'fee $M', ...r.genres.map((g) => g.slice(0, 5).padStart(5)), 'curve/peak', 'tags'].join(' '),
      ...rows.map(({ c, r: x }) => [c.person.name.slice(0, 28).padEnd(28), String(r.START - Number(c.person.born!.slice(0, 4))).padStart(3), ...keys.map((k) => String(Math.round(x.now[k]!)).padStart(6)), (x.fee / 1e6).toFixed(1).padStart(6), ...r.genres.map((g) => String(x.genres[g]).padStart(5)), `${x.career.curve.slice(0, 5)}/${x.career.peakAge ?? '-'}`, x.tags.join(',')].join(' '))];
  };
  return ['Numbers as of the start of the game. Genre columns are fit: above 0 is a strength.', '', 'ACTORS', ...table(r.actors, r.aRated), '', 'DIRECTORS', ...table(r.directors, r.dRated), ''].join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(`\n${e instanceof Error ? e.message : e}`); process.exit(1); });
}
