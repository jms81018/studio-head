import { describe, expect, it } from 'vitest';
import { byGrade, contextFor, defaultBalance, generateLogline, generateTitle, Rng, tidyTitle } from '../engine';
import { loadBase } from './helpers';

const ctx = contextFor(await loadBase(), defaultBalance);
describe('generated words', () => {
  it('titles and loglines read as English', () => {
    expect(tidyTitle("The They Wait in the Corn")).toBe('They Wait in the Corn');
    expect(tidyTitle('A Endless Starlight')).toBe('An Endless Starlight');
    expect(tidyTitle('A University Year')).toBe('A University Year');
    const r = new Rng('words'), bad: string[] = [];
    for (const g of Object.values(ctx.db.genres)) for (let i = 0; i < 1500; i++) {
      const t = generateTitle(ctx, r, g), l = generateLogline(ctx, r, g);
      if (/\b(A|An|The) (The|A|An|They|We|My|Don't|No)\b/.test(t) || /\bA [AEIO]/.test(t) || /^(\w+) and \1$/.test(t)) bad.push(t);
      if (/^Two .* (has|sets|is) /.test(l) || /instincts catches/.test(l)) bad.push(l);
    }
    expect(bad).toEqual([]);
  });
  it('the best script is the best grade, not the first in the alphabet', () => {
    const s = ['A-', 'B', 'A+', 'F', 'A', 'B+'].map((coverage) => ({ pitch: { coverage } }));
    expect(s.sort(byGrade).map((x) => x.pitch.coverage)).toEqual(['A+', 'A', 'A-', 'B+', 'B', 'F']);
  });
});
