import { describe, expect, it } from 'vitest';
import {
  absWeek, advanceWeek, bondsOf, canonOf, characterPool, characterStatus, contextFor, deadProblems, defaultBalance, dressCast, fillStory, fromAbsWeek, gameContext, greenlight, greenlightProblems, openPromises,
  playContext, promiseHype, promisePeople, promisesKeptBy, promoteCharacter, promotable, readSaveFile, Rng, simplePlan, startGame, storyDraft, storyParts, studioCalendar, studioPack, toSaveFile,
  type FilmChoices, type Game, type SimContext, type StoryCard,
} from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const base = contextFor(res, defaultBalance);
const STUDIO = 'base:studio.ninth_circle';
const g0 = startGame(base, STUDIO, 1985, 'canon_f', undefined, { characterRights: 'off' });
const ctxOf = (g: Game, b: SimContext = base) => playContext(gameContext(b, g.world), g.play);
const weeks = (g: Game, n: number, b: SimContext = base) => { for (let i = 0; i < n; i++) g = advanceWeek(gameContext(b, g.world), g).game; return g; };
const [one, two] = characterPool(ctxOf(g0), g0.play).filter((c) => c.playingAge.min >= 18).slice(0, 2).map((c) => c.id) as [string, string];
const beat = (s: string) => res.db.story_beats[`base:beat.${s}`]!;

/** A film with these characters and these moments (segment of the slot, beat, who, way). */
function plan(g: Game, ids: string[], moments: [string, string[], number?][]): FilmChoices {
  const ctx = ctxOf(g), c = simplePlan(ctx, g.play)!;
  const cast = dressCast(ctx, g.play, c.pitch.script, c.cast, Object.fromEntries(c.cast.slice(0, ids.length).map((x, i) => [x.partId!, ids[i]!]))).filter((x) => x !== null);
  const story: StoryCard = storyDraft(ctx, c.pitch.script).map((s) => ({ ...s, beatId: null, who: {}, way: 0 }));
  for (const [slug, who, way = 0] of moments) {
    const b = beat(slug), at = story.findIndex((s) => !s.beatId && b.segments.includes(s.segment));
    expect(at, slug).toBeGreaterThanOrEqual(0);
    story[at] = { segment: story[at]!.segment, beatId: b.id, way, who: Object.fromEntries(b.roles.slice(0, who.length).map((r, i) => [r.key, cast[ids.indexOf(who[i]!)]!.partId!])) };
  }
  return { ...c, cast, ...(moments.length ? { story } : {}) };
}
const make = (g: Game, c: FilmChoices, b: SimContext = base) => {
  let game = greenlight(gameContext(b, g.world), g, c).game;
  const p = game.play.slate.at(-1)!;
  game = weeks(game, absWeek(p.release) - absWeek(game.play.date), b);
  return { game, id: p.id, title: p.pitch.script.title };
};
const later = (g: Game, n: number): Game => ({ ...g, play: { ...g.play, date: fromAbsWeek(absWeek(g.play.date) + n) } });

const first = make(g0, plan(g0, [one, two], [['duel', [one, two]], ['sequel_setup', [one]]]));

describe('what a film leaves behind', () => {
  it('nothing, when the script’s own story is left alone', () => {
    expect(make(g0, plan(g0, [one, two], [])).game.play.canon).toBeUndefined();
  });
  it('who stands where, seen from both sides', () => {
    const ctx = ctxOf(first.game);
    expect(bondsOf(ctx, first.game.play, one).find((b) => b.with === two)).toMatchObject({ kind: 'enemy', title: first.title });
    expect(bondsOf(ctx, first.game.play, two).find((b) => b.with === one)).toMatchObject({ kind: 'enemy' });
  });
  it('a promise, with a date on the calendar, and all of it in the save', () => {
    const [p] = openPromises(first.game.play);
    expect(p).toMatchObject({ title: first.title, state: 'open', characters: [one, two] });
    expect(studioCalendar(ctxOf(first.game), first.game.play, p!.due, p!.due + 1).some((e) => e.kind === 'promise')).toBe(true);
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(first.game.play, res.packs, 't', 'l', first.game.world))), res.packs).save.play;
    expect(back.canon).toEqual(first.game.play.canon);
  });
});

