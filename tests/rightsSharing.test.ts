import { describe, expect, it } from 'vitest';
import {
  characterLock, contextFor, dealKinds, defaultBalance, dressCast, filmGrants, gameContext, greenlight, greenlightProblems, loanProblems, offerForRights, outlookFor, playContext, readSaveFile, rightsAsk, rightsCut, simplePlan, startGame, studioRevenue, toSaveFile,
  advanceWeek, type FilmChoices, type PlaySave, type RightsTerms,
} from '../engine';
import { bothCuts } from '../engine/sim/boxoffice';
import { loadBase } from './helpers';

const res = await loadBase();
const cfg = structuredClone(defaultBalance);
cfg.rights.deals.enabled = true; cfg.rights.rivals.enabled = true; cfg.rights.sharing.enabled = true;
const on = contextFor(res, cfg);
const g = startGame(on, 'base:studio.ninth_circle', 1985, 'sharing'), ctx = playContext(gameContext(on, g.world), g.play);
const P = (id: string) => ctx.db.properties[`base:property.${id}`]!;
const bean = P('humphrey_bean'), hero = 'base:character.humphrey_bean', rail = P('third_rail');
const rich: PlaySave = { ...g.play, cash: 1e9 };
const deal = (p: typeof bean, t: Omit<RightsTerms, 'fee'>, play = rich) => offerForRights(ctx, play, g.world, p.id, { ...t, fee: rightsAsk(ctx, play, g.world, p, t) });
const withHero = (play: PlaySave, at: number, who = hero): FilmChoices => { const p = simplePlan(ctx, play) as FilmChoices; return { ...p, cast: dressCast(ctx, play, p.pitch.script, p.cast, { [p.cast[at]!.partId!]: who }).map((x) => x!) }; };

describe('loans', () => {
  it('cover one character, in one film, never as the lead', () => {
    const t = { kind: 'loan', films: 3, years: 3, characterId: hero } as const;
    expect(rightsAsk(ctx, rich, g.world, bean, t)).toBeLessThan(rightsAsk(ctx, rich, g.world, bean, { kind: 'license', films: 1, years: 3 }));
    expect(() => deal(bean, { kind: 'loan', films: 1, years: 3 })).toThrow(/who/);
    const { play, answer } = deal(bean, t);
    expect(answer.says).toBe('yes');
    expect(play.grants![0]).toMatchObject({ kind: 'loan', films: 1, characters: [hero] });
    expect(characterLock(ctx, play, hero)).toBeUndefined();
    const lead = withHero(play, 0);
    expect(loanProblems(ctx, play, lead.cast).join()).toMatch(/only on loan/);
    expect(greenlightProblems(on, play, lead).join()).toMatch(/only on loan/);
    const part = withHero(play, lead.cast.findIndex((c) => c.role === 'supporting'));
    expect(loanProblems(ctx, play, part.cast)).toEqual([]);
    const made = greenlight(on, { ...g, play }, part).game.play;
    expect(made.grants![0]!.made).toHaveLength(1);
    expect(made.slate.at(-1)!.rightsCut).toBeUndefined();
  });
});

describe('shared deals', () => {
  it('open what a rival holds, for part of what the film earns', () => {
    expect(filmGrants(ctx, rich, rail.id)[0]!.studioId).not.toBe(rich.studioId);
    expect(dealKinds(ctx, rich, rail, g.world)).toEqual(['loan', 'shared']);
    const t = { kind: 'shared', films: 1, years: 3 } as const, { play } = deal(rail, t);
    expect(play.grants![0]).toMatchObject({ kind: 'shared', share: cfg.rights.sharing.share, with: filmGrants(ctx, rich, rail.id)[0]!.studioId });
    expect(filmGrants(ctx, play, rail.id).map((x) => x.studioId)).toHaveLength(2);
    const plan = withHero(play, 0, rail.characters[0]!);
    expect(rightsCut(ctx, play, plan.cast)).toBeCloseTo(cfg.rights.sharing.share);
    const made = greenlight(on, { ...g, play }, plan);
    expect(made.production.rightsCut).toBeCloseTo(cfg.rights.sharing.share);
    // The forecast knows: it takes more to break even.
    const p = made.production, { rightsCut: _r, ...free } = p;
    expect(outlookFor(ctx, play, p, 3e7).breakEven).toBeGreaterThan(outlookFor(ctx, play, free, 3e7).breakEven);
    let x = made.game;
    for (let i = 0; i < 160 && !x.play.films.some((f) => f.id === p.id); i++) x = advanceWeek(gameContext(on, x.world), x).game;
    const film = x.play.films.find((f) => f.id === p.id)!;
    expect(film.rightsCut).toBeCloseTo(cfg.rights.sharing.share);
    const whole = studioRevenue(ctx, film.domestic!, film.international!, p.release.year);
    expect(film.theatrical! / whole.theatrical).toBeCloseTo(1 - cfg.rights.sharing.share, 2);
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(x.play, res.packs, 't', 'l', x.world))), res.packs).save.play;
    expect(back.grants).toEqual(x.play.grants);
    expect(back.films.find((f) => f.id === p.id)!.rightsCut).toBe(film.rightsCut);
  });
});

describe('a studio that alone may release a work', () => {
  it('takes its cut when the film is about them, not when they are a guest', () => {
    const grant = { id: 'x:rights.release', propertyId: bean.id, studioId: 'base:studio.gilded_mile', media: ['film'], kind: 'distribution', from: 1980, characters: [], confidence: 'sure' };
    const db = { ...ctx.db, rights: { ...ctx.db.rights, [grant.id]: grant } } as typeof ctx.db, x = { ...ctx, db };
    const { play } = deal(bean, { kind: 'license', films: 1, years: 3 });
    const lead = withHero(play, 0);
    expect(rightsCut(x, play, lead.cast)).toBeCloseTo(cfg.rights.sharing.release);
    expect(rightsCut(x, play, withHero(play, lead.cast.findIndex((c) => c.role === 'supporting')).cast)).toBe(0);
    expect(rightsCut(ctx, play, lead.cast)).toBe(0);
  });
  it('and a distributor’s cut come off one after the other', () => {
    expect(bothCuts(0.08)).toBe(0.08);
    expect(bothCuts(0.08, 0.1)).toBeCloseTo(1 - 0.92 * 0.9);
  });
});
