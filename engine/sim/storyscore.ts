/**
 * What a booked story is worth (docs/proposals/story.md, S2). Everything is measured against the story the script
 * arrived with: leave that alone and the answer is exactly zero. Settings: config/balance.json → story.score.
 */
import type { Critic, StoryBeat, StoryCombo } from '../model/entities';
import type { FilmPlan } from '../model/production';
import { Rng } from '../rng/rng';
import { personStatsAt } from './aging';
import { isTopRole, type Part } from './parts';
import { directorExecution, type SimContext } from './quality';
import { beatHome, rolesOf, storyDraft, storyKind, storyParts, type StoryCard } from './story';
import { clamp } from './util';

/** What simulateFilm adds for a booked story. */
export interface StoryEffect {
  quality: number;
  audience: number;
  /** Points per critic. */
  critics: Record<string, number>;
  /** Moments that weren't in the script: their content counts toward the rating. */
  content: string[];
}

/** How worn each moment is: 0 = seen as often as usual, 1 = twice as often. */
export type Wear = Readonly<Record<string, number>>;

export interface MomentScore {
  at: number;
  beatId: string;
  fit: number; skill: number; setup: number; fresh: number; luck: number;
  /** How far luck can move it (one standard deviation). */
  risk: number;
  /** Everything but luck. */
  expect: number;
  total: number;
  home: ReturnType<typeof beatHome>;
  /** The director, or the actor in the first role, is below what it takes. */
  weakest: 'director' | 'actor' | null;
}
export interface CardScore { moments: MomentScore[]; combos: StoryCombo[]; expect: number; total: number }

export const combosOn = (ctx: SimContext, card: StoryCard): StoryCombo[] => {
  const on = new Set(card.map((s) => s.beatId));
  return Object.values(ctx.db.story_combos).filter((c) => c.beats.every((b) => on.has(b)));
};

/** Every moment on a card, scored. `luck` false gives what someone could judge beforehand. */
export function scoreCard(ctx: SimContext, plan: FilmPlan, card: StoryCard, parts: readonly Part[], wear: Wear, seed: string): CardScore {
  const c = ctx.cfg.story.score;
  const { script } = plan;
  const genre = ctx.db.genres[script.genre]!, director = ctx.db.directors[plan.directorId];
  const kind = storyKind(ctx, script)?.key ?? null;
  const exec = director ? directorExecution(ctx, director, genre, plan) : c.directorMid;
  const scale = c.scale * Math.sqrt(6 / Math.max(1, card.length));
  const moments = card.flatMap((s, at): MomentScore[] => {
    const b = s.beatId ? ctx.db.story_beats[s.beatId] : undefined;
    if (!b) return [];
    const roles = rolesOf(b, s.way);
    const home = beatHome(b, script.genre, kind);
    const dying = b.dies.flatMap((k) => (s.who[k] ? [s.who[k]!] : []));
    const leadDies = dying.some((id) => isTopRole(parts.find((p) => p.id === id)?.role ?? ''));
    const risk = b.risk + (home === 'gamble' ? c.gambleRisk : 0) + (leadDies ? c.death.leadRisk : 0);
    const harder = 1 + c.riskSkill * Math.max(0, risk - 1);
    const who = roles[0] && ctx.db.actors[plan.cast.find((x) => x.partId === s.who[roles[0]!.key])?.personId ?? ''];
    const dirPts = c.director * (exec - c.directorMid) / 40 * harder;
    const actPts = b.skill && who ? c.actor * ((personStatsAt(ctx.cfg, who, plan.shootDate, ctx.statChanges).stats[b.skill] ?? c.actorMid) - c.actorMid) / 25 * harder : 0;
    // Has it been set up, and did we know whoever dies?
    const before = card.slice(0, at);
    const ready = b.needs.length ? (before.some((x) => x.beatId && b.needs.includes(x.beatId)) ? c.setup.ready : c.setup.missing) : 0;
    const known = dying.length ? (before.some((x) => Object.values(x.who).some((id) => dying.includes(id))) ? c.death.known : c.death.stranger) : 0;
    const clash = before.some((x) => x.beatId && (b.fights.includes(x.beatId) || ctx.db.story_beats[x.beatId]?.fights.includes(b.id))) ? c.fight : 0;
    const fresh = clamp(c.fresh.perExtra * (wear[b.id] ?? 0), c.fresh.worst, c.fresh.best);
    const luck = new Rng(`${seed}:${at}:${b.id}`).normal(0, c.luck * risk) * scale;
    const fit = c.fit[home] * scale, skill = (dirPts + actPts) * scale, setup = (ready + known + clash) * scale;
    const expect = fit + skill + setup + fresh * scale;
    return [{ at, beatId: b.id, fit, skill, setup, fresh: fresh * scale, luck, risk: c.luck * risk * scale, expect, total: expect + luck, home, weakest: skill > -0.35 ? null : dirPts <= actPts ? 'director' : 'actor' }];
  });
  const combos = combosOn(ctx, card);
  const extra = combos.reduce((t, x) => t + x.points, 0) * scale;
  return { moments, combos, expect: moments.reduce((t, m) => t + m.expect, 0), total: moments.reduce((t, m) => t + m.total, 0) + extra };
}

const leanOf = (b: StoryBeat) => Number(b.styles.includes('crowd')) - Number(b.styles.includes('critics'));

/** The moments a critic has a weakness for, and the ones they are sick of. */
export function criticTaste(ctx: SimContext, critic: Critic): { loves: readonly string[]; hates: readonly string[] } {
  const n = ctx.cfg.story.score.taste.count;
  const pool = Object.keys(ctx.db.story_beats);
  const rng = new Rng(`${critic.id}:taste`);
  const draw = () => Array.from({ length: Math.min(n, pool.length) }, () => pool.splice(rng.int(0, pool.length - 1), 1)[0]!);
  const loves = draw(), hates = draw();
  return { loves: critic.loves ?? loves, hates: critic.hates ?? hates };
}

/** The booked story against the script's own. Undefined when it is the script's own, or scoring is off. */
export function storyEffect(ctx: SimContext, plan: FilmPlan, card: StoryCard | undefined, wear: Wear, seed: string): (StoryEffect & { booked: CardScore; written: CardScore }) | undefined {
  const c = ctx.cfg.story.score;
  if (!c.enabled || !card) return undefined;
  const parts = storyParts(ctx, plan.script, plan.cast);
  const draft = storyDraft(ctx, plan.script);
  const booked = scoreCard(ctx, plan, card, parts, wear, seed), written = scoreCard(ctx, plan, draft, parts, wear, seed);
  const ids = (x: StoryCard) => x.flatMap((s) => (s.beatId && ctx.db.story_beats[s.beatId] ? [s.beatId] : []));
  const now = ids(card), then = ids(draft);
  const lean = (x: string[]) => x.reduce((t, id) => t + leanOf(ctx.db.story_beats[id]!), 0);
  const d = lean(now) - lean(then);
  const critics: Record<string, number> = {};
  for (const k of Object.values(ctx.db.critics)) {
    const t = criticTaste(ctx, k);
    const like = (x: string[]) => x.filter((id) => t.loves.includes(id)).length - x.filter((id) => t.hates.includes(id)).length;
    critics[k.id] = clamp((like(now) - like(then)) * c.taste.points, -c.taste.max, c.taste.max) - d * c.lean.critics;
  }
  return { quality: booked.total - written.total, audience: d * c.lean.audience, critics, content: now.filter((id) => !then.includes(id)), booked, written };
}
