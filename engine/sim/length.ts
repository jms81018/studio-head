/**
 * How long a film runs (docs/proposals/lengths.md, step L1). The usual length plays exactly as if films had none; any other is
 * a trade: money and showings against how the genre takes it. Off until approved (`length.enabled`).
 */
import type { Genre } from '../model/entities';
import type { FilmRecord } from '../model/world';
import type { FilmLength, Script } from '../model/production';
import { parseId } from '../model/common';
import type { SimContext } from './quality';
import { Rng } from '../rng/rng';
import { clamp, keyframes } from './util';

const rules = (ctx: SimContext) => ctx.cfg.length;
export const lengthOn = (ctx: SimContext) => rules(ctx).enabled;
const slug = (genreId: string) => parseId(genreId)?.slug ?? 'default';
const step = (ctx: SimContext, m: number) => { const r = rules(ctx); return clamp(Math.round(m / r.step) * r.step, r.min, r.max); };

/** What a script like this usually runs, in minutes: its own length when it is known, else the genre's that year, longer for a big one. */
export function usualMinutes(ctx: SimContext, script: Pick<Script, 'genre' | 'scope' | 'written'>, year: number): number {
  if (script.written) return script.written;
  const r = rules(ctx), own = ctx.db.genres[script.genre]?.minutes;
  const base = own && Object.keys(own).length ? keyframes(own, year) : r.usual[slug(script.genre)] ?? r.usual.default ?? 110;
  return step(ctx, base * (1 + r.perDouble * Math.log2(Math.max(0.25, script.scope))));
}

/** The same script at another length. At its usual one it is the script as it came. */
export function withLength<T extends Script>(ctx: SimContext, script: T, minutes: number, year: number): T {
  const { length: _, ...rest } = script, usual = usualMinutes(ctx, script, year);
  return (minutes === usual || !lengthOn(ctx) ? rest : { ...rest, length: { minutes, usual } }) as T;
}
/** The length that counts: the first `grace` minutes either way play as the usual one, and only those beyond them are felt. */
function lengthOf(ctx: SimContext, script: { length?: FilmLength | undefined }): FilmLength | undefined {
  const l = lengthOn(ctx) ? script.length : undefined;
  if (!l) return undefined;
  const d = l.minutes - l.usual, felt = Math.sign(d) * Math.max(0, Math.abs(d) - rules(ctx).grace);
  return felt ? { minutes: l.usual + felt, usual: l.usual } : undefined;
}
/** Share of the usual length added (or, below zero, left out). */
const extra = (l: FilmLength) => l.minutes / l.usual - 1;

/** What the length does to the budget a script needs, and to its shoot. */
export const lengthCost = (ctx: SimContext, script: { length?: FilmLength | undefined }): number => { const l = lengthOf(ctx, script); return l ? 1 + rules(ctx).budget * extra(l) : 1; };
export const lengthShoot = (ctx: SimContext, script: { length?: FilmLength | undefined }): number => { const l = lengthOf(ctx, script); return l ? 1 + rules(ctx).shoot * extra(l) : 1; };

/** Showings a day, felt on the opening; later weeks win part of it back. Cinemas know the length, so the trade does too. */
export function lengthShowings(ctx: SimContext, script: { length?: FilmLength | undefined }): { open: number; run: number } | undefined {
  const l = lengthOf(ctx, script);
  if (!l) return undefined;
  const r = rules(ctx), open = Math.min(1 + r.shortGain, Math.pow((l.usual + r.turnaround) / (l.minutes + r.turnaround), r.showings));
  return { open, run: open < 1 ? 1 - (1 - open) * (1 - r.catchUp) : open };
}

/** How audiences and critics take the length of a film this good, in points. */
export function lengthPoints(ctx: SimContext, script: Pick<Script, 'genre'> & { length?: FilmLength | undefined }, quality: number): { audience: number; critics: number } {
  const l = lengthOf(ctx, script);
  if (!l) return { audience: 0, critics: 0 };
  const r = rules(ctx), over = l.minutes - l.usual, p = r.patience[r.genres[slug(script.genre)] ?? 'middle'];
  if (over < 0) { const thin = -Math.min(r.most, (-over / 10) * r.thin); return { audience: thin, critics: thin }; }
  const drags = (Math.max(0, over - p.free) / 10) * p.per10 * keyframes(r.forgiven, quality);
  // A good film can be an event because it takes its time.
  const event = p.reward * clamp((quality - r.event.from) / r.event.over, 0, 1) * Math.min(1, over / r.event.minutes);
  return { audience: event * r.event.audience - Math.min(r.most, drags), critics: event * r.event.critics };
}

/** A long film has room for one more moment in its middle. */
export const lengthRoom = (ctx: SimContext, script: { length?: FilmLength | undefined }): boolean => { const l = lengthOf(ctx, script); return !!l && l.minutes - l.usual >= rules(ctx).roomFrom; };

/**
 * What a released film runs, for show only. Undefined where nobody told us: a real film's length is never made up.
 */
export function filmMinutes(ctx: SimContext, f: Pick<FilmRecord, 'id' | 'genre' | 'year' | 'source' | 'minutes'> & { planId?: string | undefined }): number | undefined {
  const known = f.minutes ?? ctx.db.planned_films[f.planId ?? f.id]?.minutes;
  if (known) return known;
  // The studio's own films say what they ran, where lengths are played with.
  if (ctx.db.planned_films[f.planId ?? f.id] || f.source === 'player' || (f.source === 'pack' && ctx.universe)) return undefined;
  const usual = usualMinutes(ctx, { genre: f.genre, scope: 1 }, f.year);
  return Math.round(clamp(usual + new Rng(`${f.id}:minutes`).normal(0, rules(ctx).spread), rules(ctx).min, rules(ctx).max));
}

/** "2h 15m" */
export const minutesText = (m: number): string => `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;

/** One plain line on what the length does, for the greenlight sheet. */
export function lengthNote(ctx: SimContext, genre: Pick<Genre, 'id' | 'name'>, script: { length?: FilmLength | undefined }): string {
  const l = lengthOf(ctx, script);
  if (!l) return lengthOn(ctx) && script.length ? 'Close enough to the usual length: nothing gained, nothing lost.' : 'The usual length: nothing gained, nothing lost.';
  if (l.minutes < l.usual) return `Shorter than usual. ${l.usual - l.minutes >= 15 ? 'It will feel thin.' : 'It may feel a little thin.'}`;
  const kind = rules(ctx).genres[slug(genre.id)] ?? 'middle', over = l.minutes - l.usual, p = rules(ctx).patience[kind];
  return over <= p.free ? `${genre.name} audiences will sit through it, and a very good one feels like an event.` : kind === 'low' ? `Audiences have little patience for a long ${genre.name.toLowerCase()} film. Only a very good one gets away with it.`
    : 'It could drag. A very good film is forgiven for its length, a weak one is punished.';
}
