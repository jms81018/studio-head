/**
 * One-time bootstrap: grows the base pack from the step 2 sample (20 actors, 3 directors,
 * 3 studios, 11 films) to version one size, and adds the source-material groundwork.
 *
 *   npx tsx tools/data/build-base.ts
 *
 * - 280 new actors and 27 new directors, drawn from the same talent generator the economy was
 *   tuned on (so the star share matches the balance report), with original names and bios.
 * - 9 new studios, rights holders, properties, arcs, universes and characters (tools/data/base-world.ts).
 * - Film history 1970–1984: every year's releases, cast from the pack's own people by draw and
 *   genre, with box office from the game's own box office model. Franchise films record who
 *   played which character, plus setups, payoffs and facts.
 *
 * It refuses to run twice: after the first run, the JSON in packs/base is the source of truth.
 * Since then people were curated by hand (names, profiles, director specialties) and the background
 * history is regenerated with tools/data/rebuild-history.ts.
 * The output is deterministic (fixed seed).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ageAt, budgetNeeded, computeBoxOffice, defaultBalance, generateActor, generateDirector, generateTitle, list, loadPacks,
  normalCrowding, personName, personStatsAt, Rng, seasonFactor, typicalMarketing,
  type Actor, type Director, type Genre, type SimContext,
} from '../../engine';
import { fsPackSource } from '../../platform/node/fsPackSource';
import {
  ARCS, DIRECTOR_BIOS, EXISTING_FILM_PATCH, FRANCHISE_FILMS, IRONCLAD_CHARACTER_PATCH, KNOWN_FOR, NEW_CHARACTERS, NEW_FRANCHISES,
  NEW_STUDIOS, ORIGINS, PROPERTIES, RIGHTS_HOLDERS, UNIVERSES,
} from './base-world';

const DIR = join(process.cwd(), 'packs', 'base');
const read = <T>(f: string): T => JSON.parse(readFileSync(join(DIR, f), 'utf8')) as T;
const write = (f: string, data: unknown) => writeFileSync(join(DIR, f), JSON.stringify(data, null, 2) + '\n');

type Json = Record<string, any>;
const actorsIn = read<Json[]>('actors.json');
if (actorsIn.length > 20) {
  console.error('packs/base already has more than the 20 sample actors: this bootstrap has already run. Edit the JSON directly.');
  process.exit(1);
}

const res = await loadPacks(fsPackSource(join(process.cwd(), 'packs')));
const ctx: SimContext = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears };
const rng = new Rng('build-base-1985');
const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const round = (n: number, to: number) => Math.round(n / to) * to;

// ─── People ─────────────────────────────────────────────────────────────────

const usedNames = new Set<string>([...actorsIn, ...read<Json[]>('directors.json')].map((p) => `${p.name.first} ${p.name.last}`));
const uniqueName = (gender: 'male' | 'female', n: number) => {
  for (;;) {
    const name = personName(ctx, rng, gender, n);
    const full = `${name.first} ${name.last}`;
    if (!usedNames.has(full)) {
      usedNames.add(full);
      return name;
    }
  }
};

const NATIONS = [['US', 0.86], ['GB', 0.05], ['CA', 0.03], ['AU', 0.02], ['IE', 0.01], ['FR', 0.01], ['IT', 0.01], ['MX', 0.01]] as const;
const nationality = () => rng.weighted([...NATIONS], (n) => n[1])[0];
const PERSONA: Record<string, string[]> = {
  action: ['action_hero', 'tough', 'everyman', 'edgy'],
  comedy: ['everyman', 'wholesome', 'clown', 'tabloid'],
  drama: ['serious', 'glamour', 'edgy', 'everyman'],
  allround: ['everyman', 'glamour', 'wholesome', 'serious'],
};
const tier = (draw: number, age: number) => (age < 24 ? 'newcomer' : draw >= 70 ? 'star' : draw >= 52 ? 'name' : 'working');

/** Ages in 1985: a few veterans, a solid middle, many young; plus people who debut after 1985. */
function ageBucket(): { min: number; max: number; future?: boolean } {
  return rng.weighted([
    { min: 18, max: 29, w: 0.3 }, { min: 30, max: 44, w: 0.33 }, { min: 45, max: 59, w: 0.2 }, { min: 60, max: 76, w: 0.07 },
    { min: 13, max: 17, w: 0.1, future: true },
  ], (b) => b.w);
}

