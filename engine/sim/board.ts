/**
 * Yearly board goals: the pure rules, shared by the weekly game and the headless studio runner (so the
 * balance report can say how often each bot level meets them). Goals are pack data (board_goals.json).
 * Information only until step 8: confidence moves no money and blocks nothing.
 */
import { tidyPossessive } from '../play/text';
import type { BoardGoalTemplate, Studio } from '../model/entities';
import { Rng } from '../rng/rng';
import { convertMoney } from './economy';
import type { SimContext } from './quality';
import { clamp } from './util';

export interface BoardGoal {
  /** The template's id. */
  id: string;
  kind: BoardGoalTemplate['kind'];
  group: BoardGoalTemplate['group'];
  weight: number;
  /** In that year's dollars for money goals; a count or a score otherwise. */
  target: number;
  genres: string[];
  rival?: string;
  text: string;
}

/** What a studio did in a year, as the board reads it. */
export interface YearOutcome {
  profit: number;
  releases: number;
  cashLow: number;
  films: { genre: string; profit: number; domestic: number; opening: number; critic: number }[];
  /** Awards won at the ceremonies held that year. */
  awards?: number;
  /** Typical (median) opening weekend of each other studio that year. */
  rivalBest: Record<string, number>;
}

export interface BoardYear {
  year: number;
  goals: { id: string; kind: BoardGoal['kind']; target: number; met: boolean; actual: number }[];
  /** The year's profit, for the results shield (absent in older saves). */
  profit?: number;
  /** Confidence after the verdict. */
  confidence: number;
  struck?: string;
}

/** The board's standing, kept in the save. */
export interface BoardState {
  confidence: number;
  /** Target multiplier: up after years when every goal was met, down after years when none was. */
  ratchet: number;
  /** The year the current goals are for. */
  year: number;
  proposed: BoardGoal[];
  /** The goals for the year once one is struck (empty while the choice is open). */
  goals: BoardGoal[];
  struck?: string;
  /** Absolute week the goals were proposed (the strike deadline counts from here). */
  opened?: number;
  cashLow: number;
  history: BoardYear[];
  /** Warned at the last verdict: on Normal, another verdict below the line means you're fired. */
  thinIce?: boolean;
  /** Starting cash and start year, for the cash shield (absent in older saves: no cash shield). */
  cushion?: { cash: number; year: number };
}

const MONEY = new Set<BoardGoal['kind']>(['profit', 'cash', 'hit', 'genre_hit']);
const COUNT = new Set<BoardGoal['kind']>(['slate', 'award']);

