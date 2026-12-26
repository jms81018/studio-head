import { describe, expect, it } from 'vitest';
import {
  advanceWeek, carefulStory, combosOn, defaultBalance, directorPitch, fillStory, simulateFilm, storyEffect, storyWear, gameContext, generatePitch, greenlight, playContext, readSaveFile, Rng, scoredBeats, scoredOn, simplePlan, startGame, storyDraft, storyLine,
  storyParts, storyProblems, storyShape, storySlotFor, toSaveFile, type Game, type SimContext, type StoryCard, type StoryStyle,
} from '../engine';
import { loadBase } from './helpers';

const { db, currencyYears, packs } = await loadBase();
const ctx: SimContext = { cfg: defaultBalance, db, currencyYears };
/** The game with story scoring off, to show what it leaves alone. */
const unscored: SimContext = { ...ctx, cfg: { ...defaultBalance, story: { ...defaultBalance.story, score: { ...defaultBalance.story.score, enabled: false } } } };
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
    let g: Game = startGame(unscored, 'base:studio.ninth_circle', 1985, 'booked');
    const base = gameContext(unscored, g.world), plan = simplePlan(playContext(base, g.play), g.play)!;
    const s = plan.pitch.script, parts = storyParts(base, s, plan.cast);
    const story = fillStory(base, s, storyDraft(base, s), parts, new Rng('x'), { style: 'shock' });
    const r = greenlight(base, g, rebook ? { ...plan, story, beatIds: scoredOn(base, story) } : plan);
    g = r.game;
    for (let i = 0; i < 40; i++) g = advanceWeek(gameContext(unscored, g.world), g).game;
    return { g, story, id: r.production.id };
  };
  it('is saved, and moments that only tell the story change nothing else while scoring is off', () => {
    const a = play(false), b = play(true);
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(b.g.play, packs, 'now', 'test', b.g.world))), packs).save.play;
    expect(back.slate.find((p) => p.id === b.id)!.story).toEqual(b.story);
    // The report tells the booked story; everything that counts must match.
    const strip = (g: Game) => JSON.stringify({ ...g.play, slate: g.play.slate.map(({ story: _, told: __, ...p }) => p), films: g.play.films.map(({ told: _, ...f }) => f) });
    expect(strip(b.g)).toBe(strip(a.g));
  });
});

