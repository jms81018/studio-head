/**
 * The edit (docs/proposals/production.md, P4): whose cut opens, and trimming for a milder rating. On in the base game (owner).
 * Decided between the test screening and the opening; saying nothing opens the cut the screening saw.
 */
import { absWeek } from '../ai/bots';
import type { Rating } from '../model/common';
import { CONTENT_TAGS } from '../model/entities';
import { personStatsAt } from '../sim/aging';
import type { SimContext } from '../sim/quality';
import { filmContent, rateContent, ruleFor, rulesFor, type ContentChoice } from '../sim/ratings';
import { storyDraft } from '../sim/story';
import { clamp } from '../sim/util';
import type { Booking, PlaySave, Production } from './state';
import { contentBeats } from './storyplay';

export type Cut = 'director' | 'studio';
const rules = (ctx: SimContext) => ctx.cfg.production.depth.edit;
export const editOn = (ctx: SimContext) => rules(ctx).enabled;

/** Why the cut can't be changed now. */
export function editProblem(ctx: SimContext, p: Production, now: number): string | undefined {
  if (!editOn(ctx) || !p.incidents) return 'The edit is what it is.';
  if (p.result || p.platform || p.notices) return 'People have seen it: the cut is locked.';
  if (!p.incidents.some((i) => i.kind === 'screening' && i.choice)) return 'There is nothing to cut until the test screening is over.';
  if (now >= absWeek(p.release) - rules(ctx).lockWeeks) return 'The prints are being made: the cut is locked.';
  return undefined;
}

export interface EditEffect { quality: number; critics: number; audience: number }

/** What each cut would do, from what anyone can see of the director. */
export function cutEffect(ctx: SimContext, p: Pick<Production, 'directorId' | 'greenlit'>, cut: Cut): EditEffect {
  const c = rules(ctx), d = ctx.db.directors[p.directorId];
  if (cut === 'studio') return { quality: 0, critics: c.studio.critics, audience: c.studio.audience };
  const vision = d ? personStatsAt(ctx.cfg, d, p.greenlit, ctx.statChanges).stats.vision ?? 50 : 50;
  return { quality: 0, critics: Math.round(clamp(c.director.perVision * (vision - c.director.par), -c.director.most, c.director.most)), audience: c.director.audience };
}

export function editEffect(ctx: SimContext, p: Pick<Production, 'directorId' | 'greenlit' | 'cut' | 'trimmed'>): EditEffect | undefined {
  if (!editOn(ctx) || (!p.cut && !p.trimmed)) return undefined;
  const e = p.cut ? cutEffect(ctx, p, p.cut) : { quality: 0, critics: 0, audience: 0 };
  return { ...e, quality: e.quality + (p.trimmed ? rules(ctx).trimQuality : 0) };
}

/** The next milder rating that cuts alone can reach, and the content it leaves. Undefined when the story itself is in the way. */
export function trimFor(ctx: SimContext, p: Pick<Production, 'pitch' | 'content' | 'beatIds' | 'story' | 'release'>): { rating: Rating; content: ContentChoice } | undefined {
  const script = p.pitch.script, genre = ctx.db.genres[script.genre];
  if (!genre) return undefined;
  const beats = contentBeats(ctx, p.beatIds, p.story, () => storyDraft(ctx, script)), year = p.release.year;
  const now = filmContent(ctx, genre, p.content, beats), rule = ruleFor(ctx, now, year), list = rulesFor(ctx, year);
  const target = list[list.findIndex((r) => r.id === rule?.id) - 1];
  if (!target) return undefined;
  const content = Object.fromEntries(CONTENT_TAGS.map((t) => [t, Math.min(now[t], target.max[t])]));
  return rateContent(ctx, filmContent(ctx, genre, content, beats), year) === target.rating ? { rating: target.rating, content } : undefined;
}

/** Decide the edit. Changes `play`: a director whose film is taken away stays away from us for a while. */
export function decideEdit(ctx: SimContext, play: PlaySave, p: Production, x: { cut?: Cut; trim?: boolean }): Production {
  const next: Production = { ...p };
  if (x.cut && !p.cut) {
    next.cut = x.cut;
    if (x.cut === 'studio') play.sour = { ...play.sour, [p.directorId]: absWeek(play.date) + rules(ctx).studio.sourWeeks };
  }
  const t = x.trim && !p.trimmed ? trimFor(ctx, p) : undefined;
  if (t) { next.trimmed = true; next.content = t.content; }
  return next;
}

/** A director who won't work with us, as if booked: who, and until when. */
export function sourOn(play: PlaySave, directorId: string): Booking | undefined {
  const now = absWeek(play.date), to = play.sour?.[directorId] ?? 0;
  return to > now ? { personId: directorId, from: now, to, filmId: 'sour', title: '', studioId: play.studioId, role: 'director' } : undefined;
}