const newActors: Actor[] = [];
for (let n = 0; newActors.length < 280; n++) {
  const b = ageBucket();
  const a = generateActor(ctx, rng, { year: 1985, minAge: b.min, maxAge: b.max, batch: 'base' }, n);
  const archetype = a.tags.find((t) => t !== 'generated') ?? 'allround';
  const name = uniqueName(a.gender as 'male' | 'female', n);
  const age = 1985 - a.birthYear;
  if (b.future) a.debutYear = Math.max(1986, a.birthYear + rng.int(18, 23));
  const persona = rng.pick(PERSONA[archetype]!);
  const t = tier(a.stats.draw, age);
  const bio = `${rng.pick(ORIGINS)}. ${rng.pick(KNOWN_FOR[archetype]![b.future ? 'newcomer' : t])}.`;
  newActors.push({
    ...a,
    id: `base:actor.${slug(`${name.first} ${name.last}`)}`,
    name,
    nationality: nationality(),
    bio,
    tags: [archetype, persona],
  });
}

const directorsIn = read<Json[]>('directors.json');
const newDirectors: Director[] = [];
for (let n = 0; newDirectors.length < 27; n++) {
  const future = newDirectors.length >= 25;
  const d = generateDirector(ctx, rng, { year: 1985, minAge: future ? 22 : 30, maxAge: future ? 26 : 72, batch: 'base' }, n);
  const archetype = d.tags.find((t) => t !== 'generated') ?? 'craftsman';
  const name = uniqueName(d.gender as 'male' | 'female', n + 1000);
  if (future) d.debutYear = 1986 + n % 4;
  newDirectors.push({
    ...d,
    id: `base:director.${slug(`${name.first} ${name.last}`)}`,
    name,
    nationality: nationality(),
    bio: `${rng.pick(DIRECTOR_BIOS[archetype]!)}.`,
    tags: [archetype],
  });
}

const allActors: Actor[] = [...(actorsIn as Actor[]), ...newActors];
const allDirectors: Director[] = [...(directorsIn as Director[]), ...newDirectors];

// ─── History 1970–1984 ──────────────────────────────────────────────────────

const studios = [...read<Json[]>('studios.json'), ...NEW_STUDIOS] as Json[];
const genres = Object.values(ctx.db.genres) as Genre[];
const genreById = (id: string) => ctx.db.genres[id]!;
const filmsIn = read<Json[]>('films.json');
const usedTitles = new Set(filmsIn.map((f) => f.title.toLowerCase()));
const usedFilmIds = new Set(filmsIn.map((f) => f.id));
const ARCHETYPE_GENRE: Record<string, string[]> = {
  action: ['action', 'scifi', 'fantasy', 'thriller'], comedy: ['comedy', 'romance', 'animation'],
  drama: ['drama', 'thriller', 'romance', 'horror'], allround: [],
};
const archetypeOf = (a: Actor) => a.tags.find((t) => t in ARCHETYPE_GENRE) ?? 'allround';
const RATINGS: Record<string, [string, number][]> = {
  action: [['PG', 0.45], ['R', 0.45], ['PG-13', 0.1]], comedy: [['PG', 0.55], ['R', 0.35], ['PG-13', 0.1]], drama: [['PG', 0.5], ['R', 0.4], ['PG-13', 0.1]],
  horror: [['R', 0.85], ['PG', 0.15]], scifi: [['PG', 0.65], ['R', 0.3], ['PG-13', 0.05]], fantasy: [['PG', 0.75], ['G', 0.1], ['R', 0.15]],
  thriller: [['R', 0.65], ['PG', 0.35]], romance: [['PG', 0.6], ['R', 0.3], ['PG-13', 0.1]], animation: [['G', 0.7], ['PG', 0.3]],
};
const genreSlug = (g: string) => g.slice(g.indexOf('.') + 1);
function rating(genre: string, year: number) {
  const opts = RATINGS[genreSlug(genre)]!.filter(([r]) => r !== 'PG-13' || year >= 1984);
  return rng.weighted(opts, (o) => o[1])[0];
}
const poisson = (lambda: number) => {
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do { k++; p *= rng.next(); } while (p > L && k < 50);
  return k - 1;
};
const drawAt = (p: Actor, year: number) => personStatsAt(ctx.cfg, p, { year, week: 26 }).stats.draw ?? 40;
const skillAt = (d: Director, year: number) => {
  const s = personStatsAt(ctx.cfg, d, { year, week: 26 }).stats;
  return ((s.vision ?? 50) + (s.craft ?? 50)) / 2;
};

