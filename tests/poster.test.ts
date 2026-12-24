import { describe, expect, it } from 'vitest';
import * as PosterGen from '../ui/src/art/poster.js';

const film = (genre: string, year: number) => ({ title: 'Test Title', genre, year, studio: { name: 'Test Studio' }, director: '', rating: 'PG', cast: [{ id: 'x', name: '', gender: 'male' as const, birthYear: 1950 }] });
const words = (svg: string) => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]!.trim()).join(' | ').toUpperCase();

describe('drawn posters', () => {
  it('print only what they are given: no invented credits or reviews', () => {
    for (const genre of ['action', 'comedy', 'drama', 'horror', 'scifi', 'fantasy', 'thriller', 'romance', 'animation']) for (const year of [1985, 1997, 2008]) {
      const said = words(PosterGen.svg(film(genre, year)));
      expect(said, `${genre} ${year}`).not.toMatch(/ BY |TRIUMPH|FILM/);
      expect(said).toContain('TEST STUDIO PRESENTS');
    }
  });
});
