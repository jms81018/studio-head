/**
 * What booking a story does to films, before any game is played: npx tsx tools/balance/story.ts [films] [year] [path=value ...]
 * Plans come from the simple weekly bot, so casts and directors are ones a studio would really have.
 */
import {
  carefulStory, contextFor, defaultBalance, fillStory, gameContext, playContext, Rng, simplePlan, startGame, storyDraft, storyEffect, storyParts, storyWear, loadPacks, type StoryStyle,
} from '../../engine';
import { fsPackSource } from '../../platform/node/fsPackSource';

const [, , n = '600', y = '1985', ...sets] = process.argv;
const cfg = structuredClone(defaultBalance);
cfg.story.score.enabled = true;
for (const s of sets) { const [k, v] = s.split('='); const ks = k!.split('.'); let o = cfg as unknown as Record<string, unknown>; for (const q of ks.slice(0, -1)) o = o[q] as Record<string, unknown>; o[ks.at(-1)!] = JSON.parse(v!); }
const base = contextFor(await loadPacks(fsPackSource('packs')), cfg);
const studios = Object.keys(base.db.studios);
const kinds = ['reroll', 'crowd', 'critics', 'shock', 'series', 'careful'] as const;
const got = Object.fromEntries(kinds.map((k) => [k, [] as { q: number; a: number; c: number; combos: number }[]]));
for (let i = 0; i < Number(n); i++) {
  const g = startGame(base, studios[i % studios.length]!, Number(y), `st${i}`);
  const ctx = playContext(gameContext(base, g.world), g.play);
  const c = simplePlan(ctx, g.play, 0.5);
  if (!c) continue;
  const plan = { script: c.pitch.script, studioId: g.play.studioId, directorId: c.directorId, cast: c.cast, budget: c.budget, shootDate: g.play.date };
  const draft = storyDraft(ctx, plan.script), parts = storyParts(ctx, plan.script, plan.cast), wear = storyWear(ctx, g.play, c.release);
  for (const k of kinds) {
    const rng = new Rng(`${k}${i}`);
    const card = k === 'careful' ? carefulStory(ctx, plan, draft, wear) : fillStory(ctx, plan.script, draft, parts, rng, k === 'reroll' ? {} : { style: k as StoryStyle });
    const e = storyEffect(ctx, plan, card, wear, `luck${i}`)!;
    const m = Object.values(ctx.db.critics).filter((x) => x.activeFrom <= Number(y) && (x.activeUntil ?? 9999) >= Number(y));
    got[k]!.push({ q: e.quality, a: e.audience, c: m.reduce((t, x) => t + x.influence * (e.critics[x.id] ?? 0), 0) / m.reduce((t, x) => t + x.influence, 0), combos: e.booked.combos.length });
  }
}
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
const max = cfg.story.score.max;
console.log('style     quality   sd   worst  best  over5  at limit  audience critics combos');
for (const [k, l] of Object.entries(got)) {
  const q = l.map((x) => Math.max(-max, Math.min(max, x.q))), m = mean(q), s = [...q].sort((a, b) => a - b);
  console.log(k.padEnd(9), m.toFixed(2).padStart(6), Math.sqrt(mean(q.map((x) => (x - m) ** 2))).toFixed(2).padStart(6), s[Math.floor(s.length * 0.05)]!.toFixed(1).padStart(6), s[Math.floor(s.length * 0.95)]!.toFixed(1).padStart(6),
    `${Math.round(100 * mean(q.map((x) => Number(Math.abs(x) > 5))))}%`.padStart(5), `${Math.round(100 * mean(q.map((x) => Number(Math.abs(x) >= max))))}%`.padStart(7), mean(l.map((x) => x.a)).toFixed(2).padStart(9), mean(l.map((x) => x.c)).toFixed(2).padStart(7), mean(l.map((x) => x.combos)).toFixed(2).padStart(6));
}
