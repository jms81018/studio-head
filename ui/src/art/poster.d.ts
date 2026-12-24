import type { PortraitPerson } from './portrait';
/** Poster templates by genre family and era. See poster.js. */
export interface PosterFilm {
  title: string;
  tagline?: string;
  /** Genre slug: action, comedy, drama, horror, scifi, fantasy, thriller, romance, animation. */
  genre: string;
  year: number;
  studio: { name: string };
  /** Billed cast, first is the lead. At least one. `unknown`: a shape instead of a face. */
  cast: (PortraitPerson & { name: string; unknown?: boolean })[];
  director: string;
  rating: string;
  quote?: string;
  quoteBy?: string;
}
export function svg(film: PosterFilm, opts?: { family?: 'classic' | 'nineties' | 'modern'; small?: boolean }): string;
export function family(year: number): 'classic' | 'nineties' | 'modern';
export const TEMPLATES: string[];
