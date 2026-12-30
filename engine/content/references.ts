import type { Database } from '../model/pack';
import { scenarioProblems } from './scenarios';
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
  for (const x of Object.values(db.executives)) {
    if (x.debutYear < x.birthYear + 16) err(x.id, `debutYear ${x.debutYear} is before age 16`);
    if (x.retireYear && x.retireYear < x.debutYear) err(x.id, 'retireYear is before debutYear');
    for (const g of Object.keys(x.genres)) genre(x.id, g, 'genres');
    for (const j of x.jobs) {
      if (!db.studios[j.studioId]) err(x.id, `job: unknown studio "${j.studioId}"`);
      if (j.to && j.to < j.from) err(x.id, `job at ${j.studioId}: ends before it starts`);
    }
  }
  for (const f of Object.values(db.films)) for (const id of f.producers ?? []) {
    const x = db.executives[id];
    if (!x) err(f.id, `unknown producer "${id}"`);
    else if (f.year < x.debutYear) err(f.id, `producer: ${id} works in ${f.year}, before their debut (${x.debutYear})`, 'warning');
  }
  for (const a of Object.values(db.past_awards)) {
    const b = db.awards[a.awardId];
    if (!b) err(a.id, `unknown award "${a.awardId}"`);
    else if (!b.categories.some((c) => c.id === a.category)) err(a.id, `unknown category "${a.category}"`);
    if (a.filmId && !db.films[a.filmId]) err(a.id, `unknown film "${a.filmId}"`);
    if (a.personId && !db.actors[a.personId] && !db.directors[a.personId]) err(a.id, `unknown person "${a.personId}"`);
    if (!a.filmId && !a.film) err(a.id, 'needs filmId, or film with its title');
  }
  for (const s of Object.values(db.studios)) {
    for (const g of Object.keys(s.genreSpecialties)) genre(s.id, g, 'genreSpecialties');
  }
  for (const f of Object.values(db.franchises)) {
    if (!db.studios[f.ownerStudioId]) err(f.id, `unknown owner studio "${f.ownerStudioId}"`);
    genre(f.id, f.genre, 'genre');
  }
  for (const f of Object.values(db.franchises)) {
    if (f.propertyId && !db.properties[f.propertyId]) err(f.id, `unknown property "${f.propertyId}"`);
    if (f.universeId && !db.universes[f.universeId]) err(f.id, `unknown universe "${f.universeId}"`);
  }
  for (const c of Object.values(db.characters)) {
    if (c.franchiseId && !db.franchises[c.franchiseId]) err(c.id, `unknown franchise "${c.franchiseId}"`);
    if (c.propertyId && !db.properties[c.propertyId]) err(c.id, `unknown property "${c.propertyId}"`);
    if (c.playingAge && c.playingAge.min > c.playingAge.max) err(c.id, `playingAge min ${c.playingAge.min} is above max ${c.playingAge.max}`);
    for (const x of c.playedBy) if (!db.films[x.filmId]) err(c.id, `playedBy: unknown film "${x.filmId}"`);
    for (const a of c.fanCasts ?? []) if (!db.actors[a]) err(c.id, `fanCasts: unknown actor "${a}"`);
    for (const r of c.startState.relationships) {
      if (!db.characters[r.characterId]) err(c.id, `relationship: unknown character "${r.characterId}"`);
    }
  }

  // Source material (step 7 groundwork: checked now so packs are right before version 1.1 reads them).
  const ownerOk = (id: string) => !!(db.studios[id] || db.rights_holders[id]);
  const facts = (owner: string, list: { subject: string; continuity?: string }[], continuities?: Set<string>) => {
    for (const f of list) {
      if (!db.characters[f.subject] && !db.properties[f.subject] && !db.franchises[f.subject] && !db.actors[f.subject] && !db.studios[f.subject]) {
        err(owner, `fact: unknown subject "${f.subject}"`, 'warning');
      }
      if (continuities && f.continuity && !continuities.has(f.continuity)) err(owner, `fact: unknown continuity "${f.continuity}"`);
    }
  };
  for (const p of Object.values(db.properties)) {
    if (!ownerOk(p.holderId)) err(p.id, `holder "${p.holderId}" is neither a rights holder nor a studio`);
    for (const g of Object.keys(p.genres)) genre(p.id, g, 'genres');
    for (const c of p.characters) if (!db.characters[c]) err(p.id, `unknown character "${c}"`);
    for (const a of p.arcs) if (!db.arcs[a]) err(p.id, `unknown arc "${a}"`);
    if (p.sourceFilmId && !db.films[p.sourceFilmId]) err(p.id, `unknown source film "${p.sourceFilmId}"`);
    if (p.kind === 'film' && !p.sourceFilmId) err(p.id, 'a film property (a remake source) needs sourceFilmId', 'warning');
    const ids = new Set<string>();
    for (const e of p.iconic) {
      if (ids.has(e.id)) err(p.id, `iconic: "${e.id}" listed twice`);
      ids.add(e.id);
    }
    for (const r of p.startingRights) {
      if (!db.studios[r.studioId]) err(p.id, `startingRights: unknown studio "${r.studioId}"`);
      if (r.until !== undefined && r.until < r.from) err(p.id, `startingRights: until ${r.until} is before from ${r.from}`);
    }
  }
  for (const r of Object.values(db.rights)) {
    if (!db.properties[r.propertyId]) err(r.id, `unknown property "${r.propertyId}"`);
    if (!db.studios[r.studioId]) err(r.id, `unknown studio "${r.studioId}"`);
    for (const c of r.characters) if (!db.characters[c]) err(r.id, `unknown character "${c}"`);
    if (r.until !== undefined && r.until < r.from) err(r.id, `until ${r.until} is before from ${r.from}`);
  }
  for (const a of Object.values(db.arcs)) {
    if (!db.properties[a.propertyId]) err(a.id, `unknown property "${a.propertyId}"`);
    for (const c of a.characters) if (!db.characters[c]) err(a.id, `unknown character "${c}"`);
    for (const b of a.beats) if (!db.story_beats[b]) err(a.id, `unknown story beat "${b}"`);
  }
  for (const u of Object.values(db.universes)) {
    if (!ownerOk(u.ownerId)) err(u.id, `owner "${u.ownerId}" is neither a studio nor a rights holder`);
    for (const p of u.properties) if (!db.properties[p]) err(u.id, `unknown property "${p}"`);
    for (const f of u.franchises) if (!db.franchises[f]) err(u.id, `unknown franchise "${f}"`);
    const cont = new Set(u.continuities.map((c) => c.id));
    facts(u.id, u.facts, cont);
    for (const f of u.facts) if (f.filmId && !db.films[f.filmId]) err(u.id, `fact: unknown film "${f.filmId}"`);
  }
  for (const c of Object.values(db.critics)) {
    for (const g of Object.keys(c.genreBias)) genre(c.id, g, 'genreBias');
    for (const b of [...(c.loves ?? []), ...(c.hates ?? [])]) if (!db.story_beats[b]) err(c.id, `loves/hates: unknown story beat "${b}"`);
  }
  for (const b of Object.values(db.story_beats)) {
    for (const g of b.genres ?? []) genre(b.id, g, 'genres');
    for (const g of b.home) genre(b.id, g, 'home');
    const kinds = new Set(Object.values(db.story_kinds).map((k) => k.key));
    for (const k of b.kinds) if (!kinds.has(k)) err(b.id, `unknown story kind "${k}"`);
    const roles = new Set(b.roles.map((r) => r.key));
    for (const w of b.ways) for (const m of w.matchAll(/\{(\w+)\}/g)) if (!roles.has(m[1]!)) err(b.id, `ways: "{${m[1]}}" is not one of its roles`);
    for (const k of [...b.dies, ...b.returns]) if (!roles.has(k)) err(b.id, `dies/returns: "${k}" is not one of its roles`);
    for (const k of [...b.fights, ...b.needs]) if (!db.story_beats[k]) err(b.id, `fights/needs: unknown story beat "${k}"`);
    if (b.category === 'romance' && b.roles.some((r) => !r.adult)) err(b.id, 'romance: every role must be "adult": true');
  }
  for (const c of Object.values(db.story_combos)) for (const b of c.beats) if (!db.story_beats[b]) err(c.id, `unknown story beat "${b}"`);
  for (const k of Object.values(db.story_kinds)) for (const g of k.genres) genre(k.id, g, 'genres');
  for (const s of Object.values(db.studios)) if (s.producer?.releasedBy && !db.studios[s.producer.releasedBy]) err(s.id, `unknown releasing studio "${s.producer.releasedBy}"`);
  for (const b of Object.values(db.awards)) {
    for (const g of Object.keys(b.tastes)) genre(b.id, g, 'tastes');
    for (const c of b.categories) if (c.genre) genre(b.id, c.genre, `categories.${c.id}`);
    if (new Set(b.categories.map((c) => c.id)).size !== b.categories.length) err(b.id, 'categories: two share an id');
  }
  for (const f of Object.values(db.festivals)) for (const g of Object.keys(f.tastes)) genre(f.id, g, 'tastes');
  for (const s of Object.values(db.shows)) {
    if (!db.networks[s.networkId]) err(s.id, `unknown network "${s.networkId}"`);
    if (s.studioId && !db.studios[s.studioId]) err(s.id, `unknown studio "${s.studioId}"`);
    genre(s.id, s.genre, 'genre');
    for (const c of s.cast) if (c.personId && !db.actors[c.personId]) err(s.id, `cast: unknown actor "${c.personId}" (leave personId out for someone who isn't in the people files)`);
  }
  for (const film of [...Object.values(db.planned_films), ...Object.values(db.film_ideas)]) {
    if (!db.studios[film.studioId]) err(film.id, `unknown studio "${film.studioId}"`);
    genre(film.id, film.genre, 'genre');
    if (db.films[film.id]) err(film.id, 'is both a finished film and a planned one');
    if (db.planned_films[film.id] && db.film_ideas[film.id]) err(film.id, 'is both a planned film and only an idea');
    if (film.propertyId && !db.properties[film.propertyId]) err(film.id, `unknown property "${film.propertyId}"`);
    for (const c of film.credits) if (c.characterId && !db.characters[c.characterId]) err(film.id, `credit: unknown character "${c.characterId}"`);
    for (const p of film.partners) if (/^[a-z0-9_-]+:/.test(p) && !db.studios[p]) err(film.id, `unknown partner "${p}"`);
    for (const c of film.credits) {
      if (c.personId && !(c.role === 'director' ? db.directors[c.personId] : db.actors[c.personId])) err(film.id, `credit: unknown ${c.role === 'director' ? 'director' : 'actor'} "${c.personId}" (leave personId out for someone who isn't in the people files)`);
    }
  }
  for (const x of Object.values(db.scenarios)) for (const p of scenarioProblems(db, x)) err(x.id, p.message, p.severity);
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
    if (film.propertyId && !db.properties[film.propertyId]) err(film.id, `unknown property "${film.propertyId}"`);
    const universe = film.universeId ? db.universes[film.universeId] : undefined;
    if (film.universeId && !universe) err(film.id, `unknown universe "${film.universeId}"`);
    if (film.continuity && universe && !universe.continuities.some((c) => c.id === film.continuity)) err(film.id, `unknown continuity "${film.continuity}" in ${universe.id}`);
    for (const a of film.arcIds) if (!db.arcs[a]) err(film.id, `unknown arc "${a}"`);
    for (const l of film.links) {
      const other = db.films[l.filmId];
      if (!other) err(film.id, `${l.kind}: unknown film "${l.filmId}"`);
      else if ((l.kind === 'sequel_of' || l.kind === 'remake_of' || l.kind === 'reboot_of') && other.year > film.year) err(film.id, `${l.kind} "${l.filmId}", which comes out later (${other.year})`);
    }
    for (const s of film.setups) if (s.target && !db.characters[s.target] && !db.arcs[s.target] && !db.properties[s.target] && !db.franchises[s.target]) err(film.id, `setup ${s.id}: unknown target "${s.target}"`, 'warning');
    for (const ref of film.paysOff) {
      const [fid, sid] = ref.split('#') as [string, string];
      const src = db.films[fid];
      if (!src) err(film.id, `paysOff: unknown film "${fid}"`);
      else if (!src.setups.some((x) => x.id === sid)) err(film.id, `paysOff: "${fid}" has no setup "${sid}"`);
    }
    facts(film.id, film.facts, universe ? new Set(universe.continuities.map((c) => c.id)) : undefined);
  }
  return out;
}
