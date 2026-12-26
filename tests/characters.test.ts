import { describe, expect, it } from 'vitest';
import {
  advanceWeek, characterLock, characterPool, characterProfile, characterStatus, contextFor, createCharacter, crossoverSources, defaultBalance, dressCast, gameContext, greenlight, greenlightProblems,
  partsWith, playContext, promotable, promoteCharacter, readSaveFile, rightsNote, scriptParts, simplePlan, startGame, storyDraft, storyLine, storyParts, studioPack, toSaveFile,
  type FilmChoices, type Game,
} from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
// What known characters sell is tested in rightsDeals.test.ts; here it is off, so everything else must stay the same.
const base = contextFor(res, { ...defaultBalance, characters: { ...defaultBalance.characters, pull: { ...defaultBalance.characters.pull, enabled: false } } });
const STUDIO = 'base:studio.ninth_circle';
const start = (rights: 'on' | 'off' = 'off') => startGame(base, STUDIO, 1985, 'pool', undefined, { characterRights: rights });
const ctxOf = (g: Game) => playContext(gameContext(base, g.world), g.play);
const planFor = (g: Game): FilmChoices => simplePlan(ctxOf(g), g.play)!;
/** The film's plan with these characters in its first parts. */
const dressed = (g: Game, c: FilmChoices, ids: string[]): FilmChoices => {
  const picks = Object.fromEntries(c.cast.slice(0, ids.length).map((x, i) => [x.partId!, ids[i]!]));
  return { ...c, cast: dressCast(ctxOf(g), g.play, c.pitch.script, c.cast, picks).filter((x) => x !== null) };
};
const play = (g: Game, c: FilmChoices, weeks = 90) => {
  let game = greenlight(gameContext(base, g.world), g, c).game;
  for (let i = 0; i < weeks; i++) game = advanceWeek(gameContext(base, game.world), game).game;
  return game;
};
const filmOf = (g: Game) => g.world.films.find((f) => f.id === `${studioPack(STUDIO)}:film.${g.play.saveSeed}-${g.play.films[0]!.id}`)!;

const g0 = start();
const plan = planFor(g0);
const pool = characterPool(ctxOf(g0), g0.play);
const sources = [...new Set(pool.flatMap((c) => c.source?.id ?? []))];
const two = sources.slice(0, 2).map((s) => pool.find((c) => c.source?.id === s)!);
const plain = play(g0, plan);
const crossed = play(g0, dressed(g0, plan, two.map((c) => c.id)));

