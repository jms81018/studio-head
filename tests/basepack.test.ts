import { describe, expect, it } from 'vitest';
import { list } from '../engine';
import { loadBase } from './helpers';

describe('base pack people', async () => {
  const { db } = await loadBase();
  const people = [...Object.values(db.actors), ...Object.values(db.directors)];
  const full = (p: (typeof people)[number]) => `${p.name.first} ${p.name.last}`;

  it('never uses a famous real name from names.avoid', () => {
    const avoid = new Set(list(db, 'names.avoid'));
    expect(people.filter((p) => avoid.has(full(p))).map(full)).toEqual([]);
  });

  it('gives every person their own surname', () => {
    const seen = new Map<string, string>();
    const dupes: string[] = [];
    for (const p of people) {
      if (seen.has(p.name.last)) dupes.push(`${seen.get(p.name.last)} / ${full(p)}`);
      seen.set(p.name.last, full(p));
    }
    expect(dupes).toEqual([]);
  });

  it('has a hand-written profile for every director and studio', () => {
    for (const d of Object.values(db.directors)) expect((d.ext as any)?.profile?.specialty, d.id).toBeTruthy();
    for (const s of Object.values(db.studios)) expect((s.ext as any)?.profile?.reputation, s.id).toBeTruthy();
  });
});
