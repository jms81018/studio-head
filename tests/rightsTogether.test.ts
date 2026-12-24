import { describe, expect, it } from 'vitest';
import {
  coProducer, contextFor, dealKinds, defaultBalance, dressCast, filmGrants, gameContext, greenlight, greenlightCosts, greenlightProblems, offerForRights, playContext, readSaveFile, rightsAsk, rightsCut, shelveFilm, showCharacters, showGrants,
  showConcepts, makePilot, regularOptions, simplePlan, startGame, toSaveFile, advanceWeek, type FilmChoices, type PlaySave, type RightsTerms,
} from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const set = (f: (c: typeof defaultBalance) => void) => { const c = structuredClone(defaultBalance); c.rights.deals.enabled = c.rights.rivals.enabled = c.rights.sharing.enabled = c.cofinance.enabled = c.tv.enabled = true; f(c); return contextFor(res, c); };
const on = set((c) => { c.rights.television.enabled = c.rights.coproduction.enabled = true; }), before = set(() => {});
const g = startGame(on, 'base:studio.ninth_circle', 1985, 'together'), ctx = playContext(gameContext(on, g.world), g.play), old = playContext(gameContext(before, g.world), g.play);
const P = (id: string) => ctx.db.properties[`base:property.${id}`]!, bean = P('humphrey_bean'), rail = P('third_rail'), hero = 'base:character.humphrey_bean';
const rich: PlaySave = { ...g.play, cash: 1e9 };
const deal = (p: typeof bean, t: Omit<RightsTerms, 'fee'>, play = rich) => offerForRights(ctx, play, g.world, p.id, { ...t, fee: rightsAsk(ctx, play, g.world, p, t) });

const reload = (play: PlaySave, world = g.world) => readSaveFile(JSON.parse(JSON.stringify(toSaveFile(play, res.packs, 't', 'l', world))), res.packs).save.play;

describe('television rights', () => {
  const tv = { kind: 'television', films: 1, years: 3 } as const, film = { kind: 'license', films: 1, years: 3 } as const;
  it('are a deal of their own once switched on, and part of the film rights before', () => {
    expect(dealKinds(ctx, rich, bean, g.world)).toContain('television');
    expect(dealKinds(old, rich, bean, g.world)).not.toContain('television');
    const made = deal(bean, film).play;
    expect(showCharacters(old, made).some((c) => c.id === hero)).toBe(true);
    expect(showCharacters(ctx, made).some((c) => c.id === hero)).toBe(false);
    expect(rightsAsk(ctx, rich, g.world, bean, tv)).toBeLessThan(rightsAsk(ctx, rich, g.world, bean, film));
  });
  it('cover one show, which uses them up, and no film', () => {
    const { play, answer } = deal(bean, tv);
    expect(answer.text).toMatch(/One show/);
    expect(filmGrants(ctx, play, bean.id).some((x) => x.studioId === play.studioId)).toBe(false);
    expect(showGrants(ctx, play, bean.id)).toHaveLength(1);
    expect(dealKinds(ctx, play, bean, g.world)).toEqual(expect.not.arrayContaining(['television']));
    expect(showCharacters(ctx, play).some((c) => c.id === hero)).toBe(true);
    const concept = showConcepts(ctx, play)[0]!, regulars = regularOptions(ctx, play, concept.genre).slice(0, ctx.cfg.tv.regulars).map((o) => o.actor.id);
    const after = makePilot(ctx, play, { concept, networkId: 'base:network.goldcrown', regulars, characters: { [regulars[0]!]: hero }, scale: 1 });
    expect(after.grants![0]!.made).toEqual([after.tv!.shows.at(-1)!.id]);
    expect(showGrants(ctx, after, bean.id)).toHaveLength(0);
    expect(reload(after).grants).toEqual(after.grants);
  });
});

describe('a co-production', () => {
  const t = { kind: 'coproduction', films: 3, years: 3 } as const;
  const plan = (play: PlaySave): FilmChoices => { const p = simplePlan(ctx, play) as FilmChoices; return { ...p, cast: dressCast(ctx, play, p.pitch.script, p.cast, { [p.cast[0]!.partId!]: rail.characters[0]! }).map((x) => x!) }; };
  it('is one film, paid for and earned by both', () => {
    expect(dealKinds(ctx, rich, rail, g.world)).toContain('coproduction');
    expect(dealKinds(ctx, rich, bean, g.world)).not.toContain('coproduction');
    expect(dealKinds(old, rich, rail, g.world)).not.toContain('coproduction');
    expect(rightsAsk(ctx, rich, g.world, rail, t)).toBeLessThan(rightsAsk(ctx, rich, g.world, rail, { ...t, kind: 'shared', films: 1 }));
    const { play } = deal(rail, t), c = plan(play), share = ctx.cfg.rights.coproduction.share;
    expect(play.grants![0]).toMatchObject({ kind: 'coproduction', films: 1 });
    expect(coProducer(ctx, play, c.cast)).toMatchObject({ share });
    const costs = greenlightCosts(ctx, play, c), whole = costs.total + costs.partner;
    expect(costs.partner).toBeCloseTo(whole * share, -1);
    expect(rightsCut(ctx, play, c.cast)).toBe(0);
    // Someone else's offer doesn't come on top.
    expect(greenlightCosts(ctx, play, { ...c, partner: { studioId: 'base:studio.gilded_mile', share: 0.25, paid: 1 } }).partner).toBe(costs.partner);
    expect(greenlightProblems(on, play, c)).toEqual([]);
    const made = greenlight(on, { ...g, play }, c);
    expect(made.game.play.cash).toBeCloseTo(play.cash - costs.upfront, 0);
    expect(coProducer(ctx, made.game.play, c.cast)).toBeUndefined();
    expect(shelveFilm(on, made.game, made.production.id).play.cash).toBeLessThan(play.cash - costs.upfront);
    const back = reload(made.game.play, made.game.world);
    expect(back.grants).toEqual(made.game.play.grants);
    expect(back.slate).toEqual(made.game.play.slate);
    let x = made.game;
    for (let i = 0; i < 160 && !x.play.films.some((f) => f.id === made.production.id); i++) x = advanceWeek(gameContext(on, x.world), x).game;
    const f = x.play.films.find((y) => y.id === made.production.id)!;
    expect(f.partner).toMatchObject({ share, co: true });
    expect(f.profit).toBeCloseTo(f.theatrical! + f.ancillary! - f.cost, -1);
  });
});
