/**
 * The player's own planned films (docs/proposals/real-slate.md, step 2). Playing a studio with planned films:
 *
 *   opens soon  → finished or nearly so when the game starts. It is on the slate, with its cast and director, and what is
 *                 still owed on it comes out of the starting cash.
 *   opens later → a project that arrives about a year ahead with a script, director and cast attached. Greenlight it as it
 *                 is, change anything, or pass.
 *
 * How good each script is, and what people who aren't in the people files can do, is rolled in every save.
 */
import type { Actor, Director, PlannedFilm } from '../model/entities';
import type { CastSlot, Script } from '../model/production';
import type { GameDate } from '../model/world';
import { Rng } from '../rng/rng';
import { ageAt, hasDied, isWorking, personStatsAt } from '../sim/aging';
import { finishedBefore } from './passing';
import { ownsPlanned } from '../sim/background';
import { feeScaleOf, impliedScope, scriptParts } from '../sim/parts';
import { coverageGrade, scriptPrice, type Pitch } from '../sim/pitch';
import { budgetNeeded, type SimContext } from '../sim/quality';
import { actorFee, directorFee } from '../sim/salary';
import { clamp } from '../sim/util';
import { absWeek, fromAbsWeek } from '../ai/bots';
import { slotFor } from './casting';
import { characterLock } from './characters';
import { filmCap, plannedWeeks, scheduleFor } from './schedule';
import type { PlaySave, StudioProject } from './state';

const settings = (ctx: SimContext) => ctx.cfg.boxOffice.plannedFilms;
const opens = (f: PlannedFilm) => absWeek({ year: f.year, week: f.week });

/** This studio's planned films, soonest first (none unless this save uses planned films). */
export function ownPlanned(ctx: SimContext, play: Pick<PlaySave, 'studioId' | 'planned'>): PlannedFilm[] {
  if (!play.planned) return [];
  return Object.values(ctx.db.planned_films).filter((f) => ownsPlanned(ctx.db, play.studioId, f)).sort((a, b) => opens(a) - opens(b) || a.id.localeCompare(b.id));
}

// ─── People who come with a film ────────────────────────────────────────────

/** One id per name, so someone on two of the studio's films is one person. */
const attachedId = (studioId: string, kind: 'actor' | 'director', name: string) =>
  `${studioId.split(':')[0]}:${kind}.with_${name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'someone'}`;

/**
 * People named on the studio's own planned films who aren't in the people files. They can be kept on those films but never
 * hired for others, so the pool for hire doesn't change. Nothing is known about their abilities, so each save gives them the
 * numbers of an ordinary working person: someone of about their age (and, for a director, used to the genre).
 */
export function attachedPeople(ctx: SimContext, play: PlaySave, films: PlannedFilm[] = ownPlanned(ctx, play)): { actors: Actor[]; directors: Director[] } {
  const year = play.startYear;
  const actors = new Map<string, Actor>();
  const directors = new Map<string, Director>();
  const drawOf = (a: Actor) => personStatsAt(ctx.cfg, a, play.date, ctx.statChanges).stats.draw ?? 0;
  const pool = Object.values(ctx.db.actors).filter((a) => isWorking(ctx.cfg, a, year) && drawOf(a) <= settings(ctx)!.unknownLeadMax);
  const helmers = Object.values(ctx.db.directors).filter((d) => isWorking(ctx.cfg, d, year, 0));
  for (const f of films) {
    for (const c of f.credits) {
      if (c.personId) continue;
      const kind = c.role === 'director' ? 'director' : 'actor';
      const id = attachedId(play.studioId, kind, c.name);
      const known = kind === 'director' ? directors.get(id) : actors.get(id);
      if (known) { known.attachedTo!.push(f.id); continue; }
      const rng = new Rng(`${play.saveSeed}:attached:${id}`);
      const age = c.birthYear ? year - c.birthYear : undefined;
      const near = (p: Actor | Director) => (age === undefined ? 1 : Math.exp(-(((ageAt(p, year) - age) / 8) ** 2)) + 1e-6);
      const words = c.name.trim().split(/\s+/);
      const own = {
        id, name: { first: words[0]!, last: words.slice(1).join(' ') || words[0]!, ...(words.length === 1 ? { billing: words[0]! } : {}) },
        portrait: undefined, bio: '', tags: [], attachedTo: [f.id], ext: { estimated: ['stats', 'career', 'salary', 'genres'] },
      };
      if (kind === 'director') {
        const used = helmers.filter((d) => (d.genres[f.genre] ?? 0) >= 0);
        const like = helmers.length ? rng.weighted(used.length ? used : helmers, near) : undefined;
        if (like) directors.set(id, { ...like, ...own, ...(c.gender ? { gender: c.gender } : {}), ...(c.birthYear ? { birthYear: c.birthYear } : {}) });
      } else {
        const same = pool.filter((a) => !c.gender || a.gender === c.gender);
        const like = pool.length ? rng.weighted(same.length ? same : pool, near) : undefined;
        if (like) actors.set(id, { ...like, ...own, ...(c.gender ? { gender: c.gender } : {}), ...(c.birthYear ? { birthYear: c.birthYear } : {}) });
      }
    }
  }
  return { actors: [...actors.values()], directors: [...directors.values()] };
}

