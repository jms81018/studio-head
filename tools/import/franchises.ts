/**
 * Importer/franchises.json: known characters and franchises, and who holds the film rights as the game opens. You write
 * who they are and who holds what; the films, who played whom and how popular they are come from the open sources.
 * This file names nobody. The format is in docs/importer.md.
 */
import { z } from 'zod';
import type { Film, PlannedFilm } from '../../engine';
import type { Net } from './net';
import type { SourceFilm } from './sources';

const Yr = z.number().int().min(1000).max(2200);
const RIGHT = z.object({
  studio: z.string(), kind: z.enum(['owned', 'license', 'option', 'shared', 'distribution']).default('license'), from: Yr, until: Yr.optional(), useItOrLoseItYears: z.number().int().min(1).max(50).optional(),
  media: z.array(z.enum(['film', 'television', 'animation'])).min(1).default(['film']), exclusive: z.boolean().default(true), source: z.string().optional(), unclear: z.boolean().optional(),
});
const FILE = z.object({
  holders: z.array(z.object({ key: z.string(), name: z.string(), /* The studio that is the same company. */ studio: z.string().optional(), kind: z.enum(['publisher', 'author', 'estate', 'game_company', 'studio', 'life_rights', 'public_domain']).default('publisher'), temperament: z.enum(['protective', 'mercenary', 'hands_off', 'collaborative']).default('mercenary'), founded: Yr.optional() })).default([]),
  works: z.array(z.object({
    name: z.string(), kind: z.string().default('comic_series'),
    /** A holder's key, or a studio's name. Left out: the studio that released the last film, marked as unsure. */
    holder: z.string().optional(), /** The article on the work itself. Left out: its last film. */ article: z.string().optional(), source: z.string().optional(), unclear: z.boolean().optional(),
    firstYear: Yr, publicFrom: Yr.optional(), genres: z.array(z.string()).min(1),
    /** Film series as Wikidata names them, and single films by title, or "Title (1999)". */
    series: z.array(z.string()).default([]), films: z.array(z.string()).default([]),
    rights: z.array(RIGHT).default([]),
    characters: z.array(z.object({
      name: z.string(), type: z.enum(['hero', 'villain', 'antihero', 'sidekick', 'mentor', 'love_interest', 'comic_relief', 'other']).default('hero'), gender: z.enum(['male', 'female']).optional(),
      ages: z.tuple([z.number().int(), z.number().int()]).default([25, 50]), traits: z.array(z.string()).default([]), about: z.string().default(''),
      article: z.string().optional(), aliases: z.array(z.string()).default([]), firstYear: Yr.optional(),
      /** How many Wikipedia languages covered them at the start. Left out: the importer looks it up. */
      languages: z.number().int().min(0).optional(),
    })).min(1),
  })).min(1),
});
export type FranchiseFile = z.infer<typeof FILE>;
type Work = FranchiseFile['works'][number];
type Who = Work['characters'][number];

