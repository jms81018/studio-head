/** Checks on scenarios: is each change possible, and do two scenarios agree? Pure content checks, no game needed. */
import type { Film, PlannedFilm, Scenario, WhatIfChange } from '../model/entities';
import type { Database } from '../model/pack';

type FilmTables = Pick<Database, 'films' | 'planned_films' | 'film_ideas'>;
/** The film a change is about, wherever it stands. */
export const filmOf = (db: FilmTables, id: string): Film | PlannedFilm | undefined => db.films[id] ?? db.planned_films[id] ?? db.film_ideas[id];

type PartChange = Extract<WhatIfChange, { do: 'cast' | 'crew' }>;
/** Which credit a cast or crew change replaces. Undefined: the film has no such part. */
export function creditFor<C extends { personId?: string; role: string; name?: string }>(credits: readonly C[], c: PartChange): C | undefined {
  if (c.do === 'crew') return credits.find((x) => x.role === 'director');
  if (c.replaces) return credits.find((x) => x.role !== 'director' && (x.personId === c.replaces || x.name === c.replaces));
  return credits.find((x) => x.role === c.part) ?? (c.part === 'lead' ? credits.find((x) => x.role === 'voice') : undefined);
}

export interface ScenarioProblem { severity: 'error' | 'warning'; message: string }

export function scenarioProblems(db: Database, s: Scenario): ScenarioProblem[] {
  const out: ScenarioProblem[] = [];
  const say = (n: number, message: string, severity: ScenarioProblem['severity'] = 'error') => out.push({ severity, message: `change ${n + 1}: ${message}` });
  const made = new Set(s.changes.flatMap((c) => (c.do === 'project' && c.to === 'make' ? [c.film] : [])));
  s.changes.forEach((c, n) => {
    if (c.do === 'owner') {
      const p = db.properties[c.property];
      if (!p) return say(n, `unknown property "${c.property}"`);
      if (!db.studios[c.to] && !db.rights_holders[c.to]) return say(n, `"${c.to}" is neither a studio nor a rights holder`);
      if (p.holderId === c.to) say(n, 'they already own it; this does nothing', 'warning');
      return;
    }
    const film = filmOf(db, c.film);
    if (!film) return say(n, `unknown film "${c.film}"`);
    const idea = !!db.film_ideas[c.film];
    if (idea && !made.has(c.film)) say(n, `"${film.title}" is only an idea; this does nothing unless the scenario also makes it`, 'warning');
    if (c.do !== 'project') {
      const p = c.do === 'crew' ? db.directors[c.person] : db.actors[c.person];
      if (!p) return say(n, `unknown ${c.do === 'crew' ? 'director' : 'actor'} "${c.person}"`);
      const credit = creditFor(film.credits as PlannedFilm['credits'], c);
      if (!credit) return say(n, `"${film.title}" lists no ${c.do === 'crew' ? 'director' : c.replaces ? `part for "${c.replaces}"` : c.part}`);
      if (credit.personId === c.person) say(n, 'they already have the job; this does nothing', 'warning');
      if (film.year < p.birthYear) say(n, `"${c.person}" was not born yet in ${film.year}`);
      else if (film.year < p.debutYear) say(n, `"${c.person}" starts working in ${p.debutYear}, after "${film.title}" (${film.year})`, 'warning');
      return;
    }
    const finished = !!db.films[c.film];
    if (c.to === 'make' && !idea) say(n, `"${film.title}" is happening anyway; "make" is for films in film_ideas.json`, 'warning');
    if (c.to === 'studio' && !c.studio) say(n, 'says "studio" but names none');
    if (c.studio && !db.studios[c.studio]) say(n, `unknown studio "${c.studio}"`);
    if (c.to === 'move' && c.year === undefined && c.week === undefined) say(n, 'says "move" but gives no year or week');
    if (finished && (c.to === 'move' || c.to === 'studio')) say(n, `"${film.title}" is already finished; it can be recast, given another director or cancelled`);
    if (finished && c.to === 'cancel' && Object.values(db.films).some((f) => f.links.some((l) => l.filmId === c.film))) say(n, `other films follow "${film.title}"; they stay`, 'warning');
  });
  for (const x of selfClashes(db, s)) out.push({ severity: 'error', message: x });
  return out;
}

/** What a change decides, and to what: two changes that decide the same thing differently clash. */
const decides = (db: FilmTables, c: Exclude<WhatIfChange, { do: 'owner' }>): [string, string][] => {
  // By whose part it was, so "the lead" and "whoever Jane played" are seen as the same part when they are.
  if (c.do === 'cast') { const x = creditFor(filmOf(db, c.film)?.credits as PlannedFilm['credits'] ?? [], c); return [[`${c.film}|${x?.personId ?? x?.name ?? c.part}`, c.person]]; }
  if (c.do === 'crew') return [[`${c.film}|director`, c.person]];
  const out: [string, string][] = [];
  if (c.studio) out.push([`${c.film}|studio`, c.studio]);
  if (c.year !== undefined || c.week !== undefined) out.push([`${c.film}|date`, `${c.year ?? ''}/${c.week ?? ''}`]);
  return out;
};

function changesClash(db: FilmTables, a: WhatIfChange, b: WhatIfChange): 'differ' | 'cancelled' | undefined {
  if (a.do === 'owner' || b.do === 'owner') return a.do === 'owner' && b.do === 'owner' && a.property === b.property && a.to !== b.to ? 'differ' : undefined;
  if (a.film !== b.film) return undefined;
  const off = (c: WhatIfChange) => c.do === 'project' && c.to === 'cancel';
  if (off(a) !== off(b)) return 'cancelled';
  const mine = new Map(decides(db, a));
  return decides(db, b).some(([k, v]) => mine.has(k) && mine.get(k) !== v) ? 'differ' : undefined;
}

function selfClashes(db: FilmTables, s: Scenario): string[] {
  const out: string[] = [];
  s.changes.forEach((a, i) => s.changes.slice(i + 1).forEach((b, j) => {
    if (changesClash(db, a, b)) out.push(`changes ${i + 1} and ${i + j + 2} contradict each other`);
  }));
  return out;
}

export interface ScenarioClash { a: string; b: string; film: string; why: string }

/** Every pair of these scenarios that can't both be true, one line per film. */
export function scenarioClashes(db: Database, scenarios: readonly Scenario[]): ScenarioClash[] {
  const out: ScenarioClash[] = [];
  scenarios.forEach((a, i) => scenarios.slice(i + 1).forEach((b) => {
    const films = new Set<string>();
    for (const x of a.changes) for (const y of b.changes) {
      const kind = changesClash(db, x, y);
      if (kind && x.do === 'owner') {
        if (!films.has(x.property)) out.push({ a: a.id, b: b.id, film: x.property, why: `each gives ‘${db.properties[x.property]?.name ?? x.property}’ to someone else` });
        films.add(x.property);
      }
      if (!kind || x.do === 'owner' || films.has(x.film)) continue;
      films.add(x.film);
      const title = filmOf(db, x.film)?.title ?? x.film;
      out.push({ a: a.id, b: b.id, film: x.film, why: kind === 'cancelled' ? `one says ‘${title}’ is never made, the other changes it` : `both change ‘${title}’, in different ways` });
    }
  }));
  return out;
}