type Credit = { personId: string; role: string; characterId?: string };
const films: Json[] = [];
const filmsByPerson = new Map<string, number>();
const yearlyLoad = new Map<string, number>();
const load = (id: string, year: number) => yearlyLoad.get(`${id}@${year}`) ?? 0;
const book = (id: string, year: number) => {
  yearlyLoad.set(`${id}@${year}`, load(id, year) + 1);
  filmsByPerson.set(id, (filmsByPerson.get(id) ?? 0) + 1);
};

function pickActor(year: number, genre: string, target: number, opts: { exclude?: Set<string>; ageMin?: number; ageMax?: number; gender?: string } = {}) {
  const pool = allActors.filter((a) => {
    const age = ageAt(a, year);
    return a.debutYear <= year && age >= (opts.ageMin ?? 16) && age <= (opts.ageMax ?? 78) && load(a.id, year) < 3
      && !opts.exclude?.has(a.id) && (!opts.gender || a.gender === opts.gender);
  });
  if (!pool.length) return undefined;
  const g = genreSlug(genre);
  return rng.weighted(pool, (a) => {
    const d = drawAt(a, year);
    const fit = ARCHETYPE_GENRE[archetypeOf(a)]!.includes(g) ? 1.6 : archetypeOf(a) === 'allround' ? 1.2 : 0.6;
    return Math.exp(-(((d - target) / 14) ** 2)) * fit * Math.max(0.3, 1 + (a.genres[genre] ?? 0) / 30) / (1 + load(a.id, year)) + 1e-6;
  });
}
function pickDirector(year: number, genre: string, exclude?: string) {
  const pool = allDirectors.filter((d) => d.debutYear <= year && ageAt(d, year) <= 80 && load(d.id, year) < 2 && d.id !== exclude);
  if (!pool.length) return undefined;
  return rng.weighted(pool, (d) => (0.4 + skillAt(d, year) / 100) * Math.max(0.3, 1 + (d.genres[genre] ?? 0) / 25) / (1 + load(d.id, year)));
}

function makeFilm(spec: {
  year: number; week: number; studio: Json; genre: Genre; scope: number; credits: Credit[]; quality?: number; franchiseFanbase?: number;
  title?: string; id?: string; ratingOverride?: string;
}) {
  const { year, week, studio, genre, scope } = spec;
  const budgetRatio = Math.exp(rng.normal(0, 0.22));
  const budget = round(budgetNeeded(ctx, genre, scope, year) * budgetRatio, 50000);
  const lead = spec.credits.find((c) => c.role === 'lead' || c.role === 'voice');
  const leadActor = lead ? allActors.find((a) => a.id === lead.personId) : undefined;
  const dir = allDirectors.find((d) => d.id === spec.credits.find((c) => c.role === 'director')?.personId);
  const range = leadActor ? personStatsAt(ctx.cfg, leadActor, { year, week }).stats.range ?? 50 : 50;
  const q = spec.quality !== undefined
    ? spec.quality + rng.normal(0, 4)
    : rng.normal(ctx.cfg.boxOffice.backgroundQualityMean, ctx.cfg.boxOffice.backgroundQualitySd) + 0.25 * ((dir ? skillAt(dir, year) : 55) - 60) + 0.12 * (range - 55);
  const quality = Math.max(5, Math.min(98, q));
  const criticScore = Math.round(Math.max(1, Math.min(100, quality + genre.criticBias + rng.normal(0, 7))));
  const a = ctx.cfg.audience;
  const audienceScore = Math.round(Math.max(1, Math.min(100, a.base + a.qualityWeight * quality + a.entertainmentWeight * rng.normal(60, 10) + rng.normal(0, a.noiseSd))));
  const season = seasonFactor(ctx, week);
  const bo = computeBoxOffice(ctx, {
    year, week, genre, criticScore, audienceScore,
    leadDraw: leadActor ? drawAt(leadActor, year) : 40,
    franchiseFanbase: spec.franchiseFanbase ?? 0, fanReactionPct: 0, hypePct: 0, inspired: false,
    marketingSpend: typicalMarketing(ctx, genre, year) * scope * Math.exp(rng.normal(0, 0.35)),
    budgetRatio, distribution: studio.distribution, crowdingBefore: normalCrowding(ctx, season), crowdingAfter: normalCrowding(ctx, season),
  }, rng);
  let title = spec.title;
  const usedWords = new Set<string>();
  for (let i = 0; !title || (usedTitles.has(title.toLowerCase()) && !spec.title); i++) title = generateTitle(ctx, rng, genre, usedWords);
  usedTitles.add(title.toLowerCase());
  let id = spec.id ?? `base:film.${slug(title)}`;
  if (usedFilmIds.has(id)) id = `${id}_${year}`;
  usedFilmIds.add(id);
  for (const c of spec.credits) book(c.personId, year);
  return {
    id, title, year, week, studioId: studio.id, genre: genre.id, rating: spec.ratingOverride ?? rating(genre.id, year),
    budget, opening: round(bo.openingWeekend, 1000),
    gross: { domestic: round(bo.domestic, 1000), international: round(bo.international, 1000) },
    criticScore, audienceScore, credits: spec.credits,
  } as Json;
}

