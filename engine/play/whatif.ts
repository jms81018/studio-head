/**
 * What If (docs/proposals/what-if.md): decisions that go differently. A scenario's changes are worked out once, when the game
 * starts, and kept in the save as whole film records laid over the pack's. Every other rule then plays on from them without
 * knowing. The log keeps one line per difference, whoever caused it.
 */
import { billedAs } from '../model/entities';
import { creditFor, scenarioClashes } from '../content/scenarios';
import type { Film, PlannedCredit, PlannedFilm, Scenario, WhatIfChange } from '../model/entities';
import type { CastSlot } from '../model/production';
import type { GameDate, StatChange } from '../model/world';
import type { WhatIf } from '../save/save';
import { rollFinished } from '../sim/background';
import type { SimContext } from '../sim/quality';
import { drawChanges } from '../sim/results';
import { absWeek } from '../ai/bots';
import { startWeek } from '../world/universe';
import type { FilmChoices } from './desk';
import { ownerName } from './owners';
import type { Decision, PlaySave } from './state';

const nameOf = (ctx: SimContext, id: string) => { const p = ctx.db.actors[id] ?? ctx.db.directors[id]; return p ? billedAs(p.name) : id; };
const creditName = (ctx: SimContext, c: { personId?: string; name?: string } | undefined) => (c?.personId && (ctx.db.actors[c.personId] ?? ctx.db.directors[c.personId]) ? nameOf(ctx, c.personId) : c?.name);
const studioName = (ctx: SimContext, id: string) => ctx.db.studios[id]?.shortName ?? ctx.db.studios[id]?.name ?? id;
const monthYear = (d: { year: number; week: number }) => `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][Math.min(11, Math.floor(((d.week - 1) * 12) / 52))]} ${d.year}`;

/** One decision as a sentence, never mentioning any world but this one. */
export function decisionLine(d: Decision): string {
  const t = `‘${d.title}’`;
  switch (d.do) {
    case 'cast': return `${d.now} ${d.was ? `takes the part ${d.was} was up for` : 'joins the cast'} in ${t}.`;
    case 'crew': return `${d.now} directs ${t}${d.was ? ` instead of ${d.was}` : ''}.`;
    case 'cancel': return d.by === 'you' ? `We shelved ${t}.` : `${t} isn't happening.`;
    case 'pass': return `We passed on ${t}${d.now ? `, and ${d.now} is making it` : '. Nobody made it'}.`;
    case 'move': return `${t} opens in ${d.now}${d.was ? ` instead of ${d.was}` : ''}.`;
    case 'studio': return `${d.now} makes ${t}${d.was ? ` instead of ${d.was}` : ''}.`;
    case 'show': return `${t} becomes a show${d.now ? `, for ${d.now}` : ''}.`;
    case 'owner': return `${t} belongs to ${d.now}${d.was ? `, not ${d.was}` : ''}.`;
    case 'universe': return `${d.title} ${d.now}.`;
    case 'make': return `${t} gets made${d.now ? `, for ${d.now}` : ''}.`;
  }
}

export const logDecisions = (play: PlaySave, more: Decision[]): void => { if (more.length) play.decisions = [...(play.decisions ?? []), ...more]; };

/** Why these scenarios can't start a game together, in this year (empty = they can). */
export function scenarioIssues(ctx: SimContext, ids: readonly string[]): string[] {
  const picked = ids.flatMap((id) => ctx.db.scenarios[id] ?? []);
  const name = (id: string) => ctx.db.scenarios[id]?.name ?? id;
  return scenarioClashes(ctx.db, picked).map((c) => `“${name(c.a)}” and “${name(c.b)}” clash: ${c.why}.`);
}

const planOf = (f: Film): PlannedFilm => ({
  id: f.id, title: f.title, studioId: f.studioId, year: f.year, week: f.week ?? 26, genre: f.genre, rating: f.rating, budget: f.budget, partners: [],
  credits: f.credits.map((c) => ({ personId: c.personId, name: c.personId, role: c.role })),
});

