import { describe, expect, it } from 'vitest';
import { castFit, defaultBalance, directorExecution, genreSkills } from '../engine';
import { loadBase } from './helpers';

describe('genre skills', () => {
  it('shows every genre with the number the quality model uses, and at most two strengths and weaknesses', async () => {
    const res = await loadBase();
    const ctx = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears };
    const date = { year: 1985, week: 10 };
    const people = [
      ...Object.values(res.db.actors).map((p) => ['actor', p] as const),
      ...Object.values(res.db.directors).map((p) => ['director', p] as const),
    ];
    for (const [kind, p] of people) {
      const skills = genreSkills(ctx, kind, p, date);
      expect(skills).toHaveLength(Object.keys(res.db.genres).length);
      expect(skills.filter((k) => k.mark === 'strength').length).toBeLessThanOrEqual(2);
      expect(skills.filter((k) => k.mark === 'weakness').length).toBeLessThanOrEqual(2);
      const plan = { script: { id: 'x', title: '', genre: skills[0]!.genreId, logline: '', quality: 50, scope: 1 }, studioId: '', directorId: '', cast: [], budget: 0, shootDate: date };
      const g = res.db.genres[skills[0]!.genreId]!;
      expect(skills[0]!.value).toBe(Math.round(kind === 'actor' ? castFit(ctx, p, g, plan) : directorExecution(ctx, p, g, plan)));
    }
  });

  it('marks strengths and weaknesses against the person\'s own average', async () => {
    const res = await loadBase();
    const ctx = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears };
    const base = Object.values(res.db.directors)[0]!;
    const [a, b] = Object.keys(res.db.genres);
    const skills = genreSkills(ctx, 'director', { ...base, genres: { [a!]: 25, [b!]: -25 } }, { year: 1985, week: 1 });
    expect(skills.find((k) => k.genreId === a)!.mark).toBe('strength');
    expect(skills.find((k) => k.genreId === b)!.mark).toBe('weakness');
  });
});
