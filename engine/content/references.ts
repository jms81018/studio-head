import type { Database } from '../model/pack';
import type { LoadIssue } from './loader';

/**
 * Check links between records after all packs are merged.
 * Broken links are reported, never thrown: the engine must tolerate them
 * (e.g. a mod removed an actor who appears in a base film's credits).
 */
export function validateReferences(db: Database): LoadIssue[] {
  const out: LoadIssue[] = [];
  const err = (id: string, message: string, severity: LoadIssue['severity'] = 'error') =>
    out.push({ severity, path: id, message });

  const genre = (owner: string, g: string, what: string) => {
    if (!db.genres[g]) err(owner, `${what}: unknown genre "${g}"`);
  };

  for (const a of Object.values(db.actors)) {
    if (a.debutYear < a.birthYear + 5) err(a.id, `debutYear ${a.debutYear} is before age 5`);
    for (const g of Object.keys(a.genres)) genre(a.id, g, 'genres');
  }
  for (const d of Object.values(db.directors)) {
    if (d.debutYear < d.birthYear + 14) err(d.id, `debutYear ${d.debutYear} is before age 14`);
    for (const g of Object.keys(d.genres)) genre(d.id, g, 'genres');
  }
  for (const s of Object.values(db.studios)) {
    for (const g of Object.keys(s.genreSpecialties)) genre(s.id, g, 'genreSpecialties');
  }
  for (const f of Object.values(db.franchises)) {
    if (!db.studios[f.ownerStudioId]) err(f.id, `unknown owner studio "${f.ownerStudioId}"`);
    genre(f.id, f.genre, 'genre');
  }
  for (const c of Object.values(db.characters)) {
    if (c.franchiseId && !db.franchises[c.franchiseId]) err(c.id, `unknown franchise "${c.franchiseId}"`);
  }
  for (const c of Object.values(db.critics)) {
    for (const g of Object.keys(c.genreBias)) genre(c.id, g, 'genreBias');
  }
  for (const b of Object.values(db.story_beats)) {
    for (const g of b.genres ?? []) genre(b.id, g, 'genres');
  }
  for (const film of Object.values(db.films)) {
    if (!db.studios[film.studioId]) err(film.id, `unknown studio "${film.studioId}"`);
    genre(film.id, film.genre, 'genre');
    if (film.franchiseId && !db.franchises[film.franchiseId]) err(film.id, `unknown franchise "${film.franchiseId}"`);
    for (const c of film.credits) {
      const person = c.role === 'director' ? db.directors[c.personId] : db.actors[c.personId];
      if (!person) {
        err(film.id, `credit: unknown ${c.role === 'director' ? 'director' : 'actor'} "${c.personId}"`);
        continue;
      }
      if (film.year < person.birthYear) err(film.id, `credit: ${c.personId} was not born yet in ${film.year}`);
      else if (film.year < person.debutYear) err(film.id, `credit: ${c.personId} appears in ${film.year}, before their debut (${person.debutYear})`, 'warning');
      if (c.characterId && !db.characters[c.characterId]) err(film.id, `credit: unknown character "${c.characterId}"`);
    }
  }
  return out;
}