/** Fame a finished film gave each of its people, by today's rules for a rival's film. */
function fameOf(ctx: SimContext, f: Film, at: GameDate): Map<string, number> {
  if (f.budget <= 0) return new Map();
  const roi = ((f.gross.domestic + f.gross.international) / f.budget) * (ctx.cfg.results.rivalCareers?.roiPerGross ?? 1);
  const cast = f.credits.filter((c) => ctx.db.actors[c.personId]).map((c) => ({ personId: c.personId, role: c.role }) as CastSlot);
  return new Map(drawChanges(ctx, cast, [], roi, at, f.id, f.title).map((c) => [c.personId, c.delta]));
}

export interface AppliedScenarios { whatIf: WhatIf; fame: StatChange[]; log: Decision[]; owners?: Record<string, string> }

/** Work out what the picked scenarios change. Undefined when none is picked (or none exists): the game is then untouched. */
export function applyScenarios(ctx: SimContext, ids: readonly string[], startYear: number, saveSeed: string): AppliedScenarios | undefined {
  const picked = ids.flatMap((id): Scenario[] => (ctx.db.scenarios[id] ? [ctx.db.scenarios[id]!] : []));
  if (!picked.length) return undefined;
  const problems = scenarioIssues(ctx, ids);
  if (problems.length) throw new Error(problems.join(' '));
  const at = { year: startYear, week: startWeek(ctx) };
  const week = absWeek(at);
  const whatIf: WhatIf = { scenarios: picked.map((s) => ({ id: s.id, name: s.name })), planned: {}, films: {} };
  const log: Decision[] = [];
  const reroll = new Set<string>();
  // Films brought to life first, so other changes can shape them.
  const first = (c: WhatIfChange) => (c.do === 'project' && c.to === 'make' ? 0 : 1);
  const changes = picked.flatMap((s) => s.changes.map((c) => ({ c, s }))).sort((a, b) => first(a.c) - first(b.c));
  const owners: Record<string, string> = {};
  for (const { c, s } of changes) {
    if (c.do === 'owner') {
      const p = ctx.db.properties[c.property];
      if (!p || p.holderId === c.to) continue;
      owners[p.id] = c.to;
      log.push({ week, by: 'scenario', do: 'owner', filmId: '', title: p.name, was: ownerName(ctx.db, p.holderId), now: ownerName(ctx.db, c.to), scenario: s.id });
      continue;
    }
    const note = (d: Pick<Decision, 'do' | 'title'> & Partial<Decision>) => log.push({ week, by: 'scenario', filmId: c.film, scenario: s.id, ...d });
    const film = c.film in whatIf.films ? whatIf.films[c.film] : ctx.db.films[c.film];
    if (film) {
      if (c.do === 'project') {
        if (c.to === 'cancel') { whatIf.films[c.film] = null; note({ do: 'cancel', title: film.title }); }
        continue;
      }
      const credit = creditFor(film.credits, c);
      if (!credit || credit.personId === c.person) continue;
      const credits = film.credits.filter((x) => x === credit || x.personId !== c.person).map((x) => (x === credit ? { ...x, personId: c.person } : x));
      whatIf.films[c.film] = { ...film, credits };
      if (c.do === 'crew' || credit.role === 'lead' || credit.role === 'voice') reroll.add(c.film);
      note({ do: c.do, title: film.title, was: nameOf(ctx, credit.personId), now: nameOf(ctx, c.person) });
      continue;
    }
    const make = c.do === 'project' && c.to === 'make';
    const plan = c.film in whatIf.planned ? whatIf.planned[c.film] : ctx.db.planned_films[c.film] ?? (make ? ctx.db.film_ideas[c.film] : undefined);
    if (!plan) continue;
    if (c.do === 'project') {
      if (c.to === 'cancel') { whatIf.planned[c.film] = null; note({ do: 'cancel', title: plan.title }); continue; }
      const next = { ...plan, year: c.year ?? plan.year, week: c.week ?? plan.week, studioId: c.studio ?? plan.studioId };
      whatIf.planned[c.film] = next;
      if (make) note({ do: 'make', title: plan.title, now: monthYear(next) });
      else {
        if (next.year !== plan.year || next.week !== plan.week) note({ do: 'move', title: plan.title, was: monthYear(plan), now: monthYear(next) });
        if (next.studioId !== plan.studioId) note({ do: 'studio', title: plan.title, was: studioName(ctx, plan.studioId), now: studioName(ctx, next.studioId) });
      }
      continue;
    }
    const credit = creditFor(plan.credits, c);
    if (!credit || credit.personId === c.person) continue;
    whatIf.planned[c.film] = { ...plan, credits: plan.credits.filter((x) => x === credit || x.personId !== c.person).map((x): PlannedCredit => (x === credit ? { personId: c.person, name: nameOf(ctx, c.person), role: x.role } : x)) };
    note({ do: c.do, title: plan.title, was: creditName(ctx, credit), now: nameOf(ctx, c.person) });
  }
  // Finished films: a new lead or director means new results; fame moves by the difference for everyone on it, before or after.
  const fame: StatChange[] = [];
  for (const [id, now] of Object.entries(whatIf.films)) {
    const was = ctx.db.films[id]!;
    let film = now;
    if (film && reroll.has(id)) {
      const r = rollFinished(ctx, `${saveSeed}:whatif`, planOf(film));
      whatIf.films[id] = film = { ...film, opening: r.opening, gross: { domestic: r.domestic, international: r.international }, criticScore: r.criticScore, audienceScore: r.audienceScore };
    }
    const before = fameOf(ctx, was, at);
    const after = film ? fameOf(ctx, film, at) : new Map<string, number>();
    for (const personId of new Set([...before.keys(), ...after.keys()])) {
      const delta = (after.get(personId) ?? 0) - (before.get(personId) ?? 0);
      if (delta) fame.push({ personId, date: at, stat: 'draw', delta, kind: 'fame', reason: film && film.credits.some((x) => x.personId === personId) ? `how ${was.title} turned out` : film ? `${was.title} went ahead without them` : `${was.title} was never made`, sourceId: id });
    }
  }
  return log.length ? { whatIf, fame, log, ...(Object.keys(owners).length ? { owners } : {}) } : undefined;
}

