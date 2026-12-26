/**
 * Work on a script the studio holds (docs/proposals/production.md, P2). On in the base game (owner).
 *
 * A reader's notes give a sharper grade for the same script. A rewrite is a new draft: weak scripts tend to gain, strong ones to
 * lose, and nobody sees the real quality, only the new grade. Each has its own dice, so nothing else in the game moves.
 */
import { Rng } from '../rng/rng';
import { absWeek } from '../ai/bots';
import { coverageGrade } from '../sim/pitch';
import type { SimContext } from '../sim/quality';
import { clamp } from '../sim/util';
import type { HeldScript, PlaySave } from './state';

export type ScriptWork = 'notes' | 'rewrite';
export const scriptWorkOn = (ctx: SimContext) => ctx.cfg.production.depth.scripts.enabled;

export function scriptWorkCost(ctx: SimContext, h: HeldScript, kind: ScriptWork): number {
  const c = ctx.cfg.production.depth.scripts;
  return Math.round(kind === 'notes' ? h.budgetNeeded * c.notes.cost : Math.max(h.price * c.rewrite.priceShare, h.budgetNeeded * c.rewrite.least));
}

/** Why this can't be ordered now. */
export function scriptWorkProblem(ctx: SimContext, play: PlaySave, h: HeldScript, kind: ScriptWork): string | undefined {
  if (!scriptWorkOn(ctx)) return 'Scripts are filmed as they are.';
  if (h.work) return 'Someone is already working on it.';
  if (kind === 'notes' && h.read) return 'The reader has already been through this draft.';
  if (kind === 'rewrite' && (h.drafts ?? 0) >= ctx.cfg.production.depth.scripts.rewrite.most) return 'It has been rewritten enough.';
  if (scriptWorkCost(ctx, h, kind) > play.cash) return 'Not enough cash.';
  return undefined;
}

export const weeksOfWork = (ctx: SimContext, kind: ScriptWork) => ctx.cfg.production.depth.scripts[kind].weeks;

export interface FinishedWork { script: HeldScript; kind: ScriptWork; before: string }
/** Finish what is due this week. Returns the new list and what to tell the player. */
export function finishScriptWork(ctx: SimContext, play: PlaySave, now: number): { development: HeldScript[]; done: FinishedWork[] } {
  const c = ctx.cfg.production.depth.scripts, done: FinishedWork[] = [];
  const development = play.development.map((h) => {
    if (!h.work || h.work.due > now) return h;
    const { work, ...rest } = h, s = h.pitch.script, before = h.pitch.coverage;
    const rng = new Rng(`${play.saveSeed}:script:${work.kind}:${s.id}:${h.drafts ?? 0}`);
    let next: HeldScript;
    if (work.kind === 'notes') {
      const sharp = { ...ctx, cfg: { ...ctx.cfg, pitch: { ...ctx.cfg.pitch, coverageSd: c.notes.sd } } };
      next = { ...rest, read: true, pitch: { ...h.pitch, coverage: coverageGrade(sharp, s.quality, rng) } };
    } else {
      const step = Math.pow(c.rewrite.fade, h.drafts ?? 0);
      const quality = Math.round(clamp(s.quality + step * rng.normal(c.rewrite.pull * (c.rewrite.par - s.quality), c.rewrite.sd), ctx.cfg.pitch.qualityMin, ctx.cfg.pitch.qualityMax));
      const { read: _, ...unread } = rest;
      next = { ...unread, drafts: (h.drafts ?? 0) + 1, pitch: { script: { ...s, quality }, coverage: coverageGrade(ctx, quality, rng) } };
    }
    done.push({ script: next, kind: work.kind, before });
    return next;
  });
  return { development, done };
}

/** Order it: the script is away until it is done. What it cost counts as part of the script's price. */
export const sendScript = (ctx: SimContext, play: PlaySave, h: HeldScript, kind: ScriptWork): HeldScript => ({ ...h, price: h.price + scriptWorkCost(ctx, h, kind), work: { kind, due: absWeek(play.date) + weeksOfWork(ctx, kind) } });