// Franchise films first, so their casts are booked before the yearly fill.
const castByCharacter = new Map<string, string>();
const franchiseFilms: Json[] = [];
for (const f of FRANCHISE_FILMS) {
  const studio = studios.find((s) => s.id === f.studioId)!;
  const genre = genreById(f.genre);
  const credits: Credit[] = [];
  const taken = new Set<string>();
  const target = Math.min(85, 45 + 25 * Math.log2(f.scope));
  for (const c of f.cast) {
    let personId: string | undefined;
    if (c.actor === 'same' && c.characterId) personId = castByCharacter.get(c.characterId);
    else if (c.actor && c.actor !== 'recast') personId = c.actor;
    if (!personId) {
      const exclude = new Set(taken);
      if (c.actor === 'recast' && c.characterId && castByCharacter.has(c.characterId)) exclude.add(castByCharacter.get(c.characterId)!);
      personId = pickActor(f.year, f.genre, c.role === 'lead' ? target : target - 12, { exclude, ageMin: c.ageMin, ageMax: c.ageMax, gender: c.gender })?.id;
    }
    if (!personId) throw new Error(`no actor for ${f.title} ${c.characterId ?? c.role}`);
    taken.add(personId);
    if (c.characterId) castByCharacter.set(c.characterId, personId);
    credits.push({ personId, role: c.role, ...(c.characterId ? { characterId: c.characterId } : {}) });
  }
  const director = pickDirector(f.year, f.genre)!;
  credits.push({ personId: director.id, role: 'director' });
  const isSequel = !!f.links?.some((l) => l.kind === 'sequel_of');
  const film = makeFilm({
    year: f.year, week: f.week, studio, genre, scope: f.scope, credits, quality: f.quality, title: f.title, id: f.id, ratingOverride: f.rating,
    franchiseFanbase: isSequel ? NEW_FRANCHISES.find((x) => x.id === f.franchiseId)?.fanbase ?? 0 : 0,
  });
  franchiseFilms.push({
    ...film,
    ...(f.franchiseId ? { franchiseId: f.franchiseId } : {}),
    propertyId: f.propertyId,
    ...(f.universeId ? { universeId: f.universeId } : {}),
    ...(f.continuity ? { continuity: f.continuity } : {}),
    ...(f.timeline !== undefined ? { timeline: f.timeline } : {}),
    ...(f.arcIds ? { arcIds: f.arcIds } : {}),
    ...(f.links ? { links: f.links } : {}),
    ...(f.setups ? { setups: f.setups } : {}),
    ...(f.paysOff ? { paysOff: f.paysOff } : {}),
    ...(f.facts ? { facts: f.facts } : {}),
    ...(f.tagline ? { tagline: f.tagline } : {}),
  });
}
// The hand-made films' casts count toward their years too.
for (const f of filmsIn) for (const c of f.credits) book(c.personId, f.year);