describe('characters in a film', () => {
  it('change the credits and nothing else', () => {
    expect(crossed.play.cash).toBe(plain.play.cash);
    const bare = (g: Game) => g.world.films.map((f) => ({ ...f, credits: f.credits.map(({ characterId: _c, as: _a, ...c }) => c) }));
    expect(bare(crossed)).toEqual(bare(plain));
    expect(filmOf(crossed).credits.filter((c) => c.characterId).map((c) => [c.characterId, c.as])).toEqual(two.map((c) => [c.id, c.name]));
  });
  it('make a crossover when they come from different sources', () => {
    expect(crossoverSources(ctxOf(g0), g0.play, two.map((c) => c.id))).toHaveLength(2);
    expect(crossoverSources(ctxOf(g0), g0.play, [two[0]!.id, two[0]!.id])).toEqual([]);
    const news = (g: Game) => g.world.chronicle.weekly.map((e) => e.text);
    const extra = news(crossed).filter((t) => !news(plain).includes(t));
    expect(extra.some((t) => two.every((c) => t.includes(c.source!.name)))).toBe(true);
    expect(extra.some((t) => /\{|undefined/.test(t))).toBe(false);
  });
  it('take the part without moving its tier, and give it back', () => {
    const ctx = ctxOf(g0), s = plan.pitch.script, own = scriptParts(ctx, s), id = own[0]!.id;
    const parts = partsWith(ctx, g0.play, s, { [id]: two[0]!.id });
    expect(parts.map((p) => p.role)).toEqual(own.map((p) => p.role));
    expect(parts[0]!.character.name).toBe(two[0]!.name);
    const worn = dressCast(ctx, g0.play, s, plan.cast, { [id]: two[0]!.id });
    expect(worn[0]).toMatchObject({ characterId: two[0]!.id, as: two[0]!.name });
    expect(dressCast(ctx, g0.play, s, worn, {})).toEqual(plan.cast);
  });
  it('go by their own name in the story', () => {
    const ctx = ctxOf(g0), s = plan.pitch.script, c = dressed(g0, plan, [two[0]!.id]);
    const said = (cast: FilmChoices['cast']) => storyDraft(ctx, s).map((x) => storyLine(ctx, storyParts(ctx, s, cast), x)).join(' ');
    const was = scriptParts(ctx, s).find((p) => p.id === c.cast[0]!.partId)!.character.name;
    expect(said(plan.cast).replaceAll(was, two[0]!.name)).toBe(said(c.cast));
  });
});

describe('rights', () => {
  const g = start('on'), ctx = ctxOf(g);
  it('lock what another company owns, and open everything when switched off', () => {
    const locked = characterPool(ctx, g.play).filter((c) => characterLock(ctx, g.play, c.id));
    const ours = characterPool(ctx, g.play).filter((c) => !characterLock(ctx, g.play, c.id));
    expect(locked.length).toBeGreaterThan(0);
    expect(ours.length).toBeGreaterThan(0);
    expect(rightsNote(ctx, g.play, locked[0]!.id)).toMatch(/owns them/);
    const c = planFor(g);
    expect(greenlightProblems(gameContext(base, g.world), g.play, dressed(g, c, [locked[0]!.id])).join()).toContain("isn't ours to use");
    expect(greenlightProblems(gameContext(base, g.world), g.play, dressed(g, c, [ours[0]!.id])).join()).not.toContain('ours to use');
    expect(characterPool(ctxOf(g0), g0.play).every((x) => !characterLock(ctxOf(g0), g0.play, x.id))).toBe(true);
  });
  it('never let one character take two parts', () => {
    expect(greenlightProblems(gameContext(base, g0.world), g0.play, dressed(g0, plan, [two[0]!.id, two[0]!.id])).join()).toContain('two parts');
  });
});

describe('making characters', () => {
  it('adds one of ours, once', () => {
    const c = createCharacter(ctxOf(g0), g0.play, { name: 'Captain Testcase', archetype: 'hero', traits: ['stoic'], description: '' });
    expect(characterPool(ctxOf(g0), c.play).some((x) => x.id === c.id)).toBe(true);
    expect(rightsNote(ctxOf(g0), { ...c.play, settings: {} }, c.id)).toBe('Ours');
    expect(() => createCharacter(ctxOf(g0), c.play, { name: 'captain testcase', archetype: 'hero', traits: [], description: '' })).toThrow(/already/);
    expect(() => createCharacter(ctxOf(g0), g0.play, { name: ' ', archetype: 'hero', traits: [], description: '' })).toThrow();
  });
  it('grows one from a film, with that film on their page, and survives a save', () => {
    const film = filmOf(plain), as = promotable(plain.play, film)[0]!;
    const out = promoteCharacter(ctxOf(plain), plain.play, film, as);
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(out.play, res.packs, 't', 'l', plain.world))), res.packs).save;
    expect(back.play.characters).toEqual(out.play.characters);
    const p = characterProfile(ctxOf(plain), back.play, plain.world, out.id)!;
    expect(p.films.map((f) => f.film.id)).toEqual([film.id]);
    expect(p.players).toHaveLength(1);
    expect(promotable(out.play, film)).not.toContain(as);
  });
});

describe('a character’s life', () => {
  const beat = Object.values(res.db.story_beats).find((b) => b.id === 'base:beat.major_death')!;
  const c = dressed(g0, plan, two.map((x) => x.id));
  const story = storyDraft(ctxOf(g0), plan.pitch.script).map((s, i) => (i === 1 ? { ...s, beatId: beat.id, way: 2, who: { a: c.cast[0]!.partId! } as Record<string, string> } : { ...s, beatId: null, who: {} as Record<string, string>, way: 0 }));
  it('ends only when you book it', () => {
    expect(characterStatus(ctxOf(crossed), crossed.play, two[0]!.id).status).toBe(res.db.characters[two[0]!.id]!.startState.status);
    const dead = play(g0, { ...c, story });
    expect(characterStatus(ctxOf(dead), dead.play, two[0]!.id)).toMatchObject({ status: 'dead', event: { title: plan.pitch.script.title } });
    expect(characterStatus(ctxOf(dead), dead.play, two[1]!.id).status).not.toBe('dead');
  });
  it('shows a popularity between 0 and 100 for every year', () => {
    for (const x of characterPool(ctxOf(crossed), crossed.play)) {
      const p = characterProfile(ctxOf(crossed), crossed.play, crossed.world, x.id)!;
      expect(p.popularity.at(-1)!.year).toBe(crossed.play.date.year);
      expect(p.popularity.every((y) => y.value >= 0 && y.value <= 100)).toBe(true);
    }
  });
});