const genreNames = (ctx: SimContext, ids: string[]) => {
  const names = ids.map((id) => (ctx.db.genres[id]?.name ?? id).toLowerCase());
  return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} or ${names.at(-1)}`;
};

function money(n: number): string {
  if (Math.abs(n) >= 1e6) return `$${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M`;
  return `$${Math.round(n / 1e3)}K`;
}

/** The rival the board measures you against: the biggest other studio of your tier, or the next tier up. */
export function boardRival(ctx: SimContext, studio: Studio): Studio | undefined {
  const others = Object.values(ctx.db.studios).filter((s) => s.id !== studio.id);
  const same = others.filter((s) => s.tier === studio.tier);
  return (same.length ? same : others).sort((a, b) => b.cash - a.cash)[0];
}

/** Money goals follow each era's margins: a multiplier by calendar year, interpolated (board.eraScale). */
export function eraScale(ctx: SimContext, year: number): number {
  const pts = ctx.cfg.board.eraScale;
  if (!pts.length) return 1;
  if (year <= pts[0]![0]) return pts[0]![1];
  for (let i = 1; i < pts.length; i++) {
    const [y1, f1] = pts[i]!; const [y0, f0] = pts[i - 1]!;
    if (year <= y1) return f0 + (f1 - f0) * (year - y0) / (y1 - y0);
  }
  return pts.at(-1)![1];
}

const goalText = (ctx: SimContext, t: BoardGoalTemplate, target: number, rival?: Studio) =>
  tidyPossessive(t.text.replace(/\b(a|an) \{genres\}/, () => `${/^[aeiou]/i.test(genreNames(ctx, t.genres)) ? 'an' : 'a'} {genres}`).replace('{target}', MONEY.has(t.kind) ? money(target) : String(target))
    .replace('{rival}', rival?.name ?? 'our rivals').replace('{genres}', genreNames(ctx, t.genres)));

/** How a goal from a past year read (undefined if its pack is no longer loaded). */
export function pastGoalText(ctx: SimContext, studio: Studio, goal: { id: string; target: number }): string | undefined {
  const t = ctx.db.board_goals[goal.id];
  return t && goalText(ctx, t, goal.target, t.kind === 'rival' ? boardRival(ctx, studio) : undefined);
}

function makeGoal(ctx: SimContext, t: BoardGoalTemplate, studio: Studio, year: number, ratchet: number): BoardGoal {
  const base = t.target[studio.tier];
  let target = base;
  if (MONEY.has(t.kind)) target = Math.round(convertMoney(ctx.cfg, base * ratchet * eraScale(ctx, year), 1985, year, 'productionCost') / 1e5) * 1e5;
  else if (COUNT.has(t.kind)) target = Math.max(1, Math.round(base * ratchet));
  else if (t.kind === 'prestige') target = Math.round(clamp(base + (ratchet - 1) * 30, 50, 95));
  const rival = t.kind === 'rival' ? boardRival(ctx, studio) : undefined;
  const text = goalText(ctx, t, target, rival);
  return { id: t.id, kind: t.kind, group: t.group, weight: t.weight, target, genres: t.genres, ...(rival ? { rival: rival.id } : {}), text };
}

/** Four goals for the year: one money, one output, one brand (or rival) goal, then one more of any group. */
export function proposeGoals(ctx: SimContext, studio: Studio, year: number, ratchet: number, rng: Rng): BoardGoal[] {
  const fits = Object.values(ctx.db.board_goals).filter((t) => (!t.brand || studio.brand[t.brand] >= 60) && (t.kind !== 'award' || (ctx.cfg.awards.enabled && ctx.cfg.awards.goals && Object.keys(ctx.db.awards).length > 0)));
  const out: BoardGoalTemplate[] = [];
  for (const group of ['money', 'output', 'brand'] as const) {
    const pool = fits.filter((t) => t.group === group && !out.some((o) => o.kind === t.kind));
    if (pool.length) out.push(rng.weighted(pool, (t) => t.weight));
  }
  const rest = fits.filter((t) => !out.includes(t) && !out.some((o) => o.kind === t.kind));
  if (rest.length) out.push(rng.weighted(rest, (t) => t.weight));
  return out.map((t) => makeGoal(ctx, t, studio, year, ratchet));
}

/** What a goal measures in the year's outcome. */
export function goalActual(g: BoardGoal, o: YearOutcome): number {
  const inGenres = o.films.filter((f) => g.genres.includes(f.genre));
  switch (g.kind) {
    case 'profit': return o.profit;
    case 'cash': return o.cashLow;
    case 'slate': return o.releases;
    case 'hit': return Math.max(0, ...o.films.map((f) => f.domestic));
    case 'prestige': return Math.max(0, ...o.films.map((f) => f.critic));
    case 'genre_profit': return inGenres.filter((f) => f.profit > 0).length;
    case 'genre_hit': return Math.max(0, ...inGenres.map((f) => f.domestic));
    case 'award': return o.awards ?? 0;
    case 'rival': return Math.max(0, ...o.films.map((f) => f.opening));
  }
}

export function goalMet(g: BoardGoal, o: YearOutcome): boolean {
  const a = goalActual(g, o);
  if (g.kind === 'rival') return o.films.length > 0 && a > (o.rivalBest[g.rival ?? ''] ?? 0);
  return a >= g.target;
}

/** The goals that remain after striking one (or the board's own choice: it drops its least important). */
export function strikeOne(proposed: BoardGoal[], id?: string): { goals: BoardGoal[]; struck: string } {
  const drop = id && proposed.some((g) => g.id === id) ? id : [...proposed].sort((a, b) => a.weight - b.weight)[0]?.id ?? '';
  return { goals: proposed.filter((g) => g.id !== drop), struck: drop };
}

/** Judge a year: confidence and ratchet move, and the year goes into the history. */
export function judgeYear(ctx: SimContext, state: BoardState, o: YearOutcome): BoardYear {
  const b = ctx.cfg.board;
  const results = state.goals.map((g) => ({ id: g.id, kind: g.kind, target: g.target, met: goalMet(g, o), actual: goalActual(g, o) }));
  const met = results.filter((r) => r.met).length;
  // Losses are scaled by board patience (difficulty); 1 on Normal.
  const loss = b.lossScale ?? 1;
  let delta = state.goals.reduce((t, g, i) => t + (results[i]!.met ? g.weight : -g.weight * loss), 0);
  if (results.length && met === results.length) delta += b.allMetBonus;
  if (results.length && met === 0 && o.profit < 0) delta -= b.noneMetPenalty * loss;
  state.confidence = Math.round(clamp(state.confidence + delta, 0, 100));
  if (results.length && met === results.length) state.ratchet = Math.min(b.ratchetMax, state.ratchet + b.ratchetStep);
  else if (results.length && met === 0) state.ratchet = Math.max(b.ratchetMin, state.ratchet - b.ratchetStep);
  const year: BoardYear = { year: state.year, goals: results, confidence: state.confidence, profit: Math.round(o.profit), ...(state.struck ? { struck: state.struck } : {}) };
  state.history.push(year);
  return year;
}

/**
 * Should the board fire you at this verdict? Normal ('warned'): a second verdict below the thin-ice
 * line, unless the studio made a profit over those two years (the results shield). Hard ('zero'):
 * confidence at zero.
 */
/** The studio's worth now, for the cash shield: cash minus anything owed the bank, in that year's dollars. */
export interface Worth { cash: number; year: number }

/**
 * Why a thin-ice studio on 'warned' firing keeps its president: 'profit' (it made money over its last two verdict years) or
 * 'cash' (it is still worth at least its starting cash in real terms; board.cashShield). Hard ('zero') has no shields.
 */
export function shieldOf(ctx: SimContext, state: BoardState, worth?: Worth): 'profit' | 'cash' | undefined {
  if (ctx.cfg.board.firing !== 'warned') return undefined;
  const two = state.history.slice(-2);
  if (two.length === 2 && two.every((y) => y.profit !== undefined) && two.reduce((t, y) => t + y.profit!, 0) > 0) return 'profit';
  const c = state.cushion;
  if (ctx.cfg.board.cashShield && c && worth && convertMoney(ctx.cfg, worth.cash, worth.year, c.year, 'productionCost') >= c.cash) return 'cash';
  return undefined;
}

export function firingDue(ctx: SimContext, state: BoardState, worth?: Worth): 'fire' | 'warn' | 'safe' {
  const rule = ctx.cfg.board.firing;
  if (rule === 'never' || state.confidence >= ctx.cfg.difficulty.thinIce) return 'safe';
  if (rule === 'zero') return state.confidence <= 0 ? 'fire' : 'warn';
  if (!state.thinIce) return 'warn';
  return shieldOf(ctx, state, worth) ? 'warn' : 'fire';
}

export function newBoard(ctx: SimContext, year: number): BoardState {
  return { confidence: ctx.cfg.board.startConfidence, ratchet: 1, year, proposed: [], goals: [], cashLow: 0, history: [] };
}

/** Open a new year: four proposals, choice open. */
export function openYear(ctx: SimContext, state: BoardState, studio: Studio, year: number, seed: string, cash: number, opened?: number) {
  state.year = year;
  if (opened !== undefined) state.opened = opened;
  state.proposed = proposeGoals(ctx, studio, year, state.ratchet, new Rng(`${seed}:board:${year}`));
  state.goals = [];
  delete state.struck;
  state.cashLow = cash;
}

export const boardMoney = money;

/** Each other studio's typical (median) opening weekend from a year's films. */
export function typicalOpenings(films: readonly { studioId: string; opening: number }[], exclude: string): Record<string, number> {
  const by = new Map<string, number[]>();
  for (const f of films) if (f.studioId !== exclude) by.set(f.studioId, [...(by.get(f.studioId) ?? []), f.opening]);
  return Object.fromEntries([...by].map(([id, xs]) => { xs.sort((a, b) => a - b); return [id, xs[Math.floor(xs.length / 2)]!]; }));
}
