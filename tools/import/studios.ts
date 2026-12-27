import type { BalanceConfig, Studio } from '../../engine';
import { money } from './fame';
import { GENRES, genreShares, mainGenre, type G } from './genres';
import { quantile } from './stats';
import type { SourceFilm } from './sources';

/**
 * Which studios are in the game. No studio names are written in this file (the repo is public): they come from the
 * films' distributors, and from an optional studios.json beside the always-include list, where labels can be merged under one
 * studio ("aliases"), renamed, given a size, or left out.
 */
export interface StudioChoice { name: string; shortName?: string; tier?: Studio['tier']; aliases?: string[]; colors?: { primary: string; secondary: string }; skip?: boolean;
  /** "producer": makes films that another studio releases. Its films are found by who produced them, plus `titles`. */
  role?: 'producer';
  /** Producers: the studio that usually releases its films. */
  releasedBy?: string;
  /** Producers: true if its films are its own whoever releases them. Otherwise they stay with the releasing studio and name it as a partner. */
  owns?: boolean;
  /** Producers: films to count as its own that the source doesn't credit to it; with onlyTitles, exactly these. */
  titles?: string[];
  onlyTitles?: boolean;
  /** Who runs it, for when the source doesn't say: an exact article title or Q number, their job, and since when. */
  heads?: { person: string; title: string; from?: number }[];
  /** Its logos by date, as Wikipedia or Commons file names (tools/import/posters.ts): each is used from its date until the next. */
  logos?: { from: string; file: string }[];
}

