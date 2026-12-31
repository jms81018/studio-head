/** Story booking inside a game: how worn each moment is, and what a film's booked story is worth when it opens. */
import { billedAs } from '../model/entities';
import type { FilmPlan } from '../model/production';
import type { GameDate } from '../model/world';
import { Rng } from '../rng/rng';
import { beatAllowed } from '../sim/beats';
import type { SimContext } from '../sim/quality';
import type { StoryCombo, StorySegment } from '../model/entities';
import { activeCritics } from '../sim/reception';
import { beatHome, rolesOf, SEGMENTS, storyDraft, storyLine, storyParts, storyProblems, storySlotFor, type StoryCard } from '../sim/story';
import { criticTaste, scoreCard, storyEffect, type Wear } from '../sim/storyscore';
import { freshHeadline } from './text';
import { rivalSlate } from './desk';
import type { PlaySave, Production } from './state';

const shares = new WeakMap<object, Map<string, Record<string, number>>>();

/** How often a film of this genre uses each moment. With a year, bent by that year's fashions. */
function usual(ctx: SimContext, genreId: string, seed?: string): Record<string, number> {
  let byKey = shares.get(ctx.db.story_beats);
  if (!byKey) shares.set(ctx.db.story_beats, (byKey = new Map()));
  const key = `${genreId}|${seed ?? ''}|${ctx.cfg.story.score.fresh.fashionSd}`;
  const have = byKey.get(key);
  if (have) return have;
  const c = ctx.cfg.story;
  const beats = Object.values(ctx.db.story_beats).filter((b) => b.storyOnly && !b.byHand && !beatAllowed(b, genreId, false));
  const mood = Object.fromEntries(beats.map((b) => [b.id, seed ? Math.exp(new Rng(`${seed}:${b.id}`).normal(0, c.score.fresh.fashionSd)) : 1]));
  const kinds = Object.values(ctx.db.story_kinds).filter((k) => k.genres.includes(genreId)).map((k) => k.key);
  const mix: [string | null, number][] = kinds.length ? [[null, 1 - c.kindShare], ...kinds.map((k): [string, number] => [k, c.kindShare / kinds.length])] : [[null, 1]];
  const out: Record<string, number> = {};
  for (const segment of SEGMENTS) {
    const here = beats.filter((b) => b.segments.includes(segment));
    for (const [kind, share] of mix) {
      const w = here.map((b) => c.weights[beatHome(b, genreId, kind)] * mood[b.id]!);
      const all = w.reduce((a, b) => a + b, 0);
      if (all > 0) here.forEach((b, i) => { out[b.id] = (out[b.id] ?? 0) + share * w[i]! / all; });
    }
  }
  if (byKey.size > 500) byKey.clear();
  byKey.set(key, out);
  return out;
}

/** How worn each moment is by a date: rivals follow the fashions of their year, and your own films count too. */
export function storyWear(ctx: SimContext, play: PlaySave, date: GameDate): Wear {
  const f = ctx.cfg.story.score.fresh;
  const seen: Record<string, number> = {}, normal: Record<string, number> = {};
  f.years.forEach((weight, back) => {
    const year = date.year - back;
    const count = new Map<string, number>();
    const add = (genre: string, week: number) => { if (back > 0 || week < date.week) count.set(genre, (count.get(genre) ?? 0) + 1); };
    if (year >= play.startYear) for (const r of rivalSlate(ctx, play, year)) add(r.record.genre, r.record.week);
    else for (const r of Object.values(ctx.db.films)) if (r.year === year) add(r.genre, r.week ?? 26);
    for (const [genre, n] of count) {
      if (!ctx.db.genres[genre]) continue;
      const a = usual(ctx, genre, `${play.saveSeed}:fashion:${year}`), b = usual(ctx, genre);
      for (const id of Object.keys(b)) { seen[id] = (seen[id] ?? 0) + weight * n * (a[id] ?? 0); normal[id] = (normal[id] ?? 0) + weight * n * b[id]!; }
    }
  });
  const out: Record<string, number> = {};
  for (const [id, n] of Object.entries(normal)) out[id] = n > 0 ? seen[id]! / n - 1 : 0;
  for (const m of play.films) {
    const weight = f.years[date.year - m.release.year] ?? 0;
    if (weight) for (const id of m.moments ?? []) out[id] = (out[id] ?? 0) + weight * f.own;
  }
  return out;
}

/** What a film's booked story is worth on the day it opens. Undefined for the script's own story, or with scoring off. */
export function bookedStory(ctx: SimContext, play: PlaySave, p: Pick<Production, 'id' | 'story' | 'release'>, plan: FilmPlan) {
  if (!ctx.cfg.story.score.enabled || !p.story) return undefined;
  return storyEffect(ctx, plan, p.story, storyWear(ctx, play, p.release), `${play.saveSeed}:story:${p.id}`);
}

/** The ids whose content counts toward the rating: the older beats, and with scoring on whatever was added to the script. */
export function contentBeats(ctx: SimContext, beatIds: readonly string[], story: StoryCard | undefined, draft: () => StoryCard): string[] {
  if (!ctx.cfg.story.score.enabled || !story) return [...beatIds];
  const written = new Set(draft().map((s) => s.beatId));
  return [...beatIds, ...story.flatMap((s) => (s.beatId && !written.has(s.beatId) ? [s.beatId] : []))];
}

