import type { BalanceConfig, Film, Rating, SimContext } from '../../engine';
import { convertMoney, priceIndex } from '../../engine/sim/economy';
import { keyframes } from '../../engine/sim/util';
import { mainGenre, type G } from './genres';
import type { SourceFilm } from './sources';

/** Opening weekend as a share of American takings, by genre: only used where the source has no opening. */
const OPENING: Record<G, number> = { action: 0.33, comedy: 0.3, drama: 0.22, horror: 0.42, scifi: 0.33, fantasy: 0.3, thriller: 0.31, romance: 0.28, animation: 0.27 };
const RATINGS: Rating[] = ['G', 'PG', 'PG-13', 'R', 'NC-17'];
const median = (l: number[]) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1]! : undefined; };

/**
 * A film as the game keeps it. Anything the source doesn't give is worked out here by a fixed rule, and named in
 * ext.estimated:
 *   budget: the usual American takings-to-budget ratio of films like it, else the genre's usual cost that year;
 *   takings: the genre's usual return on its budget; the American share: that year's usual split;
 *   critics / audience: the other score, moved by the usual gap, else the genre's middle score; rating: the genre's most common.
 */
export function filmMaker(ctx: SimContext, cfg: BalanceConfig, all: readonly SourceFilm[]) {
  const g = new Map<G, SourceFilm[]>();
  for (const f of all) { const k = mainGenre(f); const l = g.get(k); if (l) l.push(f); else g.set(k, [f]); }
  const by = <T>(fn: (l: SourceFilm[]) => T) => new Map([...g].map(([k, l]) => [k, fn(l)]));
  const both = all.filter((f) => f.critic !== undefined && f.audience !== undefined);
  const mid = { c: median(both.map((f) => f.critic!)) ?? 55, a: median(both.map((f) => f.audience!)) ?? 63 };
  const critic = by((l) => median(l.map((f) => f.critic).filter((x): x is number => x !== undefined)) ?? 55);
  const audience = by((l) => median(l.map((f) => f.audience).filter((x): x is number => x !== undefined)) ?? 63);
  const ret = by((l) => median(l.filter((f) => f.budget && f.worldwide).map((f) => f.worldwide! / f.budget!)) ?? 2);
  const rating = by((l) => RATINGS.map((r) => [r, l.filter((f) => f.mpa === r).length] as const).sort((a, b) => b[1] - a[1])[0]![0]);
  const cap = cfg.boxOffice.backgroundCriticMax;

  return (f: SourceFilm, id: string, studioId: string, credits: Film['credits'], genreId: (g: G) => string): Film => {
    const genre = mainGenre(f);
    const estimated: string[] = [];
    const est = <T>(name: string, v: T | undefined, make: () => T): T => { if (v !== undefined) return v; estimated.push(name); return make(); };
    const usual = () => convertMoney(cfg, ctx.db.genres[genreId(genre)]!.typicalBudget, cfg.economy.baseYear, f.year, 'productionCost') * 0.7;
    const domShare = 1 / (1 + intlRatio(cfg, f.year));
    const known = f.worldwide ?? (f.domestic ? f.domestic / domShare : undefined);
    const budget = est('budget', f.budget, () => (known ? Math.min(usual() * 2, known / ret.get(genre)!) : usual()));
    const domestic = est('domestic', f.domestic, () => (known ?? budget * ret.get(genre)!) * domShare);
    const international = est('international', f.worldwide ? Math.max(0, f.worldwide - domestic) : undefined, () => domestic * intlRatio(cfg, f.year));
    const criticScore = est('criticScore', f.critic, () => (f.audience !== undefined ? mid.c + (f.audience - mid.a) * 1.8 : critic.get(genre)!));
    const audienceScore = est('audienceScore', f.audience, () => (f.critic !== undefined ? mid.a + (f.critic - mid.c) * 0.4 : audience.get(genre)!));
    estimated.push('opening');
    const score = (v: number, max = 100) => Math.round(Math.min(max, Math.max(1, v)));
    const round = (v: number) => Math.max(1000, Math.round(v / 1000) * 1000);
    return {
      id, title: f.title, year: f.year, week: Math.min(52, Math.max(1, Math.ceil(((f.month - 1) * 30.4 + f.day) / 7.02))), studioId, genre: genreId(genre),
      rating: est('rating', RATINGS.includes(f.mpa as Rating) ? (f.mpa as Rating) : undefined, () => { const r = rating.get(genre)!; return r === 'PG-13' && f.year < 1985 ? 'PG' : r; }),
      budget: round(budget), opening: round(domestic * OPENING[genre]), gross: { domestic: round(domestic), international: round(international) },
      criticScore: score(criticScore, cap), audienceScore: score(audienceScore), credits, ext: { estimated },
      kind: 'film', arcIds: [], links: [], setups: [], paysOff: [], facts: [],
    };
  };
}

/** Takings abroad as a multiple of American takings, by year (balance.json). */
export const intlRatio = (cfg: BalanceConfig, year: number): number => keyframes(cfg.boxOffice.internationalRatio, year);

export const inflate = (cfg: BalanceConfig, v: number, from: number, to: number) => (v * priceIndex(cfg, 'productionCost', to)) / priceIndex(cfg, 'productionCost', from);
