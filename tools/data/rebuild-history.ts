/**
 * Regenerates the base pack's background film history (1970–1984) from the people already in the
 * pack, keeping every hand-made and franchise film exactly as it is.
 *
 *   npx tsx tools/data/rebuild-history.ts
 *
 * Run it after changing who is in the pack (renames, new people, curated directors). Since step 7b the
 * JSON in packs/base is the source of truth; build-base.ts was the one-time bootstrap.
 *
 * Casting is ranked: each year's films are ordered by size, and the biggest pictures go to the biggest
 * names of that year (with some noise), so stars have real filmographies. People work on at most three
 * films a year (directors two). Box office comes from the game's own box office model. Deterministic.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ageAt, budgetNeeded, computeBoxOffice, defaultBalance, generateTitle, loadPacks, normalCrowding, personStatsAt, Rng,
  seasonFactor, typicalMarketing, type Actor, type Director, type Genre, type SimContext,
} from '../../engine';
import { fsPackSource } from '../../platform/node/fsPackSource';

type Json = Record<string, any>;
const DIR = join(process.cwd(), 'packs', 'base');
const read = <T>(f: string): T => JSON.parse(readFileSync(join(DIR, f), 'utf8')) as T;

const res = await loadPacks(fsPackSource(join(process.cwd(), 'packs')));
const ctx: SimContext = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears };
const rng = new Rng('history-1970-1984');
const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const round = (n: number, to: number) => Math.round(n / to) * to;

const actors = read<Actor[]>('actors.json');
const directors = read<Director[]>('directors.json');
const studios = read<Json[]>('studios.json');
const genres = Object.values(ctx.db.genres) as Genre[];
const filmsIn = read<Json[]>('films.json');

// Hand-made films have no opening figure; franchise and source-material films carry universe fields.
const GENERATED_KEYS = new Set(['id', 'title', 'year', 'week', 'studioId', 'genre', 'rating', 'budget', 'opening', 'gross', 'criticScore', 'audienceScore', 'credits']);
const isGenerated = (f: Json) => f.opening !== undefined && Object.keys(f).every((k) => GENERATED_KEYS.has(k));
const kept = filmsIn.filter((f) => !isGenerated(f));

const usedTitles = new Set(kept.map((f) => String(f.title).toLowerCase()));
const usedFilmIds = new Set(kept.map((f) => f.id));
const yearlyLoad = new Map<string, number>();
const load = (id: string, year: number) => yearlyLoad.get(`${id}@${year}`) ?? 0;
const book = (id: string, year: number) => yearlyLoad.set(`${id}@${year}`, load(id, year) + 1);
for (const f of kept) for (const c of f.credits) book(c.personId, f.year);

const genreSlug = (g: string) => g.slice(g.indexOf('.') + 1);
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
const rating = (genre: string, year: number) => rng.weighted(RATINGS[genreSlug(genre)]!.filter(([r]) => r !== 'PG-13' || year >= 1984), (o) => o[1])[0];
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

function pickActor(year: number, genre: string, target: number, exclude: Set<string>) {
  const pool = actors.filter((a) => {
    const age = ageAt(a, year);
    return a.debutYear <= year && age >= 16 && age <= 78 && load(a.id, year) < 3 && !exclude.has(a.id);
  });
  if (!pool.length) return undefined;
  const g = genreSlug(genre);
  return rng.weighted(pool, (a) => {
    const d = drawAt(a, year);
    const fit = ARCHETYPE_GENRE[archetypeOf(a)]!.includes(g) ? 1.6 : archetypeOf(a) === 'allround' ? 1.2 : 0.6;
    return Math.exp(-(((d - target) / 7) ** 2)) * fit * Math.max(0.3, 1 + (a.genres[genre] ?? 0) / 30) / (1 + load(a.id, year)) + 1e-6;
  });
}
function pickDirector(year: number, genre: string, size: number) {
  const pool = directors.filter((d) => d.debutYear <= year && ageAt(d, year) <= 80 && load(d.id, year) < 2);
  if (!pool.length) return undefined;
  // Bigger pictures lean to the more skilled directors; genre fit matters a lot.
  return rng.weighted(pool, (d) => (0.4 + skillAt(d, year) / 100) ** (1 + 2 * size) * Math.max(0.15, 1 + (d.genres[genre] ?? 0) / 12) / (1 + load(d.id, year)));
}

function makeFilm(year: number, week: number, studio: Json, genre: Genre, scope: number, credits: Json[]) {
  const budgetRatio = Math.exp(rng.normal(0, 0.22));
  const budget = round(budgetNeeded(ctx, genre, scope, year) * budgetRatio, 50000);
  const leadId = credits.find((c) => c.role === 'lead' || c.role === 'voice')?.personId;
  const leadActor = actors.find((a) => a.id === leadId);
  const dir = directors.find((d) => d.id === credits.find((c) => c.role === 'director')?.personId);
  const range = leadActor ? personStatsAt(ctx.cfg, leadActor, { year, week }).stats.range ?? 50 : 50;
  const q = rng.normal(ctx.cfg.boxOffice.backgroundQualityMean, ctx.cfg.boxOffice.backgroundQualitySd) + 0.25 * ((dir ? skillAt(dir, year) : 55) - 60) + 0.12 * (range - 55);
  const quality = Math.max(5, Math.min(98, q));
  const criticScore = Math.round(Math.max(1, Math.min(100, quality + genre.criticBias + rng.normal(0, 7))));
  const a = ctx.cfg.audience;
  const audienceScore = Math.round(Math.max(1, Math.min(100, a.base + a.qualityWeight * quality + a.entertainmentWeight * rng.normal(60, 10) + rng.normal(0, a.noiseSd))));
  const season = seasonFactor(ctx, week);
  const bo = computeBoxOffice(ctx, {
    year, week, genre, criticScore, audienceScore,
    leadDraw: leadActor ? drawAt(leadActor, year) : 40,
    franchiseFanbase: 0, fanReactionPct: 0, hypePct: 0, inspired: false,
    marketingSpend: typicalMarketing(ctx, genre, year) * scope * Math.exp(rng.normal(0, 0.35)),
    budgetRatio, distribution: studio.distribution, crowdingBefore: normalCrowding(ctx, season), crowdingAfter: normalCrowding(ctx, season),
  }, rng);
  let title = '';
  const usedWords = new Set<string>();
  while (!title || usedTitles.has(title.toLowerCase())) title = generateTitle(ctx, rng, genre, usedWords);
  usedTitles.add(title.toLowerCase());
  let id = `base:film.${slug(title)}`;
  if (usedFilmIds.has(id)) id = `${id}_${year}`;
  usedFilmIds.add(id);
  for (const c of credits) book(c.personId, year);
  return {
    id, title, year, week, studioId: studio.id, genre: genre.id, rating: rating(genre.id, year),
    budget, opening: round(bo.openingWeekend, 1000),
    gross: { domestic: round(bo.domestic, 1000), international: round(bo.international, 1000) },
    criticScore, audienceScore, credits,
  } as Json;
}

const TIER_WEIGHT: Record<string, number> = { major: 3, mini_major: 2, indie: 1.2 };
const films: Json[] = [];
for (let year = 1970; year <= 1984; year++) {
  const active = studios.filter((s) => s.founded <= year);
  const specs: { week: number; studio: Json; genre: Genre; scope: number }[] = [];
  for (let week = 1; week <= 52; week++) {
    const n = poisson(ctx.cfg.boxOffice.releasesPerWeek * seasonFactor(ctx, week));
    for (let i = 0; i < n; i++) {
      const studio = rng.weighted(active, (s) => TIER_WEIGHT[s.tier] ?? 1);
      const genre = rng.weighted(genres, (g) => g.audienceSize * (1 + (studio.genreSpecialties[g.id] ?? 0) / 15));
      const scope = Math.max(0.35, Math.min(2.5, Math.exp(rng.normal(studio.tier === 'major' ? 0.12 : studio.tier === 'indie' ? -0.35 : 0, 0.35))));
      specs.push({ week, studio, genre, scope });
    }
  }
  // Ranked casting: the year's biggest films get its biggest names.
  const working = actors.filter((a) => a.debutYear <= year && ageAt(a, year) >= 16 && ageAt(a, year) <= 78);
  const draws = working.map((a) => drawAt(a, year)).sort((x, y) => y - x);
  const quantile = (q: number) => draws[Math.min(draws.length - 1, Math.max(0, Math.floor(q * (draws.length - 1))))]!;
  const order = specs.map((s, i) => ({ s, i, key: s.scope * Math.exp(rng.normal(0, 0.15)) })).sort((x, y) => y.key - x.key);
  const made: { i: number; film: Json }[] = [];
  order.forEach(({ s, i }, rank) => {
    const p = order.length > 1 ? rank / (order.length - 1) : 0;
    const q = p ** 1.5;
    const voice = genreSlug(s.genre.id) === 'animation';
    const lead = pickActor(year, s.genre.id, quantile(q), new Set());
    if (!lead) return;
    const credits: Json[] = [{ personId: lead.id, role: voice ? 'voice' : 'lead' }];
    if (rng.chance(0.7)) {
      const sup = pickActor(year, s.genre.id, quantile(Math.min(1, q + 0.15)), new Set([lead.id]));
      if (sup) credits.push({ personId: sup.id, role: voice ? 'voice' : 'supporting' });
    }
    // Many films are directed by people outside the database (uncredited here), as rival films are in play.
    const director = pickDirector(year, s.genre.id, 1 - p);
    if (director) credits.push({ personId: director.id, role: 'director' });
    made.push({ i, film: makeFilm(year, s.week, s.studio, s.genre, s.scope, credits) });
  });
  films.push(...made.sort((x, y) => x.i - y.i).map((m) => m.film));
}

const all = [...kept, ...films].sort((a, b) => a.year - b.year || (a.week ?? 0) - (b.week ?? 0) || String(a.id).localeCompare(b.id));
writeFileSync(join(DIR, 'films.json'), `[\n${all.map((f) => `  ${JSON.stringify(f)}`).join(',\n')}\n]\n`);

// Report: credits by 1985 standing.
const credits = new Map<string, number>();
for (const f of all) for (const c of f.credits) credits.set(c.personId, (credits.get(c.personId) ?? 0) + 1);
const active85 = actors.filter((a) => a.debutYear <= 1984);
const band = (lo: number, hi: number) => {
  const xs = active85.filter((a) => { const d = drawAt(a, 1985); return d >= lo && d < hi; }).map((a) => credits.get(a.id) ?? 0);
  xs.sort((x, y) => x - y);
  return `${xs.length} people, median ${xs[Math.floor(xs.length / 2)] ?? 0} credits, min ${xs[0] ?? 0}, max ${xs[xs.length - 1] ?? 0}`;
};
console.log(`films ${all.length} (${films.length} generated, ${kept.length} hand-made or franchise)`);
console.log(`stars (draw 70+ in 1985): ${band(70, 101)}`);
console.log(`names (52–69): ${band(52, 70)}`);
console.log(`others: ${band(0, 52)}`);
