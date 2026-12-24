import { describe, expect, it } from 'vitest';
import {
  absWeek, addPhase, addWorld, canonOf, characterPool, characterStatus, connectWorlds, contextFor, decisionLine, defaultBalance, dropEntry, entryState, joinableWorlds, leadIn, linkEntry, moveEntry, planEntry, playContext, gameContext,
  promiseHype, readSaveFile, settleFate, sharesUniverse, splitWorld, startGame, toSaveFile, universeOfWorld, universesNow, worldOf, type Entry,
} from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const base = contextFor(res, defaultBalance);
const g = startGame(base, 'base:studio.ninth_circle', 1985, 'shared', undefined, { characterRights: 'off' });
const ctx = playContext(gameContext(base, g.world), g.play), play = g.play;
const worlds = joinableWorlds(ctx, play).map((w) => w.id);
const from = (w: string) => characterPool(ctx, play).find((c) => worldOf(ctx, play, c.id) === w)!.id;
const lodestar = universesNow(ctx, play).find((u) => u.id === 'base:universe.lodestar')!;
const [a, b] = lodestar.worlds as [string, string];
const loner = worlds.find((w) => !universeOfWorld(ctx, play, w))!;

describe('universes of our own', () => {
  it('start as the pack has them', () => {
    expect(sharesUniverse(ctx, play, [from(a)], [from(b)])).toBe(true);
    expect(sharesUniverse(ctx, play, [from(a)], [from(loner)])).toBe(false);
  });
  it('can be joined, split and joined again, and each is a turning point', () => {
    const joined = connectWorlds(ctx, play, 'Night City', [a, loner]);
    expect(sharesUniverse(ctx, joined, [from(a)], [from(loner)])).toBe(true);
    expect(sharesUniverse(ctx, joined, [from(a)], [from(b)])).toBe(false);
    expect(decisionLine(joined.decisions!.at(-1)!)).toMatch(/^Night City joins /);
    const own = joined.universes!.own[0]!.id;
    expect(sharesUniverse(ctx, addWorld(ctx, joined, own, b), [from(loner)], [from(b)])).toBe(true);
    const apart = splitWorld(ctx, joined, a);
    expect(universeOfWorld(ctx, apart, a)).toBeUndefined();
    expect(play.universes).toBeUndefined();
    expect(() => connectWorlds(ctx, joined, 'night city', [a, b])).toThrow(/already/);
    expect(() => connectWorlds(ctx, play, 'Solo', [a])).toThrow(/two/);
  });
  it('needs the rights to every world', () => {
    const strict = startGame(base, 'base:studio.sable_finch', 1985, 'strict'), c = playContext(gameContext(base, strict.world), strict.play);
    expect(joinableWorlds(c, strict.play).length).toBeLessThan(worlds.length);
    expect(() => connectWorlds(c, strict.play, 'Stolen', [a, b])).toThrow(/rights/);
  });
  it('another corner of a universe carries over, but less than the same people', () => {
    const now = absWeek(play.date), e: Entry = { id: 'x', kind: 'film', title: 'X', week: now - 5, characters: [from(a)], state: 'out', liked: 1, seen: 1 };
    const s = (who: string) => leadIn(ctx, play, g.world, [who], now, undefined, [e])?.strength ?? 0;
    expect(s(from(b))).toBeGreaterThan(0);
    expect(s(from(b))).toBeCloseTo(s(from(a)) * defaultBalance.tv.links.universe);
    expect(s(from(loner))).toBe(0);
  });
});

describe('phases', () => {
  it('are a plan that follows what really happens', () => {
    let p = addPhase(connectWorlds(ctx, play, 'Night City', [a, loner]), 'made:universe.u1', '');
    p = planEntry(planEntry(p, 'made:universe.u1', 0, { title: 'First', year: 1986 }), 'made:universe.u1', 0, { title: 'Second', year: 1984 });
    const l = (q = p) => q.universes!.own[0]!.phases[0]!.entries;
    expect(l().map((e) => entryState(p, e).state)).toEqual(['idea', 'late']);
    expect(l(moveEntry(p, 'made:universe.u1', 0, 1, -1)).map((e) => e.title)).toEqual(['Second', 'First']);
    expect(l(dropEntry(p, 'made:universe.u1', 0, 0)).map((e) => e.title)).toEqual(['Second']);
    expect(entryState(p, l(linkEntry(p, 'made:universe.u1', 0, 0, 'nothing'))[0]!).state).toBe('gone');
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(p, res.packs, 't', 'l', g.world))), res.packs).save.play;
    expect(back.universes).toEqual(p.universes);
  });
});

describe('a fate settled off screen', () => {
  it('changes who is alive, and stands as a broken promise', () => {
    const who = characterPool(ctx, play).find((c) => characterStatus(ctx, play, c.id).status === 'alive')!.id, dead = settleFate(ctx, play, who, 'dead');
    expect(characterStatus(ctx, dead, who).status).toBe('dead');
    expect(characterStatus(ctx, play, who).status).toBe('alive');
    expect(canonOf(dead).promises.at(-1)).toMatchObject({ state: 'broken', characters: [who] });
    expect(promiseHype(ctx, dead, [who], absWeek(play.date) + 10)).toBe(0);
    const on = { ...ctx, cfg: { ...ctx.cfg, story: { ...ctx.cfg.story, promises: { ...ctx.cfg.story.promises, enabled: true } } } };
    expect(promiseHype(on, dead, [who], absWeek(play.date) + 10)).toBeLessThan(0);
    expect(characterStatus(ctx, settleFate(ctx, dead, who, 'alive'), who).status).toBe('alive');
    expect(() => settleFate(ctx, dead, who, 'dead')).toThrow(/already/);
  });
});
