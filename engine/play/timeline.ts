/**
 * Your world beside the one it left (docs/proposals/what-if.md, W3). Reads the running game, the pack's own content and,
 * for how things turned out, `reality`: results that live outside the game's content, so no rule can see them.
 */
import { billedAs } from '../model/entities';
import type { Reality } from '../model/pack';
import type { FilmRecord } from '../model/world';
import type { SaveWorld } from '../save/save';
import type { SimContext } from '../sim/quality';
import { absWeek } from '../ai/bots';
import { leadOnFilm, seedHistoryFromPacks } from '../world/history';
import type { Decision, PlaySave } from './state';

export interface TimelineSide {
  year: number; week: number; studioId: string; lead?: string; director?: string;
  /** Known once it has opened (there: once its date has passed here too). */
  opening?: number; gross?: number;
}
export type TimelineChange = 'lead' | 'director' | 'date' | 'studio' | 'only_here' | 'only_there' | 'results';
export interface TimelineRow { id: string; title: string; there?: TimelineSide; here?: TimelineSide; changes: TimelineChange[] }
export interface Timeline {
  /** Big differences in date order, up to this week. */
  turns: Decision[];
  /** One row per film due in either world, by date. */
  rows: TimelineRow[];
  /** Of the films due so far, the share that differ in who, when or whether. */
  apart: { due: number; differ: number };
}

const side = (r: { year: number; week: number; studioId: string }) => ({ year: r.year, week: r.week, studioId: r.studioId });

/** `packBase`: the content before any scenario. `all`: also show films whose date hasn't come yet. */
export function worldTimeline(packBase: SimContext, ctx: SimContext, play: PlaySave, world: SaveWorld, reality: Reality = {}, all = false): Timeline {
  const now = absWeek(play.date);
  const nameOf = (id?: string) => { const p = id ? ctx.db.actors[id] ?? ctx.db.directors[id] ?? packBase.db.actors[id] ?? packBase.db.directors[id] : undefined; return p && (billedAs(p.name)); };
  const done = (r: FilmRecord): TimelineSide => {
    const lead = leadOnFilm(ctx.db, r)?.name;
    const director = nameOf(r.credits.find((c) => c.role === 'director')?.personId) ?? ctx.db.planned_films[r.planId ?? r.id]?.credits.find((c) => c.role === 'director')?.name;
    return { ...side(r), ...(lead ? { lead } : {}), ...(director ? { director } : {}), opening: r.opening, gross: r.domestic + r.international };
  };
  const plan = (f: (typeof ctx.db.planned_films)[string]): TimelineSide => {
    const lead = f.credits.find((c) => c.role === 'lead' || c.role === 'voice');
    const director = f.credits.find((c) => c.role === 'director');
    const [l, d] = [nameOf(lead?.personId) ?? lead?.name, nameOf(director?.personId) ?? director?.name];
    return { ...side(f), ...(l ? { lead: l } : {}), ...(d ? { director: d } : {}) };
  };
  /** A film with a change still to come: as planned, plus only what has been announced. */
  const soFar = (id: string, was?: (typeof ctx.db.planned_films)[string], is?: (typeof ctx.db.planned_films)[string]): TimelineSide | undefined => {
    if (!was) return undefined;
    const s = plan(was);
    for (const d of play.decisions ?? []) if (d.filmId === id && d.week <= now) {
      if (d.do === 'cast' && d.now) s.lead = d.now;
      if (d.do === 'crew' && d.now) s.director = d.now;
      if (d.do === 'studio' && is) s.studioId = is.studioId;
      if (d.do === 'move' && is) { s.year = is.year; s.week = is.week; }
    }
    return s;
  };
  const rows: TimelineRow[] = [];
  const add = (id: string, title: string, there: TimelineSide | undefined, here: TimelineSide | undefined) => {
    const changes: TimelineChange[] = [];
    if (!there) changes.push('only_here');
    else if (!here) changes.push('only_there');
    else {
      if (there.lead && here.lead && there.lead !== here.lead) changes.push('lead');
      if (there.director && here.director && there.director !== here.director) changes.push('director');
      if (Math.abs(absWeek(there) - absWeek(here)) > 4) changes.push('date');
      if (there.studioId !== here.studioId) changes.push('studio');
      if (there.gross !== undefined && here.gross !== undefined) changes.push('results');
    }
    rows.push({ id, title, ...(there ? { there } : {}), ...(here ? { here } : {}), changes });
  };

  // Films finished before the start that a scenario changed.
  const changedPast = Object.keys(world.whatIf?.films ?? {});
  if (changedPast.length) {
    const before = new Map(seedHistoryFromPacks(packBase.db, play.startYear).films.map((f) => [f.id, f]));
    const after = new Map(seedHistoryFromPacks(ctx.db, play.startYear).films.map((f) => [f.id, f]));
    for (const id of changedPast) {
      const [was, is] = [before.get(id), after.get(id)];
      if (was) add(id, was.title, done(was), is && done(is));
    }
  }
  // Planned films, and ideas somebody made.
  const released = new Map(world.films.map((f) => [f.planId ?? f.id, f]));
  const gone = new Set((play.decisions ?? []).filter((d) => d.week <= now && d.by === 'you' && (d.do === 'cancel' || d.do === 'show' || (d.do === 'pass' && !d.now))).map((d) => d.filmId));
  // A rival's change of mind stays quiet until the week it falls.
  const coming = new Set((play.decisions ?? []).filter((d) => d.week > now).map((d) => d.filmId));
  if (play.planned) for (const id of new Set([...Object.keys(packBase.db.planned_films), ...Object.keys(ctx.db.planned_films)])) {
    const was = packBase.db.planned_films[id];
    const is = ctx.db.planned_films[id];
    const rec = released.get(id);
    const passed = !!was && absWeek(was) <= now;
    if (!all && !rec && !passed && !(gone.has(id) && !coming.has(id)) && !(play.decisions ?? []).some((d) => d.filmId === id && d.week <= now)) continue;
    const real = reality[id];
    const there = was && { ...plan(was), ...(real && (all || passed) ? { ...(real.opening !== undefined ? { opening: real.opening } : {}), ...(real.gross !== undefined ? { gross: real.gross } : {}) } : {}) };
    const mine = play.slate.find((p) => p.pitch.script.planId === id && !p.result);
    const moved = play.moved?.find((m) => m.planId === id);
    const here = rec ? done(rec) : gone.has(id) && !moved ? undefined : mine ? {
      year: mine.release.year, week: mine.release.week, studioId: play.studioId, lead: nameOf(mine.cast.find((c) => c.role === 'lead' || c.role === 'voice')?.personId) ?? '', director: nameOf(mine.directorId) ?? '',
    } : coming.has(id) ? soFar(id, was, is) : is && { ...plan(is), ...(moved ? { year: moved.year, week: moved.week, studioId: moved.studioId } : {}) };
    add(id, is?.title ?? was!.title, there, here);
  }
  const at = (r: TimelineRow) => absWeek(r.there ?? r.here!);
  rows.sort((a, b) => at(a) - at(b) || a.id.localeCompare(b.id));
  const due = rows.filter((r) => at(r) <= now);
  return {
    turns: (play.decisions ?? []).filter((d) => d.week <= now).sort((a, b) => a.week - b.week),
    rows, apart: { due: due.length, differ: due.filter((r) => r.changes.some((c) => c !== 'results')).length },
  };
}