export function readFranchises(text: string): FranchiseFile {
  const r = FILE.safeParse(JSON.parse(text.replace(/^\uFEFF/, '')));
  if (!r.success) throw new Error(`franchises.json has a mistake: ${r.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  return r.data;
}

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const slug = (s: string) => plain(s).replace(/ /g, '_') || 'x';

/** The films of a work: its series, and the titles named one by one. */
export const filmsOfWork = (w: Pick<Work, 'series' | 'films'>, films: readonly SourceFilm[]): SourceFilm[] => films.filter((f) =>
  w.series.some((s) => f.inSeries?.some((x) => plain(x) === plain(s))) || w.films.some((t) => { const m = /^(.*) \((\d{4})\)$/.exec(t); return m ? plain(m[1]!) === plain(f.title) && Number(m[2]) === f.year : plain(t) === plain(f.title); }));

export interface CastLine { name: string; as: string }
/** "* [[Pat Smith]] as [[Captain Example|Example]]: ..." from an article's cast section, in order. */
export function castLines(text: string): CastLine[] {
  const at = /^==+\s*(?:Voice\s+)?(?:Cast|Main cast|Cast and characters|Starring)\b[^=]*==+\s*$/im.exec(text);
  const rest = at ? text.slice(at.index + at[0].length) : '';
  const next = /^==[^=]/m.exec(rest);
  const clean = (s: string) => s.replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>|<!--[\s\S]*?-->/g, '').replace(/\{\{[^{}]*\}\}/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/'{2,}/g, '').trim();
  return (next ? rest.slice(0, next.index) : rest).split('\n').flatMap((l) => {
    if (!/^\s*[*;|:]/.test(l)) return [];
    const m = /^[\s*;|:]*(.+?)\s+as\s+(.+)$/.exec(clean(l));
    if (!m || m[1]!.length > 50) return [];
    // What comes after a colon or a full stop describes the part.
    return [{ name: m[1]!.replace(/\s*\(.*\)$/, '').replace(/\s+(?:reprises|returns|reprising|portrays|plays|voices)\b.*$/, ''), as: m[2]!.split(/:|(?<=[a-z]{4})\.\s|\s[–—]\s|, (?:a|an|the|who|whose)\s/i)[0]!.trim() }];
  });
}
const YOUNG = /\b(young|younger|teen|teenage|child|baby|boy|girl|year old|toddler|infant)\b/;
/** "Himself as Captain Example": a star making fun of the part, not somebody who played it. */
const JOKE = /\b(himself|herself|themselves|impersonat\w*|impostor|stunt|body double)\b/;

export interface WorldPerson { name: string; gender?: 'male' | 'female'; ages?: { min: number; max: number }; villain?: true }
/**
 * The other people in a work's films, for the smaller parts of a new script about it: who is in the cast lists, the ones
 * who come back most and are billed highest first. Listed characters are left out.
 */
export function peopleOf(films: readonly { year: number; lines: readonly CastLine[] }[], listed: readonly Pick<Who, 'name' | 'aliases'>[], about: (player: string) => { gender?: string | undefined; born?: number | undefined } | undefined, most = 14): WorldPerson[] {
  const by = new Map<string, { name: string; score: number; gender?: 'male' | 'female'; ages: number[] }>();
  const names = listed.flatMap((c) => [c.name, ...c.aliases]).map((n) => ` ${plain(n)} `);
  for (const f of films) f.lines.slice(0, 16).forEach((l, i) => {
    // "Pat Lamb / The Moth" is one person; the longer half says more.
    const as = l.as.replace(/\(.*?\)/g, '').replace(/["“”]/g, '').split(/\s*[/,;]\s*/)[0]!.trim(), key = ` ${plain(as)} `;
    if (as.length < 3 || as.length > 30 || as.split(/\s+/).length > 4 || !/^[\p{Lu}]/u.test(as) || /\b(the voice|voice of|various|additional|narrator|unnamed|cameo|uncredited)\b/i.test(as) || YOUNG.test(key) || JOKE.test(key)) return;
    if (names.some((n) => key.includes(n) || (n.trim().includes(' ') && n.includes(key)))) return;
    const who = about(l.name), old = by.get(key) ?? { name: as, score: 0, ages: [] };
    old.score += 1 / (1 + i / 5);
    const gender = who?.gender && (/female|woman/.test(who.gender) ? 'female' as const : /^(male|man)/.test(who.gender) ? 'male' as const : undefined);
    if (gender) old.gender ??= gender;
    if (who?.born) old.ages.push(f.year - who.born);
    by.set(key, old);
  });
  // "Hank" and "Hank Lamb" are the same person: the fuller name stays.
  const all = [...by].sort((a, b) => b[1].score - a[1].score || a[0].localeCompare(b[0]));
  const kept = all.filter(([k], i) => !all.some(([o], j) => j !== i && o !== k && o.includes(k) && o.length > k.length));
  return kept.slice(0, most).map(([, x]) => {
    const age = x.ages.length ? Math.round(x.ages.reduce((a, b) => a + b, 0) / x.ages.length) : undefined;
    return { name: x.name, ...(x.gender ? { gender: x.gender } : {}), ...(age && age >= 18 ? { ages: { min: Math.max(18, age - 8), max: age + 10 } } : {}) };
  });
}

/** The kind of actor each trait calls for, in the words the mod's actors are tagged with. */
const LOOKS: Record<string, string> = {
  brave: 'action_hero', daring: 'action_hero', fearless: 'action_hero', relentless: 'action_hero', soldier: 'action_hero', pilot: 'action_hero', resourceful: 'action_hero', final_girl: 'everyman',
  cunning: 'serious', elegant: 'serious', cerebral: 'serious', wise: 'serious', brilliant: 'serious', theatrical: 'serious', pompous: 'serious', stoic: 'serious',
  cruel: 'edgy', menacing: 'edgy', haunted: 'edgy', brooding: 'edgy', eccentric: 'edgy', silent: 'tough', gruff: 'tough', commander: 'tough',
  witty: 'clown', wisecracking: 'clown', hapless: 'clown', cheerful: 'clown', dry: 'clown', kind: 'wholesome', gentle: 'wholesome', sweet: 'wholesome', curious: 'wholesome', working_class: 'everyman', stubborn: 'everyman',
};
/** Whoever a cast list has in the part, leaving out flashback children. */
export function playerOf(lines: readonly CastLine[], c: Pick<Who, 'name' | 'aliases'>, others: readonly Pick<Who, 'name' | 'aliases'>[] = [], before: ReadonlySet<string> = new Set()): string | undefined {
  const match = (as: string, w: Pick<Who, 'name' | 'aliases'>) => Math.max(0, ...[w.name, ...w.aliases].map(plain).filter((n) => n.length > 1 && as.replaceAll(` ${n} s `, ' ').includes(` ${n} `)).map((n) => n.length));
  // A shared surname goes to whoever the line names more fully.
  const fits = (l: CastLine) => { const as = ` ${plain(l.as)} `, mine = match(as, c); return !YOUNG.test(as) && !JOKE.test(as) && mine > 0 && !others.some((o) => o !== c && match(as, o) > mine); };
  const all = lines.filter(fits);
  // Somebody who played them before comes ahead of a passing joke or a double.
  return (all.find((l) => before.has(l.name)) ?? all[0])?.name;
}

/** Links to other languages at the foot of an article, as they were kept before 2013: "[[fr:Exemple]]". */
export const languagesIn = (text: string): number => new Set([...text.matchAll(/^\[\[([a-z]{2,3}(?:-[a-z-]+)?):[^\]]+\]\]\s*$/gm)].map((m) => m[1])).size;

/**
 * How popular a character is as the game opens, 0-100, always an estimate:
 *   22 + 14 x ln(1 + Wikipedia languages that covered them that month)
 *   + 6 x ln(1 + the best takings of their films in the last ten years, in $100M of the start year), 14 at most,
 *     and 40% of that for anyone who wasn't the lead; between 15 and 92 in all.
 * A legend (known before 1900) has pages everywhere for being old, not for selling tickets: half its languages count.
 */
export const popularityOf = (languages: number, best: number, lead: boolean, firstYear = 1950): number =>
  Math.round(Math.min(92, Math.max(15, 22 + 14 * Math.log(1 + (firstYear < 1900 ? languages / 2 : languages)) + Math.min(14, 6 * Math.log(1 + best / 1e8)) * (lead ? 1 : 0.4))));

export interface FranchiseInput {
  startYear: number; pack: string;
  /** Every film, before and after the start. */
  films: readonly SourceFilm[];
  history: Film[]; planned: PlannedFilm[]; ideas: PlannedFilm[];
  studioId: (name: string) => string | undefined;
  /** Money of a year in dollars of the start year. */
  toStart: (v: number, year: number) => number;
  genreId: (g: string) => string;
  /** The mod's id for an actor by name, if they are in it. */
  actorId: (name: string) => string | undefined;
  /** What is known of any player by name. */
  about?: (player: string) => { gender?: string | undefined; born?: number | undefined } | undefined;
}

/** Works, characters and rights in the pack format. Adds who plays whom, and which work it is, to the films. */
export async function franchises(net: Net, file: FranchiseFile, o: FranchiseInput) {
  const id = (kind: string, name: string) => `${o.pack}:${kind}.${slug(name)}`;
  const qOf = (f: { id: string }) => f.id.slice(f.id.lastIndexOf('.') + 1).toUpperCase();
  const inGame = new Map<string, Film | PlannedFilm>([...o.history, ...o.planned, ...o.ideas].map((f) => [qOf(f), f]));
  const past = new Set(o.history.map((f) => f.id));
  const works = file.works.map((w) => ({ w, films: filmsOfWork(w, o.films) }));
  const theirs = [...new Map(works.flatMap((x) => x.films).map((f) => [f.id, f])).values()].filter((f) => f.article && (f.year < o.startYear || inGame.has(f.id))).sort((a, b) => a.id.localeCompare(b.id));
  const pages = await net.articles(theirs.map((f) => f.article!));
  const cast = new Map(theirs.map((f) => [f.id, castLines(pages.get(f.article!) ?? '')]));

  const notes: string[] = [];
  const holders = new Map(file.holders.map((h) => [h.key, id('holder', h.key)]));
  const characters: Record<string, unknown>[] = [], properties: Record<string, unknown>[] = [], rights: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  for (const { w, films } of works) {
    const released = films.filter((f) => f.year < o.startYear).sort((a, b) => a.year - b.year || a.month - b.month);
    const last = [...released].reverse().map((f) => inGame.get(f.id)?.studioId).find((x) => x);
    const holderId = w.holder ? holders.get(w.holder) ?? o.studioId(w.holder) : last;
    if (!holderId) { notes.push(`${w.name}: left out, because ${w.holder ? `"${w.holder}" is neither a holder nor a studio in this mod` : 'nobody is given as its owner and no studio in this mod released its films'}.`); continue; }
    const guessed = !w.holder;
    if (guessed || w.unclear) notes.push(`${w.name}: the owner isn't certain${guessed ? ' (the studio that released the last film)' : ''}.`);
    const workId = id('property', w.name), people: string[] = [], fame: number[] = [];
    for (const [i, c] of w.characters.entries()) {
      let key = id('character', c.name);
      if (seen.has(key)) key = id('character', `${c.name} ${w.name}`);
      seen.add(key); people.push(key);
      const playedBy: { filmId: string; name: string; role: 'lead' | 'supporting' | 'voice' }[] = [];
      let best = 0, lead = false;
      const before = new Set<string>();
      for (const f of [...films].sort((a, b) => a.year - b.year || a.month - b.month)) {
        const who = playerOf(cast.get(f.id) ?? [], c, w.characters, before), rec = inGame.get(f.id);
        if (!who) continue;
        before.add(who);
        const billed = (cast.get(f.id) ?? []).findIndex((l) => l.name === who);
        if (f.year < o.startYear && f.year >= o.startYear - 10) { best = Math.max(best, o.toStart(f.worldwide ?? f.domestic ?? 0, f.year)); if (billed <= 0) lead = true; }
        if (!rec) continue;
        const actor = o.actorId(who), credit = rec.credits.find((x) => x.role !== 'director' && !x.characterId && ((actor && x.personId === actor) || ('name' in x && x.name && plain(x.name) === plain(who))));
        // Whoever the work is named for carries its films, however the names were ordered on the poster.
        const carries = i === 0 && billed >= 0 && billed <= 4;
        if (credit) {
          credit.characterId = key;
          if (carries && credit.role === 'supporting') credit.role = past.has(rec.id) && !rec.credits.some((x) => x.role === 'lead') ? 'lead' : 'co_lead';
        } else if (past.has(rec.id)) playedBy.push({ filmId: rec.id, name: who, role: rec.credits.some((x) => x.role === 'voice') ? 'voice' : carries || billed === 0 ? 'lead' : 'supporting' });
      }
      const covered = async (title: string) => languagesIn(await net.pageAsOf(title, `${o.startYear}-01-15`));
      let languages = c.languages ?? await covered(c.article ?? c.name);
      // A lead nobody had written about apart from the work itself: a third of what covered the work.
      const about = w.article ?? released.at(-1)?.article;
      if (!languages && c.languages === undefined && i === 0 && about) languages = Math.round((await covered(about)) / 3);
      const popularity = popularityOf(languages, best, lead, c.firstYear ?? w.firstYear);
      fame.push(popularity);
      characters.push({
        id: key, name: c.name, archetype: c.type, popularity, propertyId: workId, traits: [...new Set([...c.traits, ...c.traits.flatMap((t) => LOOKS[t] ?? [])])], playingAge: { min: c.ages[0], max: c.ages[1] }, ...(c.gender ? { gender: c.gender } : {}),
        firstAppearance: c.firstYear ?? w.firstYear, description: c.about, ...(playedBy.length ? { playedBy } : {}), ext: { estimated: ['popularity'], languages },
      });
    }
    for (const f of films) { const rec = inGame.get(f.id); if (rec && !rec.propertyId) rec.propertyId = workId; }
    // Nobody outsells the one the films are named after.
    if (plain(w.name).includes(plain(w.characters[0]!.name))) for (let i = 1; i < fame.length; i++) if (fame[i]! >= fame[0]!) characters.find((x) => x.id === people[i])!.popularity = fame[i] = fame[0]! - 1;
    const source = [...released, ...films].map((f) => inGame.get(f.id)?.id).find((x) => x && past.has(x));
    const top = Math.max(...fame), critics = released.map((f) => f.critic).filter((x): x is number => x !== undefined);
    properties.push({
      id: workId, name: w.name, kind: w.kind, ...(w.kind === 'film' && source ? { sourceFilmId: source } : {}), holderId, firstYear: w.firstYear, ...(w.publicFrom ? { publicFrom: w.publicFrom } : {}), popularity: { [o.startYear]: top },
      fanbase: { size: top, intensity: Math.min(95, 40 + films.length * 4) }, awareness: Math.min(100, top + 5), ...(critics.length ? { prestige: Math.round(critics.reduce((a, b) => a + b, 0) / critics.length) } : {}),
      genres: Object.fromEntries(w.genres.map((g, i) => [o.genreId(g), i ? 5 : 10])), characters: people,
      people: peopleOf(films.map((f) => ({ year: f.year, lines: cast.get(f.id) ?? [] })), w.characters, o.about ?? (() => undefined)),
      ext: { estimated: ['popularity', 'fanbase', 'awareness', ...(guessed ? ['holderId'] : [])], ...(w.source ? { source: w.source } : {}), ...(guessed || w.unclear ? { unclear: true } : {}) },
    });
    w.rights.forEach((r, i) => {
      const studioId = o.studioId(r.studio);
      if (!studioId) { notes.push(`${w.name}: ${r.studio} isn't a studio in this mod, so its rights are left out.`); return; }
      rights.push({ id: `${o.pack}:right.${slug(w.name)}_${i + 1}`, propertyId: workId, studioId, media: r.media, kind: r.kind, from: r.from, ...(r.until ? { until: r.until } : {}), ...(r.useItOrLoseItYears ? { useItOrLoseItYears: r.useItOrLoseItYears } : {}), ...(r.exclusive ? {} : { exclusive: false }), ...(r.source ? { source: r.source } : {}), confidence: r.unclear || !r.source ? 'unclear' : 'sourced' });
      if (r.unclear || !r.source) notes.push(`${w.name}: ${r.studio}'s rights aren't certain.`);
    });
  }
  const used = new Set(properties.map((p) => p.holderId));
  return { holders: file.holders.filter((h) => used.has(holders.get(h.key)!)).map((h) => ({ id: holders.get(h.key)!, name: h.name, kind: h.kind, temperament: h.temperament, ...(h.studio && o.studioId(h.studio) ? { studioId: o.studioId(h.studio)! } : {}), ...(h.founded ? { founded: h.founded } : {}) })), characters, properties, rights, notes };
}