describe('promises', () => {
  it('are kept by a film with any of those people', () => {
    expect(promisesKeptBy(first.game.play, [two])).toHaveLength(1);
    const g = make(first.game, plan(first.game, [two], [])).game;
    expect(canonOf(g.play).promises[0]).toMatchObject({ state: 'kept' });
    expect(g.world.chronicle.weekly.some((e) => e.text.includes(first.title) && /picks up|left hanging|keeps its word/.test(e.text))).toBe(true);
  });
  it('are kept by someone promoted out of the film', () => {
    const g = make(g0, plan(g0, [], [])).game;
    const film = g.world.films.find((f) => f.id === `${studioPack(STUDIO)}:film.${g.play.saveSeed}-p${g.play.films[0]?.id?.slice(1) ?? g.play.slate[0]!.id.slice(1)}`)!;
    const kept = promoteCharacter(ctxOf(g), g.play, film, promotable(g.play, film)[0]!);
    const id = film.id.split('-').at(-1)!;
    expect(promisePeople(kept.play, { id, filmId: id, title: '', text: '', characters: [], made: 0, due: 0, state: 'open' })).toEqual([kept.id]);
  });
  it('remind you, then break', () => {
    const p = openPromises(first.game.play)[0]!;
    const near = later(first.game, p.due - absWeek(first.game.play.date) - defaultBalance.story.promises.remindWeeks - 1);
    expect(weeks(near, 1).play.inbox.filter((i) => i.kind === 'story')).toHaveLength(1);
    const over = weeks(later(first.game, p.due - absWeek(first.game.play.date) - 1), 1);
    expect(canonOf(over.play).promises[0]).toMatchObject({ state: 'broken' });
    expect(over.play.inbox.filter((i) => i.kind === 'story').every((i) => !/undefined|\{|\.\./.test(i.title + i.body))).toBe(true);
  });
  it('move nothing while the reaction is off, and only the next film when it is on', () => {
    const on: SimContext = { ...base, cfg: { ...base.cfg, story: { ...base.cfg.story, promises: { ...base.cfg.story.promises, enabled: true } } } };
    const week = absWeek(first.game.play.date);
    expect(promiseHype(base, first.game.play, [one], week)).toBe(0);
    expect(promiseHype(on, first.game.play, [one], week)).toBe(defaultBalance.story.promises.kept);
    expect(promiseHype(on, first.game.play, ['x'], week)).toBe(0);
    const broken = { ...first.game.play, canon: { bonds: [], promises: canonOf(first.game.play).promises.map((p) => ({ ...p, state: 'broken' as const, week })) } };
    expect(promiseHype(on, broken, [one], week)).toBe(defaultBalance.story.promises.broken);
    const after = { ...broken, canon: { bonds: [], promises: broken.canon.promises.map((p) => ({ ...p, forgiven: true as const })) } };
    expect(promiseHype(on, after, [one], week)).toBe(0);
  });
});

describe('the dead', () => {
  const g = make(g0, plan(g0, [one, two], [['major_death', [one], 2]])).game;
  it('can’t just turn up', () => {
    expect(characterStatus(ctxOf(g), g.play, one).status).toBe('dead');
    const again = plan(g, [one], []);
    expect(greenlightProblems(gameContext(base, g.world), g.play, again).join()).toMatch(/is dead since/);
    expect(deadProblems(ctxOf(g), g.play, again.cast)).toHaveLength(1);
  });
  it('come back when the story brings them back', () => {
    const c = plan(g, [one], [['back_from_dead', [one]]]);
    expect(greenlightProblems(gameContext(base, g.world), g.play, c).join()).not.toMatch(/is dead/);
    // Too late: they have already been in the film by then.
    const late = plan(g, [one], [['ordinary_day', [one]], ['returning_face', [one]]]);
    expect(greenlightProblems(gameContext(base, g.world), g.play, late).join()).toMatch(/is dead/);
    const back = make(g, c).game;
    expect(characterStatus(ctxOf(back), back.play, one).status).toBe('alive');
  });
});

it('nobody returns from the dead by accident', () => {
  const ctx = ctxOf(g0), s = simplePlan(ctx, g0.play)!.pitch.script, parts = storyParts(ctx, s);
  for (let i = 0; i < 200; i++) {
    const card = fillStory(ctx, { ...s, id: `t:${i}` }, storyDraft(ctx, s), parts, new Rng(`c${i}`), { style: 'series' });
    expect(card.some((x) => x.beatId && res.db.story_beats[x.beatId]!.byHand)).toBe(false);
  }
});