// ─── A planned film as a project ────────────────────────────────────────────

const listed = (names: string[]) => (names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** The script, price, director and cast a planned film comes with. Undefined if nobody can direct or star in it. */
export function projectFor(ctx: SimContext, play: PlaySave, f: PlannedFilm, at: GameDate): StudioProject | undefined {
  const genre = ctx.db.genres[f.genre];
  if (!genre) return undefined;
  const p = ctx.cfg.pitch;
  const rng = new Rng(`${play.saveSeed}:own:${f.id}`);
  const quality = Math.round(clamp(rng.normal(p.qualityMean + settings(ctx)!.own.scriptShift, p.qualitySd), p.qualityMin, p.qualityMax));
  const usual = budgetNeeded(ctx, genre, 1, f.year);
  const scope0 = clamp(Math.exp(rng.normal(0, p.scopeSigma)), p.scopeMin, p.scopeMax);
  const total = f.budget ?? Math.round(usual * scope0);
  const person = (c: PlannedFilm['credits'][number]) => c.personId ?? attachedId(play.studioId, c.role === 'director' ? 'director' : 'actor', c.name);
  const director = f.credits.filter((c) => c.role === 'director').map(person).map((id) => ctx.db.directors[id]).find((d) => d);
  const names = f.credits.filter((c) => c.role !== 'director').slice(0, 3).map((c) => c.name);
  const helm = f.credits.find((c) => c.role === 'director')?.name;
  const script = (scope: number): Script => ({
    id: `plan.${f.id.split(':')[1]}`, planId: f.id, title: f.title, genre: f.genre, quality, scope: Math.round(scope * 100) / 100, ...(f.minutes ? { written: f.minutes } : {}), ...(f.propertyId && ctx.db.properties[f.propertyId]?.people.length ? { world: f.propertyId } : {}),
    logline: `${genre.name}${helm ? ` from ${helm}` : ''}${names.length ? `, with ${listed(names)}` : ''}.${f.series ? ` Part of the series ‘${f.series}’.` : ''}`,
  });
  const castFor = (s: Script): CastSlot[] => {
    const parts = scriptParts(ctx, s).filter((x) => !x.optional);
    const seen = new Set<string>(director ? [director.id] : []);
    const people = f.credits.filter((c) => c.role !== 'director').map(person).filter((id) => ctx.db.actors[id] && (!hasDied(ctx.db.actors[id]!, f.year) || finishedBefore(ctx.db.actors[id]!, absWeek(f))) && !seen.has(id) && !!seen.add(id));
    const plays = new Map(f.credits.flatMap((c) => (c.characterId && c.role !== 'director' && ctx.db.characters[c.characterId] && !characterLock(ctx, play, c.characterId) ? [[person(c), c.characterId] as const] : [])));
    return people.slice(0, parts.length).map((id, i) => { const slot = slotFor(parts[i]!, id), who = plays.get(id); return who ? { ...slot, characterId: who, as: ctx.db.characters[who]!.name } : slot; });
  };
  // A film's reported budget pays for everyone on it, so what is left after the fees goes on screen. Its size is the whole
  // budget's, as for a rival's planned film.
  const first = script(impliedScope(total, usual));
  const cast0 = castFor(first);
  const fees = cast0.reduce((s, c) => s + actorFee(ctx, ctx.db.actors[c.personId]!, c.role, at, feeScaleOf(ctx, ctx.db.actors[c.personId], c.role, cast0.map((x) => x.role), at)), 0)
    + (director ? directorFee(ctx, director, at) : 0);
  const needed = Math.round(Math.max(total * settings(ctx)!.own.minOnScreen, total - fees));
  const s: Script = { ...first, needShare: needed / budgetNeeded(ctx, genre, first.scope, f.year) };
  const pitch: Pitch = { script: s, coverage: coverageGrade(ctx, quality, rng) };
  return {
    pitch, price: scriptPrice(ctx, s, pitch.coverage, at.year), budgetNeeded: needed,
    planId: f.id, release: { year: f.year, week: f.week }, ...(director ? { directorId: director.id } : {}), cast: castFor(s), partners: f.partners, arrived: at,
  };
}

/** The studio's films already made when the game starts. */
export function madeAlready(ctx: SimContext, play: PlaySave): PlannedFilm[] {
  const now = absWeek(play.date);
  return ownPlanned(ctx, play).filter((f) => opens(f) >= now && opens(f) <= now + (settings(ctx)?.own.inheritWeeks ?? 0));
}

/** Films that open soon after the start: the biggest first, up to the studio's limit and a share of its cash. The rest are sold (engine/play/market.ts). */
export function inheritedFilms(ctx: SimContext, play: PlaySave): { project: StudioProject; release: number; greenlit: number }[] {
  const o = settings(ctx)?.own;
  if (!o) return [];
  const now = absWeek(play.date);
  const cap = filmCap(ctx, ctx.db.studios[play.studioId]);
  let left = play.cash * o.maxShareOfCash;
  const out: { project: StudioProject; release: number; greenlit: number }[] = [];
  for (const f of madeAlready(ctx, play).sort((a, b) => (b.budget ?? 0) - (a.budget ?? 0) || opens(a) - opens(b))) {
    if (out.length >= cap) break;
    const project = projectFor(ctx, play, f, play.date);
    if (!project?.directorId || !project.cast.length) continue;
    const cost = project.price + project.budgetNeeded + projectFees(ctx, project, play.date);
    if (cost > left) continue;
    left -= cost;
    // It can't open in a week that has already begun.
    const release = Math.max(opens(f), now + 2);
    const w = plannedWeeks(ctx, project.pitch.script);
    out.push({ project, release, greenlit: Math.min(now, release - w.pre - w.shoot - w.post - o.slackWeeks) });
  }
  return out.sort((a, b) => a.release - b.release);
}

/** What the director and cast attached to a project cost at today's prices. */
export function projectFees(ctx: SimContext, p: Pick<StudioProject, 'directorId' | 'cast'>, at: GameDate): number {
  const d = p.directorId ? ctx.db.directors[p.directorId] : undefined;
  const roles = p.cast.map((c) => c.role);
  return p.cast.reduce((s, c) => { const a = ctx.db.actors[c.personId]; return a ? s + actorFee(ctx, a, c.role, at, feeScaleOf(ctx, a, c.role, roles, at)) : s; }, 0) + (d ? directorFee(ctx, d, at) : 0);
}

/** Later films already a year or less away when the game starts. */
export function firstProjects(ctx: SimContext, play: PlaySave): StudioProject[] {
  const o = settings(ctx)?.own;
  if (!o) return [];
  const now = absWeek(play.date);
  return ownPlanned(ctx, play).filter((f) => opens(f) > now + o.inheritWeeks && opens(f) <= now + o.arriveWeeks).flatMap((f) => projectFor(ctx, play, f, play.date) ?? []);
}

/** The project's own date if the film can still make it, else the first week it can. */
export function projectRelease(ctx: SimContext, play: PlaySave, p: Pick<StudioProject, 'pitch' | 'release'>): GameDate {
  return fromAbsWeek(Math.max(absWeek(p.release), scheduleFor(ctx, p.pitch.script, absWeek(play.date)).ready));
}

/** This week's changes: films now a year away arrive, and ones left too long are dropped. */
export function projectsWeek(ctx: SimContext, play: PlaySave): { arrived: StudioProject[]; lapsed: StudioProject[] } {
  const o = settings(ctx)?.own;
  if (!o || !play.planned) return { arrived: [], lapsed: [] };
  const now = absWeek(play.date);
  const arrived = ownPlanned(ctx, play).filter((f) => opens(f) === now + o.arriveWeeks).flatMap((f) => projectFor(ctx, play, f, play.date) ?? []);
  const lapsed = (play.projects ?? []).filter((p) => now >= absWeek(p.release) + o.lapseWeeks);
  return { arrived, lapsed };
}