/** How the player's version of a planned film differs from the plan, at greenlight. */
export function playedDifferently(ctx: SimContext, c: Pick<FilmChoices, 'pitch' | 'directorId' | 'cast' | 'release'>, now: GameDate): Decision[] {
  const plan = c.pitch.script.planId ? ctx.db.planned_films[c.pitch.script.planId] : undefined;
  if (!plan) return [];
  const d = { week: absWeek(now), by: 'you' as const, filmId: plan.id, title: c.pitch.script.title };
  const out: Decision[] = [];
  const director = creditName(ctx, plan.credits.find((x) => x.role === 'director'));
  if (director && director !== nameOf(ctx, c.directorId)) out.push({ ...d, do: 'crew', was: director, now: nameOf(ctx, c.directorId) });
  const lead = creditName(ctx, plan.credits.find((x) => x.role === 'lead' || x.role === 'voice'));
  const mine = c.cast.find((x) => x.role === 'lead' || x.role === 'voice');
  if (lead && mine && lead !== nameOf(ctx, mine.personId)) out.push({ ...d, do: 'cast', was: lead, now: nameOf(ctx, mine.personId) });
  if (Math.abs(absWeek(c.release) - absWeek(plan)) > 4) out.push({ ...d, do: 'move', was: monthYear(plan), now: monthYear(c.release) });
  return out;
}