/** A story booked with care, from what can be known beforehand: no luck, no combinations nobody has found yet. */
export function carefulStory(ctx: SimContext, plan: FilmPlan, card: StoryCard, wear: Wear, known: ReadonlySet<string> = new Set()): StoryCard {
  const { script } = plan;
  const parts = storyParts(ctx, script, plan.cast);
  const worth = (c: StoryCard) => { const s = scoreCard(ctx, plan, c, parts, wear, ''); return s.expect + s.combos.filter((x) => x.known || known.has(x.id)).reduce((t, x) => t + x.points, 0); };
  let best = card, value = worth(card);
  for (let at = 0; at < card.length; at++) {
    for (const b of Object.values(ctx.db.story_beats)) {
      if (!b.storyOnly || !b.segments.includes(card[at]!.segment) || beatAllowed(b, script.genre, false) || best.some((s, i) => i !== at && s.beatId === b.id)) continue;
      const slot = storySlotFor(ctx, script, best, at, b, parts, 0);
      if (!slot) continue;
      const next = best.map((s, i) => (i === at ? slot : s));
      const v = worth(next);
      if (v > value + 0.01 && !storyProblems(ctx, script, next, parts).length) { best = next; value = v; }
    }
  }
  return best;
}

// ─── What can be judged beforehand ───────────────────────────────────────────

export interface MomentForecast { at: number; word: 'strong' | 'solid' | 'weak'; notes: string[] }
export interface StoryForecast { moments: MomentForecast[]; overall: string; tone: 'good' | 'bad' | 'plain'; combos: StoryCombo[] }

/** What your people can tell you before a frame is shot. Luck, and combinations nobody has found, stay out of it. */
export function storyForecast(ctx: SimContext, play: PlaySave, plan: FilmPlan, card: StoryCard, date: GameDate): StoryForecast {
  const c = ctx.cfg.story.score;
  const parts = storyParts(ctx, plan.script, plan.cast), wear = storyWear(ctx, play, date);
  const now = scoreCard(ctx, plan, card, parts, wear, ''), then = scoreCard(ctx, plan, storyDraft(ctx, plan.script), parts, wear, '');
  const seen = (l: readonly StoryCombo[]) => l.filter((x) => x.known || play.playbook?.includes(x.id));
  const unit = c.scale * Math.sqrt(6 / Math.max(1, card.length));
  const worth = (s: typeof now) => (s.expect + seen(s.combos).reduce((t, x) => t + x.points, 0) * unit);
  const gain = worth(now) - worth(then), risk = Math.sqrt(now.moments.reduce((t, m) => t + m.risk ** 2, 0));
  const moments = now.moments.map((m): MomentForecast => {
    const v = m.expect / unit;
    const b = ctx.db.story_beats[m.beatId]!;
    const notes = [
      m.home === 'gamble' ? 'a gamble here' : '', m.weakest === 'director' ? 'needs a better director' : m.weakest === 'actor' ? 'needs a stronger actor' : '',
      m.setup < 0 ? 'comes from nowhere' : m.setup > 0 ? 'well set up' : '', (wear[b.id] ?? 0) > 0.6 ? 'seen a lot lately' : (wear[b.id] ?? 0) < -0.45 ? 'fresh' : '',
    ].filter(Boolean);
    return { at: m.at, word: v >= 1 ? 'strong' : v >= -0.3 ? 'solid' : 'weak', notes };
  });
  const same = JSON.stringify(card) === JSON.stringify(storyDraft(ctx, plan.script));
  const wild = risk > 1.6 ? ', and it could go either way' : '';
  return {
    moments, combos: seen(now.combos),
    overall: same ? 'The story as written' : gain > 2 ? `Much stronger than the script${wild}` : gain > 0.7 ? `Stronger than the script${wild}` : gain < -2 ? `Much weaker than the script${wild}` : gain < -0.7 ? `Weaker than the script${wild}` : `About as good as the script${wild}`,
    tone: same || Math.abs(gain) <= 0.7 ? 'plain' : gain > 0 ? 'good' : 'bad',
  };
}

/** A set leak that gives away a moment you booked: words only, on its own dice. Empty for the script's own story. */
export function storyLeak(ctx: SimContext, play: PlaySave, p: Production): string {
  if (!p.story) return '';
  const rng = new Rng(`${play.saveSeed}:spoiler:${p.id}:${p.log?.length ?? 0}`);
  const parts = storyParts(ctx, p.pitch.script, p.cast), lines = p.story.map((s) => storyLine(ctx, parts, s)).filter((x) => x);
  if (!lines.length || !rng.chance(ctx.cfg.story.spoilerShare)) return '';
  return ` ${freshHeadline(ctx.db, rng, 'story_spoiler', { scene: rng.pick(lines) }, new Set())}`;
}

// ─── After release ──────────────────────────────────────────────────────────

