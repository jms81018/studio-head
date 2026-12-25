/**
 * Live production, step 1: every film has its own schedule. Timing only: nothing here changes what
 * a film costs or earns. See docs/proposals/live-production.md and config/balance.json → production.
 *
 *   greenlit ──pre-production── shootStart ──shooting── wrap ──post── ready ··slack·· release
 *
 * Actors are booked from greenlight to wrap, but never for less than studioSim.personBusyWeeks (about
 * 20 weeks, as before live production): the owner chose to keep actors as scarce as they were until
 * booking by role size is designed. The director stays to the end of post.
 */
import { parseId } from '../model/common';
import type { Script } from '../model/production';
import type { Studio } from '../model/entities';
import type { Prep } from '../model/production';
import { prepEffect } from '../sim/prep';
import { lengthShoot } from '../sim/length';
import type { SimContext } from '../sim/quality';
import { clamp } from '../sim/util';
import { ownsPlanned } from '../sim/background';
import type { Production } from './state';

/** Absolute weeks (see absWeek). */
export interface Schedule {
  shootStart: number;
  wrap: number;
  /** Post-production ends: the earliest the film can open. */
  ready: number;
}

/** The shoot and post lengths a script needs, in weeks. */
export function plannedWeeks(ctx: SimContext, script: Pick<Script, 'genre' | 'scope' | 'length'>): { pre: number; shoot: number; post: number } {
  const c = ctx.cfg.production;
  const key = parseId(script.genre)?.slug ?? 'default';
  const scale = Math.pow(Math.max(0.1, script.scope), c.scopeExponent);
  const shoot = clamp(Math.round((c.shootWeeks[key] ?? c.shootWeeks.default ?? 9) * scale * lengthShoot(ctx, script)), c.shootMin, c.shootMax);
  const post = clamp(Math.round((c.postWeeks[key] ?? c.postWeeks.default ?? 10) * scale), c.postMin, c.postMax);
  return { pre: ctx.cfg.pipeline.preProductionWeeks, shoot, post };
}

/** The schedule for a film greenlit on absolute week `greenlit`, with its choices before the shoot. */
export function scheduleFor(ctx: SimContext, script: Pick<Script, 'genre' | 'scope' | 'length'>, greenlit: number, prep?: Prep): Schedule {
  const w = plannedWeeks(ctx, script), extra = prepEffect(ctx, prep);
  const shootStart = greenlit + w.pre + extra.pre;
  const wrap = shootStart + Math.max(1, w.shoot + extra.shoot);
  return { shootStart, wrap, ready: wrap + w.post };
}

/** The week a film's actors are free again: the wrap, but at least personBusyWeeks after greenlight. */
export const actorsFreeAt = (ctx: SimContext, sc: Schedule, greenlit: number) =>
  Math.max(sc.wrap, greenlit + ctx.cfg.studioSim.personBusyWeeks);

/** Weeks between the film being finished and its release (negative: it can't make the date). */
export const slackWeeks = (p: Pick<Production, 'schedule' | 'release'>, releaseWeek: number) => releaseWeek - p.schedule.ready;

// ─── Caps ───────────────────────────────────────────────────────────────────

export const tierOf = (studio: Pick<Studio, 'tier'> | undefined) => studio?.tier ?? 'mini_major';

/** Films a studio can have between greenlight and release. */
export function filmCap(ctx: SimContext, studio: Pick<Studio, 'tier'> & { id?: string } | undefined): number {
  const usual = ctx.cfg.production.maxInProgress[tierOf(studio)];
  const p = ctx.cfg.boxOffice.plannedFilms;
  if (!p?.enabled || !studio?.id) return usual;
  // A studio with a real slate has room for most of it. Fixed for the whole game, also after the slate runs out.
  const films = Object.values(ctx.db.planned_films);
  // The pack's own years: a later idea that somebody makes must not stretch the slate.
  const years = ctx.planYears?.size ?? new Set(films.map((f) => f.year)).size;
  const own = films.filter((f) => ownsPlanned(ctx.db, studio.id!, f)).length;
  return years ? Math.max(usual, Math.min(p.own.capMax, Math.round((own / years) * p.own.capShare))) : usual;
}
/** Scripts a studio can hold in development. */
export const developmentCap = (ctx: SimContext, studio: Pick<Studio, 'tier'> | undefined) => ctx.cfg.production.maxInDevelopment[tierOf(studio)];

/** Films that hold a slot: greenlit and not yet opened. */
export const filmsInProgress = (slate: readonly Production[]) => slate.filter((p) => !p.result).length;
