import { describe, expect, it } from 'vitest';
import {
  characterLock, contextFor, defaultBalance, dressCast, gameContext, greenlight, greenlightProblems, holderView, holdersYear, knownMultiplier, knownPull, noteHolders, offerForRights, playContext, readSaveFile, rightsAsk, rightsProblem,
  rightsMap, simplePlan, startGame, toSaveFile, type FilmChoices, type PlaySave, type SimContext,
} from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const cfg = structuredClone(defaultBalance);
const none = structuredClone(defaultBalance);
none.rights.deals.enabled = none.characters.pull.enabled = false;
const on = contextFor(res, cfg), off = contextFor(res, none);
const g = startGame(on, 'base:studio.ninth_circle', 1985, 'deals'), ctx = playContext(gameContext(on, g.world), g.play);
const P = (id: string) => ctx.db.properties[`base:property.${id}`]!;
const quasar = P('moon_miner'), comet = P('humphrey_bean'), girl = 'base:character.humphrey_bean', nightdial = P('nightdial');
const one = { kind: 'license', films: 1, years: 3 } as const;
const buy = (play: PlaySave, p = comet, t: { kind: 'license' | 'owned'; films: number; years: number } = one, c: SimContext = ctx) => offerForRights(c, play, g.world, p.id, { ...t, fee: rightsAsk(c, play, g.world, p, t) });
const plan = (play: PlaySave): FilmChoices => { const p = simplePlan(ctx, play) as FilmChoices; return { ...p, cast: dressCast(ctx, play, p.pitch.script, p.cast, { [p.cast[0]!.partId!]: girl }).map((x) => x!) }; };

describe('buying rights', () => {
  it('can be off, and says why something can’t be bought', () => {
    expect(rightsProblem(playContext(gameContext(off, g.world), g.play), g.play, comet)).toMatch(/for sale/);
    expect(rightsProblem(ctx, g.play, P('third_rail'))).toMatch(/has the film rights/);
    expect(rightsProblem(ctx, g.play, P('gravediggers_daughter'))).toMatch(/Another studio owns/);
    expect(rightsProblem(ctx, g.play, quasar)).toMatch(/nobody in it/);
    expect(rightsProblem(ctx, g.play, comet)).toBeUndefined();
  });
  it('costs more for more films, for loved works, and from holders we let down', () => {
    const ask = (play: PlaySave, p = comet, films = 1) => rightsAsk(ctx, play, g.world, p, { kind: 'license', films, years: 3 });
    expect(ask(g.play, comet, 2)).toBeGreaterThan(ask(g.play));
    expect(ask(g.play)).toBeLessThan(rightsAsk(ctx, g.play, g.world, comet, { kind: 'owned', films: 1, years: 1 }));
    const sour = { ...g.play, holders: { [comet.holderId]: { score: 20, notes: [] } } };
    expect(ask(sour)).toBeGreaterThan(ask(g.play));
    expect(rightsProblem(ctx, { ...g.play, holders: { [comet.holderId]: { score: 5, notes: [] } } }, comet)).toMatch(/won’t deal/);
  });
  it('opens the character, for the films it covers', () => {
    expect(characterLock(ctx, g.play, girl)).toMatch(/owns them/);
    const { play, answer } = buy(g.play);
    expect(answer.says).toBe('yes');
    expect(g.play.cash - play.cash).toBe(play.grants![0]!.paid);
    expect(characterLock(ctx, play, girl)).toBeUndefined();
    const made = greenlight(on, { ...g, play }, plan(play)).game.play;
    expect(made.grants![0]!.made).toEqual([made.slate[0]!.id]);
    // Spent: no second film, but the first goes ahead.
    expect(characterLock(ctx, made, girl)).toMatch(/owns them/);
    expect(greenlightProblems(on, g.play, plan(play)).join()).toMatch(/isn't ours to use/);
    expect(rightsMap(ctx, play, g.world.films).find((r) => r.property.id === comet.id)!.mine).toBe(true);
    expect(readSaveFile(JSON.parse(JSON.stringify(toSaveFile(made, res.packs, 't', 'l', g.world))), res.packs).save.play.grants).toEqual(made.grants);
  });
  it('talks end after too many low offers', () => {
    const low = (play: PlaySave, share: number) => offerForRights(ctx, play, g.world, comet.id, { ...one, fee: rightsAsk(ctx, play, g.world, comet, one) * share });
    const a = low(g.play, 0.9);
    expect(a.answer).toMatchObject({ says: 'price', left: cfg.rights.deals.rounds - 1 });
    const b = low(a.play, 0.2);
    expect(b.answer.says).toBe('gone');
    expect(rightsProblem(ctx, b.play, comet)).toMatch(/more weeks/);
  });
  it('a protective holder licenses but never sells', () => {
    expect(ctx.db.rights_holders[nightdial.holderId]!.temperament).toBe('protective');
    expect(buy(g.play, nightdial, { kind: 'owned', films: 1, years: 1 }).answer.says).toBe('not_for_sale');
    expect(buy(g.play, nightdial).answer.says).toBe('yes');
  });
  it('holders remember the films, and the ones we never made', () => {
    const play = buy(g.play).play, made = greenlight(on, { ...g, play }, plan(play)), film = made.production;
    const after = (audienceScore: number, profit: number) => { const p = { ...made.game.play }; noteHolders(ctx, p, film, { audienceScore, profit }); return holderView(ctx, p, comet.holderId).score; };
    expect(after(85, 1e6)).toBeGreaterThan(50);
    expect(after(30, -1e6)).toBeLessThan(50);
    const later = { ...play, date: { year: 1989, week: 1 } };
    holdersYear(ctx, later);
    expect(holderView(ctx, later, comet.holderId).score).toBeLessThan(50);
  });
});

describe('a known character', () => {
  it('sells tickets by the size of the part, and a second world counts for more than more of the same', () => {
    const c = (characterId: string, role: 'lead' | 'supporting') => ({ personId: 'x', role, characterId }) as never;
    const pull = (...l: never[]) => knownPull(ctx, g.play, g.world, l);
    const jack = 'base:character.jack_harrow';
    expect(pull()).toBe(0);
    expect(pull(c(jack, 'supporting'))).toBeLessThan(pull(c(jack, 'lead')));
    expect(pull(c(jack, 'lead'), c('base:character.madame_vellum', 'supporting')) - pull(c(jack, 'lead'))).toBeGreaterThan(pull(c(jack, 'lead'), c('base:character.mara_voss', 'supporting')) - pull(c(jack, 'lead')));
    // The same hero again and again wears thin.
    const film = { ...Object.values(ctx.db.films).find((f) => f.credits.some((x) => x.characterId === jack))!, id: 'x:film.again', year: 1985, week: 5, domestic: 2e7, international: 1e7, legacy: 0, source: 'player' } as unknown as (typeof g.world.films)[number];
    expect(knownPull(ctx, g.play, { films: [film] }, [c(jack, 'lead')])).toBeLessThan(pull(c(jack, 'lead')));
    expect(knownMultiplier(ctx, { known: 100 })).toBeCloseTo(1 + cfg.characters.pull.strength);
    expect(knownMultiplier(off, { known: 100 })).toBe(1);
  });
});