/** One moment of a finished film, kept for good. */
export interface ToldMoment {
  segment: StorySegment;
  text: string;
  /** Quality points against what the script had there. Only on moments somebody changed, once stories count. */
  points?: number;
  /** Why, in a sentence. */
  why?: string;
}
/** How a film's story went down. */
export interface StoryReport {
  moments: ToldMoment[];
  /** The whole story against the script's own. */
  total?: number;
  /** What to try next time. */
  advice?: string;
  combos: { id: string; name: string; line: string; good: boolean; found: boolean }[];
  /** Critics with something to say about one moment. */
  voices: { criticId: string; good: boolean; text: string }[];
  /** What the lobby talks about. */
  talk?: string;
}

type Part = 'fit' | 'skill' | 'setup' | 'fresh' | 'luck';

export function storyReport(ctx: SimContext, play: PlaySave, p: Production, plan: FilmPlan, effect: ReturnType<typeof bookedStory>): StoryReport {
  const script = plan.script, parts = storyParts(ctx, script, plan.cast), draft = storyDraft(ctx, script), card = p.story ?? draft;
  const rng = new Rng(`${play.saveSeed}:told:${p.id}`), used = new Set<string>();
  const helm = ctx.db.directors[plan.directorId];
  const who = (x: { name: { first: string; last: string; billing?: string | undefined } } | undefined) => (x ? billedAs(x.name) : 'the cast');
  const words = (at: number) => {
    const s = card[at]!, b = ctx.db.story_beats[s.beatId ?? ''];
    const first = b && rolesOf(b, s.way)[0];
    return { title: script.title, moment: b?.name.toLowerCase() ?? 'moment', director: who(helm), star: who(ctx.db.actors[plan.cast.find((c) => first && c.partId === s.who[first.key])?.personId ?? '']) };
  };
  const say = (key: string, at: number) => freshHeadline(ctx.db, rng, key, words(at), used);
  const moments = card.flatMap((s, at): (ToldMoment & { at: number })[] => {
    const text = storyLine(ctx, parts, s);
    if (!text) return [];
    const m = effect?.booked.moments.find((x) => x.at === at);
    if (!effect || !m || JSON.stringify(s) === JSON.stringify(draft[at])) return [{ at, segment: s.segment, text }];
    const points = Math.round((m.total - (effect.written.moments.find((x) => x.at === at)?.total ?? 0)) * 10) / 10 + 0; // + 0: never minus zero, which a save would lose
    const pieces = (['fit', 'skill', 'setup', 'fresh', 'luck'] as Part[]).map((k) => [k, m[k]] as const);
    const top = pieces.reduce((a, b) => ((points >= 0 ? b[1] > a[1] : b[1] < a[1]) ? b : a));
    const why = say(`story_why_${top[0]}_${points >= 0 ? 'good' : 'bad'}`, at);
    return [{ at, segment: s.segment, text, points, why }];
  });
  const changed = moments.filter((m) => m.points !== undefined);
  const best = changed.reduce<(typeof changed)[number] | undefined>((a, b) => (!a || b.points! > a.points! ? b : a), undefined);
  const worst = changed.reduce<(typeof changed)[number] | undefined>((a, b) => (!a || b.points! < a.points! ? b : a), undefined);
  const wm = worst && worst.points! < 0 ? effect?.booked.moments.find((x) => x.at === worst.at) : undefined;
  const fault = wm && (['fit', 'skill', 'setup', 'fresh', 'luck'] as Part[]).reduce((a, b) => (wm[b] < wm[a] ? b : a));
  const scale = ctx.cfg.story.score.scale * Math.sqrt(6 / Math.max(1, card.length));
  const voices = effect ? activeCritics(ctx, p.release.year).flatMap((k) => {
    const t = criticTaste(ctx, k);
    const at = card.findIndex((s) => s.beatId && effect.content.includes(s.beatId) && (t.loves.includes(s.beatId) || t.hates.includes(s.beatId)));
    if (at < 0) return [];
    const good = t.loves.includes(card[at]!.beatId!);
    return [{ criticId: k.id, good, text: say(good ? 'story_love' : 'story_hate', at) }];
  }).slice(0, 3) : [];
  const loud = best && (!worst || Math.abs(best.points!) >= Math.abs(worst.points!)) ? best : worst;
  return {
    moments: moments.map(({ at: _, ...m }) => m),
    ...(effect ? { total: Math.round(Math.max(-ctx.cfg.story.score.max, Math.min(ctx.cfg.story.score.max, effect.quality)) * 10) / 10 + 0 } : {}),
    ...(fault && worst ? { advice: say(`story_advice_${fault}`, worst.at) } : {}),
    combos: (effect?.booked.combos ?? []).filter((x) => x.beats.some((b) => effect!.content.includes(b)) && Math.abs(x.points * scale) > 0).map((x) => ({ id: x.id, name: x.name, line: x.line, good: x.points > 0, found: !x.known && !play.playbook?.includes(x.id) })),
    voices,
    ...(loud && Math.abs(loud.points!) >= 0.5 ? { talk: say(loud.points! > 0 ? 'story_talk_good' : 'story_talk_bad', loud.at) } : {}),
  };
}
