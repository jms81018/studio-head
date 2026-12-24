import { describe, expect, it } from 'vitest';
import {
  advanceWeek, defaultBalance, directorPitch, fillStory, gameContext, generatePitch, greenlight, playContext, readSaveFile, Rng, scoredBeats, scoredOn, simplePlan, startGame, storyDraft, storyLine,
  storyParts, storyProblems, storyShape, storySlotFor, toSaveFile, type Game, type SimContext, type StoryCard, type StoryStyle,
} from '../engine';
import { loadBase } from './helpers';

const { db, currencyYears, packs } = await loadBase();
const ctx: SimContext = { cfg: defaultBalance, db, currencyYears };
const rng = new Rng('story');
const scripts = Array.from({ length: 400 }, () => generatePitch(ctx, rng).script);
const styles: StoryStyle[] = ['crowd', 'critics', 'shock', 'series'];

describe('a script arrives with a story', () => {
  it('that makes sense, fits its size and is always the same', () => {
    for (const s of scripts) {
      const card = storyDraft(ctx, s), parts = storyParts(ctx, s);
      expect(card.map((x) => x.segment)).toEqual(storyShape(ctx, s.scope));
      expect(storyProblems(ctx, s, card, parts)).toEqual([]);
      expect(storyDraft(ctx, s)).toEqual(card);
      for (const x of card) expect(storyLine(ctx, parts, x)).not.toMatch(/[{}]/);
    }
    expect(storyShape(ctx, 0.5)).toHaveLength(5); expect(storyShape(ctx, 2.2)).toHaveLength(9);
  });

  it('worth nothing: none of today\'s scored beats are in it', () => {
    expect(scoredBeats(ctx)).toHaveLength(8);
    for (const s of scripts) expect(scoredOn(ctx, storyDraft(ctx, s))).toEqual([]);
  });
});

describe('quick fill', () => {
  it('keeps what is locked, leans to its style and never books too many scored beats', () => {
    const lean = (style: StoryStyle | undefined, want: StoryStyle) => {
      let hit = 0, all = 0;
      for (const s of scripts.slice(0, 200)) {
        const card = storyDraft(ctx, s), parts = storyParts(ctx, s);
        const out = fillStory(ctx, s, card, parts, new Rng(`f:${s.id}`), { keep: new Set([0, 3]), scored: true, ...(style ? { style } : {}) });
        expect(out[0]).toEqual(card[0]); expect(out[3]).toEqual(card[3]);
        expect(storyProblems(ctx, s, out, parts)).toEqual([]);
        expect(scoredOn(ctx, out).length).toBeLessThanOrEqual(defaultBalance.beats.free);
        for (const x of out) if (x.beatId) { all++; hit += Number(db.story_beats[x.beatId]!.styles.includes(want)); }
      }
      return hit / all;
    };
    for (const s of styles) expect(lean(s, s)).toBeGreaterThan(lean(undefined, s) + 0.1);
  });
});

describe('people in the story', () => {
  const s = scripts.find((x) => storyShape(ctx, x.scope).length === 7 && x.genre === 'base:genre.action')!;
  const parts = storyParts(ctx, s);
  const slot = (segment: StoryCard[number]['segment'], beat: string, who: Record<string, string>, way = 0) => ({ segment, beatId: `base:beat.${beat}`, who, way });

  it('the dead stay dead, unless they come back', () => {
    const dead = slot('middle', 'mentors_death', { a: 'p2', b: 'p1', c: 'p3' });
    const say = (card: StoryCard) => storyProblems(ctx, s, card, parts).map((p) => p.text).join();
    expect(say([dead, slot('climax', 'duel', { a: 'p1', b: 'p2' })])).toMatch(/already dead/);
    expect(say([dead, slot('credits', 'returning_face', { a: 'p2' })])).toBe('');
    expect(say([slot('climax', 'duel', { a: 'p1', b: 'p1' })])).toMatch(/two people/);
  });

  it('romance is for grown-up characters', () => {
    for (const b of Object.values(db.story_beats)) if (b.category === 'romance') expect(b.roles.every((r) => r.adult)).toBe(true);
    const young = parts.map((p) => (p.id === 'p1' ? { ...p, character: { ...p.character, age: { min: 16, max: 20 } } } : p));
    expect(storyProblems(ctx, s, [slot('ending', 'together', { a: 'p1', b: 'p2' })], young)[0]!.text).toMatch(/too young/);
    expect(Object.values(storySlotFor(ctx, s, [{ segment: 'ending', beatId: null, who: {}, way: 0 }], 0, db.story_beats['base:beat.together']!, young, 0)!.who)).not.toContain('p1');
  });

  it('the director suggests one change that works', () => {
    for (const d of Object.values(db.directors).slice(0, 20)) {
      const card = storyDraft(ctx, s), idea = directorPitch(ctx, s, card, parts, d, { year: 1985, week: 1 });
      if (idea) expect(storyProblems(ctx, s, card.map((x, i) => (i === idea.at ? idea.slot : x)), parts)).toEqual([]);
    }
  });
});

describe('a booked story in the game', () => {
  const play = (rebook: boolean) => {
    let g: Game = startGame(ctx, 'base:studio.ninth_circle', 1985, 'booked');
    const base = gameContext(ctx, g.world), plan = simplePlan(playContext(base, g.play), g.play)!;
    const s = plan.pitch.script, parts = storyParts(base, s, plan.cast);
    const story = fillStory(base, s, storyDraft(base, s), parts, new Rng('x'), { style: 'shock' });
    const r = greenlight(base, g, rebook ? { ...plan, story, beatIds: scoredOn(base, story) } : plan);
    g = r.game;
    for (let i = 0; i < 40; i++) g = advanceWeek(gameContext(ctx, g.world), g).game;
    return { g, story, id: r.production.id };
  };
  it('is saved, and moments that only tell the story change nothing else', () => {
    const a = play(false), b = play(true);
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(b.g.play, packs, 'now', 'test', b.g.world))), packs).save.play;
    expect(back.slate.find((p) => p.id === b.id)!.story).toEqual(b.story);
    const strip = (g: Game) => JSON.stringify({ ...g.play, slate: g.play.slate.map(({ story: _, ...p }) => p) });
    expect(strip(b.g)).toBe(strip(a.g));
  });
});
