import type { SourceFilm } from './sources';

export const GENRES = ['action', 'comedy', 'drama', 'horror', 'scifi', 'fantasy', 'thriller', 'romance', 'animation'] as const;
export type G = (typeof GENRES)[number];

/** The game has nine genres. Words in the source's genre names → ours, with how strongly each one says so. */
const RULES: [RegExp, G, number][] = [
  [/animat|anime/, 'animation', 6],
  [/horror|slasher|zombie|vampire|splatter|monster/, 'horror', 3],
  [/superhero|martial arts|spy|swashbuckler/, 'action', 2.5], [/action/, 'action', 2], [/adventure|war film|western|disaster/, 'action', 1.2],
  [/romantic comedy/, 'comedy', 2], [/romantic comedy|romance|romantic/, 'romance', 2],
  [/comedy|parody|satire|buddy|slapstick/, 'comedy', 2],
  [/science fiction|cyberpunk|dystopian|space|alien/, 'scifi', 2.4],
  [/fantasy|fairy tale|magic|sword/, 'fantasy', 2.2],
  [/thriller|psychological horror|suspense|crime|neo-noir|mystery|heist|gangster|film noir/, 'thriller', 1.5],
  [/drama|biographical|historical|melodrama|coming-of-age|sport|musical|legal/, 'drama', 1.3],
];

/** Each genre's share of a film (adds up to 1). */
export function genreShares(f: Pick<SourceFilm, 'genres'>): Partial<Record<G, number>> {
  const w: Partial<Record<G, number>> = {};
  for (const name of f.genres) {
    const n = name.toLowerCase();
    for (const [re, g, k] of RULES) if (re.test(n) && !(g === 'comedy' && k === 2 && /romantic comedy/.test(n) && re.source.startsWith('comedy'))) w[g] = Math.max(w[g] ?? 0, k) + (w[g] ? 0.4 : 0);
  }
  const total = Object.values(w).reduce((a, b) => a + b, 0);
  if (!total) return { drama: 1 };
  return Object.fromEntries(Object.entries(w).map(([g, v]) => [g, v / total]));
}

/** The one genre the game files it under. */
export const mainGenre = (f: Pick<SourceFilm, 'genres'>): G =>
  (Object.entries(genreShares(f)) as [G, number][]).sort((a, b) => b[1] - a[1] || GENRES.indexOf(a[0]) - GENRES.indexOf(b[0]))[0]![0];
