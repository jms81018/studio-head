import { animated, type Fame, type CareerCredit } from './fame';
import type { SourcePerson } from './sources';

export interface Candidate {
  id: string;
  person: SourcePerson;
  fame: Fame;
  /** Fame four years later, from films released after the start: used only to spot people about to break out. */
  later: number;
  why: 'always include' | 'known name' | 'about to break out';
}
export interface Selection { chosen: Candidate[]; missed: Candidate[]; refused: Refused[] }
/** Asked for by name but not able to work when the game opens. `arrives`: the year they can (second batch). */
export interface Refused { name: string; why: string; arrives?: number }

/** Why someone can't be in the game, or nothing. Adults only, alive when the game opens, and working. */
export function barred(p: SourcePerson, startYear: number): string | undefined {
  if (!p.born) return 'no birth date in the source';
  if (Number(p.born.slice(0, 4)) > startYear - 19) return 'under 18 at some point in the first year, or no more than 18';
  if (p.died && p.died < `${startYear}-01-01`) return 'died before the game opens';
  return undefined;
}

/** The year they can start: their first film from the start on, and never before the January after they turn 18. */
function arrival(p: SourcePerson, list: readonly CareerCredit[], startYear: number): { arrives?: number } {
  if (!p.born || p.died) return {};
  const years = list.map((c) => c.film.year);
  const next = years.some((y) => y < startYear) ? startYear : Math.min(...years);
  return Number.isFinite(next) ? { arrives: Math.max(next, Number(p.born.slice(0, 4)) + 19) } : {};
}

/**
 * Who makes the cut. Everyone on the always-include list, then the most famous as of the start, then a share of places
 * kept for people whose careers took off in the next few years.
 */
export function select(
  credits: Map<string, CareerCredit[]>, people: ReadonlyMap<string, SourcePerson>, now: Map<string, Fame>, later: Map<string, Fame>,
  o: { count: number; rising: number; startYear: number; always: ReadonlySet<string>; exclude?: ReadonlySet<string>; activeSince: number; minBilled: number; /** A cartoon counts as recent work (for directors, not for voice parts). */ voices?: boolean },
): Selection {
  const refused: Selection['refused'] = [];
  const pool: Candidate[] = [];
  /** Too few billed films to be a known name yet, but they can still be a rising one. */
  const newer: Candidate[] = [];
  const fresh = new Set<string>();
  for (const [id, person] of people) {
    const list = credits.get(id);
    if (!list || o.exclude?.has(id)) continue;
    const always = o.always.has(id);
    const why = barred(person, o.startYear);
    if (why) { if (always) refused.push({ name: person.name, why, ...arrival(person, list, o.startYear) }); continue; }
    const before = list.filter((c) => c.film.year < o.startYear);
    if (!before.length) { if (always) refused.push({ name: person.name, why: 'no film in the source before the game opens', ...arrival(person, list, o.startYear) }); continue; }
    const recent = before.filter((c) => c.film.year >= o.activeSince && (o.voices || !animated(c.film)));
    if (!always && !recent.length) continue;
    const c: Candidate = { id, person, fame: now.get(id)!, later: later.get(id)?.score ?? 0, why: always ? 'always include' : 'known name' };
    // Their career in films people saw, not a student short.
    if (o.startYear - Math.min(...before.map((x) => x.film.year)) <= 14 || o.startYear - Number(person.born!.slice(0, 4)) <= 32) fresh.add(id);
    // A small unbilled part keeps a rising name in the running, but doesn't make anyone a working star.
    if (!always && (before.filter((x) => x.weight > 0.1).length < o.minBilled || !recent.some((c) => c.weight > 0.1))) { newer.push(c); continue; }
    pool.push(c);
  }
  const score = (c: Candidate) => c.fame.score;
  pool.sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id));
  const chosen = pool.filter((c) => c.why === 'always include');
  const known = pool.filter((c) => c.why === 'known name');
  chosen.push(...known.splice(0, Math.max(0, o.count - o.rising - chosen.length)));
  // Rising: biggest gain in the four years after the start, young or new enough for it to be a breakthrough.
  const gain = (c: Candidate) => c.later - c.fame.score;
  const rising = [...known, ...newer].filter((c) => fresh.has(c.id))
    .sort((a, b) => gain(b) - gain(a) || a.id.localeCompare(b.id)).slice(0, Math.max(0, o.count - chosen.length));
  for (const c of rising) chosen.push({ ...c, why: 'about to break out' });
  const have = new Set(chosen.map((c) => c.id));
  // Places no rising name could fill go to the next most famous.
  for (const c of known) if (chosen.length < o.count && !have.has(c.id)) { chosen.push(c); have.add(c.id); }
  return { chosen, missed: known.filter((c) => !have.has(c.id)).slice(0, 80), refused };
}