/** "Bluebell Pictures", "Bluebell Films" and "Bluebell Releasing" are one company. */
export const studioKey = (name: string): string =>
  name.toLowerCase().replace(/-/g, ' ').replace(/[.,'’&]/g, ' ').replace(/\b(pictures?|films?|entertainment|studios?|releasing|distribution|distributing|corporation|company|co|inc|llc|ltd|international|group|motion|cinema|classics?|the|features?|media|productions?)\b/g, (w) => (/classics?|features?/.test(w) ? w : ' ')).replace(/\s+/g, ' ').trim() || name.toLowerCase();

export interface StudioPick { key: string; choice: StudioChoice; films: SourceFilm[]; share: number; tier: Studio['tier']; producer?: { releasedBy?: string; owns: boolean } }

/** Group the films by distributor, and choose the studios active at the start. */
export function pickStudios(cfg: BalanceConfig, films: readonly SourceFilm[], startYear: number, settings: readonly StudioChoice[], max: number): { picks: StudioPick[]; byFilm: Map<string, StudioPick>; left: { name: string; films: number; share: number }[]; studioOf: (f: SourceFilm) => StudioPick | undefined; partnersOf: (f: SourceFilm) => StudioPick[] } {
  const makers = settings.filter((c) => c.role === 'producer' && !c.skip);
  const alias = new Map<string, StudioChoice>();
  for (const c of settings) if (c.role !== 'producer') for (const n of [c.name, ...(c.aliases ?? [])]) alias.set(studioKey(n), c);
  const groups = new Map<string, { choice?: StudioChoice; names: Map<string, number>; films: SourceFilm[] }>();
  const keyOf = (n: string) => { const k = studioKey(n); const c = alias.get(k); return c ? studioKey(c.name) : k; };
  for (const f of films) {
    // The first distributor is the American one; a listed studio wins over an unlisted co-distributor.
    const name = f.distributors.find((d) => alias.has(studioKey(d)) && !alias.get(studioKey(d))!.skip) ?? f.distributors[0];
    if (!name) continue;
    const key = keyOf(name);
    const g = groups.get(key) ?? { choice: alias.get(studioKey(name)), names: new Map<string, number>(), films: [] as SourceFilm[] };
    g.names.set(name, (g.names.get(name) ?? 0) + 1);
    g.films.push(f);
    groups.set(key, g);
  }
  const recent = (l: SourceFilm[]) => l.filter((f) => f.year >= startYear - 5 && f.year < startYear);
  const take = (l: SourceFilm[]) => recent(l).reduce((t, f) => t + money(cfg, f, startYear), 0);
  const market = [...groups.values()].reduce((t, g) => t + take(g.films), 0) || 1;
  const all = [...groups].map(([key, g]) => {
    const share = take(g.films) / market;
    const choice = g.choice ?? { name: [...g.names].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]![0] };
    return { key, choice, films: g.films, share, tier: choice.tier ?? (share >= 0.07 ? 'major' : share >= 0.015 ? 'mini_major' : 'indie') as Studio['tier'] };
  });
  // Active: at least three films in the last three years, one of them in the last.
  const active = all.filter((g) => !g.choice.skip && (settings.includes(g.choice) || (g.films.filter((f) => f.year >= startYear - 3 && f.year < startYear).length >= 3 && g.films.some((f) => f.year === startYear - 1))));
  active.sort((a, b) => Number(settings.includes(b.choice)) - Number(settings.includes(a.choice)) || b.share - a.share);
  const releasing = settings.filter((c) => !c.skip && c.role !== 'producer');
  const picks: StudioPick[] = (releasing.length ? active.filter((g) => settings.includes(g.choice)) : active).slice(0, Math.max(max, releasing.length)).sort((a, b) => b.share - a.share);
  const ofKey = new Map(picks.map((p) => [p.key, p]));
  const plain = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const made = makers.map((choice) => {
    const names = new Set([choice.name, ...(choice.aliases ?? [])].map(plain));
    const titles = new Set((choice.titles ?? []).map(plain));
    const test = (f: SourceFilm) => titles.has(plain(f.title)) || (!choice.onlyTitles && f.producers.some((n) => names.has(plain(n))));
    const own = films.filter(test);
    const releasedBy = choice.releasedBy ? keyOf(choice.releasedBy) : undefined;
    return { test, pick: { key: studioKey(choice.name), choice, films: own, share: take(own) / market, tier: choice.tier ?? 'mini_major', producer: { ...(releasedBy && ofKey.has(releasedBy) ? { releasedBy } : {}), owns: !!choice.owns } } satisfies StudioPick };
  });
  picks.push(...made.map((m) => m.pick));
  const releaser = (f: SourceFilm) => { for (const d of f.distributors) { const p = ofKey.get(keyOf(d)); if (p) return p; } return undefined; };
  const studioOf = (f: SourceFilm) => made.find((m) => m.pick.producer.owns && m.test(f))?.pick ?? releaser(f);
  const partnersOf = (f: SourceFilm) => [...made.filter((m) => m.test(f)).map((m) => m.pick), ...(releaser(f) ? [releaser(f)!] : [])];
  const byFilm = new Map<string, StudioPick>();
  for (const f of films) { const p = studioOf(f); if (p) byFilm.set(f.id, p); }
  const chosen = new Set(picks);
  const left = all.filter((g) => !chosen.has(g)).sort((a, b) => b.share - a.share).slice(0, 30).map((g) => ({ name: g.choice.name, films: recent(g.films).length, share: g.share }));
  return { picks, byFilm, left, studioOf, partnersOf };
}

const hue = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 360;
function hex(h: number, s: number, l: number): string {
  const f = (n: number) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/** A studio's game numbers, from its last ten years of films, on the base pack's scale for its size. */
export function rateStudios(cfg: BalanceConfig, picks: readonly StudioPick[], base: readonly Studio[], o: { startYear: number; id: (key: string) => string; genreId: (g: G) => string; founded: ReadonlyMap<string, number>; toFeeYear: (baseMoney: number) => number; later?: ReadonlyMap<StudioPick, SourceFilm[]> }): Studio[] {
  /** Its last ten years; a company with almost no past is judged on what it is about to make, and flagged. */
  const past = (p: StudioPick) => p.films.filter((f) => f.year >= o.startYear - 10 && f.year < o.startYear);
  const thin = (p: StudioPick) => past(p).length < 4 && !!o.later?.get(p)?.length;
  const last = (p: StudioPick) => (thin(p) ? [...past(p), ...o.later!.get(p)!] : past(p));
  const mean = (l: number[], d: number) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : d);
  const share = (l: SourceFilm[], test: (f: SourceFilm) => boolean) => (l.length ? l.filter(test).length / l.length : 0);
  const facts = picks.map((p) => {
    const l = last(p);
    const genre = Object.fromEntries(GENRES.map((g) => [g, mean(l.map((f) => genreShares(f)[g] ?? 0), 0)])) as Record<G, number>;
    const rated = l.filter((f) => f.mpa);
    return {
      p, critic: mean(l.map((f) => f.critic).filter((x): x is number => x !== undefined), 50), genre,
      family: share(rated, (f) => f.mpa === 'G' || f.mpa === 'PG') + 0.5 * genre.animation, adult: share(rated, (f) => f.mpa === 'R'),
      budget: mean(l.map((f) => f.budget).filter((x): x is number => x !== undefined), 10e6),
    };
  });
  const pool = Object.fromEntries(GENRES.map((g) => [g, Math.max(0.03, mean(facts.map((f) => f.genre[g]), 0.1))])) as Record<G, number>;
  const rank = (v: (f: (typeof facts)[number]) => number, among = facts) => (f: (typeof facts)[number]) => (among.length > 1 ? among.filter((x) => v(x) < v(f)).length / (among.length - 1) : 0.5);
  const spread = (get: (s: Studio) => number, list = base) => list.map(get).sort((a, b) => a - b);
  const seen = { critic: rank((f) => f.critic), family: rank((f) => f.family), adult: rank((f) => f.adult), budget: rank((f) => f.budget) };
  const studios = facts.map((f) => {
    const peers = facts.filter((x) => x.p.tier === f.p.tier);
    const like = base.filter((s) => s.tier === f.p.tier);
    const size = rank((x) => x.p.share, peers)(f);
    const at = (get: (s: Studio) => number, q: number, list = base) => Math.round(quantile(spread(get, list), q));
    const leans = GENRES.map((g) => [g, Math.log2((f.genre[g] + 0.04) / (pool[g] + 0.04))] as const).sort((a, b) => b[1] - a[1]).slice(0, 3).filter(([, v], i) => v > 0.12 || i === 0);
    const h = hue(f.p.key);
    return {
      id: o.id(f.p.key), name: f.p.choice.name, shortName: f.p.choice.shortName ?? f.p.choice.name.replace(/\s+(Pictures|Films|Entertainment|Studios|Releasing)$/i, ''),
      founded: o.founded.get(f.p.choice.name) ?? Math.min(...f.p.films.map((x) => x.year), o.startYear - 1), tier: f.p.tier, playable: true,
      colors: f.p.choice.colors ?? { primary: hex(h, 0.45, 0.26), secondary: hex((h + 40) % 360, 0.5, 0.8) }, bio: '',
      cash: Math.round(o.toFeeYear(at((s) => s.cash, size, like)) / 1e6) * 1e6, prestige: at((s) => s.prestige, 0.7 * seen.critic(f) + 0.3 * size),
      ...(f.p.producer ? { producer: { ...(f.p.producer.releasedBy ? { releasedBy: o.id(f.p.producer.releasedBy) } : {}), owns: f.p.producer.owns } } : {}),
      distribution: { domestic: at((s) => s.distribution.domestic, size, like), international: at((s) => s.distribution.international, size, like) },
      brand: { familyFriendly: at((s) => s.brand.familyFriendly, seen.family(f)), prestige: at((s) => s.brand.prestige, seen.critic(f)), edgy: at((s) => s.brand.edgy, seen.adult(f)), blockbuster: at((s) => s.brand.blockbuster, seen.budget(f)) },
      genreSpecialties: Object.fromEntries(leans.map(([g, v]) => [o.genreId(g), Math.round(Math.min(22, Math.max(5, 4 + 9 * v)))])),
      ext: { films: last(f.p).length, mainGenres: [...new Set(last(f.p).map(mainGenre))].length, ...(thin(f.p) ? { estimated: ['cash', 'prestige', 'distribution', 'brand', 'genreSpecialties'] } : {}) },
    } satisfies Studio;
  });
  // A producer reaches as far as the studio that releases its films.
  for (const st of studios as Studio[]) { const by = (studios as Studio[]).find((x) => x.id === st.producer?.releasedBy); if (by) st.distribution = { ...by.distribution }; }
  return studios;
}