const TIER_WEIGHT: Record<string, number> = { major: 3, mini_major: 2, indie: 1.2 };
for (let year = 1970; year <= 1984; year++) {
  const active = studios.filter((s) => s.founded <= year);
  for (let week = 1; week <= 52; week++) {
    const n = poisson(ctx.cfg.boxOffice.releasesPerWeek * seasonFactor(ctx, week));
    for (let i = 0; i < n; i++) {
      const studio = rng.weighted(active, (s) => TIER_WEIGHT[s.tier] ?? 1);
      const genre = rng.weighted(genres, (g) => g.audienceSize * (1 + (studio.genreSpecialties[g.id] ?? 0) / 15));
      const scope = Math.max(0.35, Math.min(2.5, Math.exp(rng.normal(studio.tier === 'major' ? 0.12 : studio.tier === 'indie' ? -0.35 : 0, 0.35))));
      const target = Math.max(20, Math.min(88, 46 + 22 * Math.log2(scope)));
      const lead = pickActor(year, genre.id, target);
      // A film without a free pack director is directed by someone outside the database (uncredited here),
      // as rival films are during play: 30 directors can't make a whole industry's output.
      const director = pickDirector(year, genre.id);
      if (!lead) continue;
      const credits: Credit[] = [{ personId: lead.id, role: genreSlug(genre.id) === 'animation' ? 'voice' : 'lead' }];
      if (rng.chance(0.7)) {
        const sup = pickActor(year, genre.id, target - 12, { exclude: new Set([lead.id]) });
        if (sup) credits.push({ personId: sup.id, role: genreSlug(genre.id) === 'animation' ? 'voice' : 'supporting' });
      }
      if (director) credits.push({ personId: director.id, role: 'director' });
      films.push(makeFilm({ year, week, studio, genre, scope, credits }));
    }
  }
}

// ─── Write ──────────────────────────────────────────────────────────────────

const patchedFilmsIn = filmsIn.map((f) => ({ ...f, ...(EXISTING_FILM_PATCH[f.id] ?? {}) }));
const allFilms = [...patchedFilmsIn, ...franchiseFilms, ...films].sort((a, b) => a.year - b.year || (a.week ?? 0) - (b.week ?? 0) || a.id.localeCompare(b.id));

const charactersIn = read<Json[]>('characters.json').map((c) => ({ ...c, ...(IRONCLAD_CHARACTER_PATCH[c.id] ?? {}) }));
const franchisesIn = read<Json[]>('franchises.json').map((f) =>
  f.id === 'base:franchise.ironclad' ? { ...f, propertyId: 'base:property.ironclad', universeId: 'base:universe.ironclad' } : f);

write('actors.json', allActors);
write('directors.json', allDirectors);
write('studios.json', studios);
write('films.json', allFilms);
write('characters.json', [...charactersIn, ...NEW_CHARACTERS]);
write('franchises.json', [...franchisesIn, ...NEW_FRANCHISES]);
write('rights_holders.json', RIGHTS_HOLDERS);
write('properties.json', PROPERTIES);
write('arcs.json', ARCS);
write('universes.json', UNIVERSES);

const pack = read<Json>('pack.json');
pack.version = '0.2.0';
pack.description = 'The fictional base universe: 300 actors, 30 directors, 12 studios, film history from 1970, and Lodestar Comics.';
write('pack.json', pack);

// ─── Report ─────────────────────────────────────────────────────────────────
const draw1985 = allActors.filter((a) => a.debutYear <= 1985).map((a) => drawAt(a, 1985));
const share = (lo: number, hi = 101) => `${Math.round((100 * draw1985.filter((d) => d >= lo && d < hi).length) / draw1985.length)}%`;
console.log(`actors ${allActors.length} (active in 1985: ${draw1985.length}), directors ${allDirectors.length}, studios ${studios.length}`);
console.log(`1985 draw: stars 70+ ${share(70)}, names 52–69 ${share(52, 70)}, others ${share(0, 52)}`);
console.log(`films ${allFilms.length} (${films.length} generated, ${franchiseFilms.length} franchise, ${filmsIn.length} hand-made)`);
const idle = allActors.filter((a) => a.debutYear <= 1984 && !filmsByPerson.get(a.id)).length;
console.log(`actors with no pre-1985 credits (excluding post-1985 debuts): ${idle}`);
for (const f of franchiseFilms) {
  const who = f.credits.filter((c: Credit) => c.characterId).map((c: Credit) => {
    const a = allActors.find((x) => x.id === c.personId)!;
    return `${NEW_CHARACTERS.find((x) => x.id === c.characterId)?.name ?? c.characterId}: ${a.name.first} ${a.name.last}`;
  });
  console.log(`  ${f.year} ${f.title}: $${(f.gross.domestic / 1e6).toFixed(1)}M dom, critics ${f.criticScore} · ${who.join('; ')}`);
}
void list;