describe('what a booked story is worth', () => {
  const on = ctx;
  it('is on, at the half strength that was approved', () => expect(on.cfg.story.score).toMatchObject({ enabled: true, scale: 0.25, max: 8 }));
  const max = on.cfg.story.score.max;
  const set = (seed: string) => {
    const g = startGame(on, Object.keys(db.studios)[seed.length % 12]!, 1985, seed), pc = playContext(gameContext(on, g.world), g.play), p = simplePlan(pc, g.play, 0.5);
    if (!p) return [];
    const plan = { script: p.pitch.script, studioId: g.play.studioId, directorId: p.directorId, cast: p.cast, budget: p.budget, shootDate: g.play.date };
    return [{ g, pc, p, plan, draft: storyDraft(pc, plan.script), parts: storyParts(pc, plan.script, plan.cast), wear: storyWear(pc, g.play, p.release) }];
  };
  const all = Array.from({ length: 120 }, (_, i) => set(`w${'x'.repeat(i % 12)}${i}`)).flat();

  it('the script\'s own story is worth exactly nothing', () => {
    for (const x of all) {
      expect(storyEffect(x.pc, x.plan, x.draft, x.wear, 's')).toMatchObject({ quality: 0, audience: 0, content: [] });
      expect(storyEffect(x.pc, x.plan, undefined, x.wear, 's')).toBeUndefined();
    }
  });

  it('a careless reroll averages nothing; care pays, within the limit', () => {
    const mean = (f: (x: (typeof all)[number], i: number) => StoryCard) => all.reduce((t, x, i) => t + storyEffect(x.pc, x.plan, f(x, i), x.wear, `s${i}`)!.quality, 0) / all.length;
    expect(Math.abs(mean((x, i) => fillStory(x.pc, x.plan.script, x.draft, x.parts, new Rng(`r${i}`))))).toBeLessThan(0.9);
    const care = mean((x) => carefulStory(x.pc, x.plan, x.draft, x.wear));
    expect(care).toBeGreaterThan(1.5); expect(care).toBeLessThan(5);
    for (const x of all.slice(0, 10)) {
      const r = (q: number) => simulateFilm(x.pc, { plan: x.plan, beatIds: [], release: { date: x.p.release, marketing: x.p.marketing }, competitors: [], ...(q ? { story: { quality: q, audience: 0, critics: {}, content: [] } } : {}) }, new Rng('q')).finalQuality;
      expect(Math.abs(r(50) - r(0))).toBeLessThanOrEqual(max + 1);
    }
  });

  it('every reference in the combinations works, and a pair proves itself', () => {
    const s = scripts.find((x) => x.genre === 'base:genre.horror' && storyShape(ctx, x.scope).length >= 5)!;
    const at = (segment: StoryCard[number]['segment'], b: string) => ({ segment, beatId: `base:beat.${b}`, who: {}, way: 0 });
    expect(combosOn(ctx, [at('climax', 'final_girl'), at('climax', 'unmasked')]).map((c) => c.name)).toEqual(['Classic slasher']);
    expect(combosOn(ctx, storyDraft(ctx, s)).every((c) => c.beats.length > 1)).toBe(true);
  });

  it('tires of what everyone is doing, your own films included', () => {
    const { g, pc, p } = all[0]!, id = 'base:beat.duel', before = storyWear(pc, g.play, p.release);
    expect(Math.max(...Object.values(before))).toBeGreaterThan(0.3); expect(Math.min(...Object.values(before))).toBeLessThan(-0.2);
    const film = { release: { year: p.release.year, week: 1 }, moments: [id] } as (typeof g.play.films)[number];
    expect(storyWear(pc, { ...g.play, films: [film] }, p.release)[id]!).toBeGreaterThan(before[id]! + 0.3);
  });

  it('in a game: untouched films are identical with scoring on, and a booked one gets a report', () => {
    const run = (c: SimContext, rebook: boolean) => {
      let g = startGame(c, 'base:studio.ninth_circle', 1985, 'rep'), n = 0;
      while (g.play.films.length < 3) {
        const b = gameContext(c, g.world), pc = playContext(b, g.play), p = n < 3 ? simplePlan(pc, g.play) : null;
        if (p) { n++; const story = rebook ? fillStory(pc, p.pitch.script, storyDraft(pc, p.pitch.script), storyParts(pc, p.pitch.script, p.cast), new Rng(`b${n}`), { style: 'shock' }) : undefined; g = greenlight(b, g, story ? { ...p, story } : p).game; }
        g = advanceWeek(b, g).game;
      }
      return g;
    };
    const strip = (g: Game) => JSON.stringify([g.play.cash, g.play.statChanges, g.play.films.map(({ moments: _, told: __, ...f }) => f)]);
    const off = run(unscored, false), untouched = run(on, false), booked = run(on, true);
    expect(strip(untouched)).toBe(strip(off));
    for (const f of untouched.play.films) expect(f.told!.total).toBeUndefined();
    for (const f of booked.play.films) {
      expect(f.told!.total).toBeDefined(); expect(Math.abs(f.told!.total!)).toBeLessThanOrEqual(max);
      expect(f.told!.moments.some((m) => m.points !== undefined && m.why)).toBe(true);
      expect(JSON.stringify(f.told)).not.toMatch(/[{]\w+[}]/);
    }
    expect(readSaveFile(JSON.parse(JSON.stringify(toSaveFile(booked.play, packs, 'now', 'test', booked.world))), packs).save.play.films[0]!.told).toEqual(booked.play.films[0]!.told);
  });
});
