import { describe, expect, it } from 'vitest';
import {
  absWeek, advanceWeek, answerRightsOffer, contextFor, dealKinds, defaultBalance, filmGrants, gameContext, holderView, marketWeek, offerForRights, playContext, readSaveFile, rightsAsk, rightsProblem, rightsMap, rivalUse, planRivalUse, untangle, simplePlan, greenlight, startGame, toSaveFile,
  type FilmChoices, type FilmRecord, type PlaySave,
} from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const cfg = structuredClone(defaultBalance);
cfg.rights.deals.enabled = true; cfg.rights.rivals.enabled = true;
const on = contextFor(res, cfg);
const g = startGame(on, 'base:studio.ninth_circle', 1985, 'market'), ctx = playContext(gameContext(on, g.world), g.play);
const P = (id: string) => ctx.db.properties[`base:property.${id}`]!;
const bean = P('humphrey_bean'), one = { kind: 'license', films: 1, years: 3 } as const, rival = 'base:studio.gilded_mile';
const ask = rightsAsk(ctx, g.play, g.world, bean, one);
const auction = (fee: number) => ({ propertyId: bean.id, ...one, fee, ask, closes: absWeek(g.play.date), rivals: [rival] });

describe('bidding', () => {
  it('goes to the best sealed bid, and losing is free', () => {
    const high: PlaySave = { ...g.play, auctions: [auction(ask * 1000)], cash: ask * 2000 }; marketWeek(ctx, high, g.world);
    expect(high.grants).toHaveLength(1);
    expect(high.cash).toBe(ask * 1000);
    // Rivals bid around the asking price, so an unaffordable bid loses.
    const poor: PlaySave = { ...g.play, auctions: [auction(ask)], cash: 10 }; const news = marketWeek(ctx, poor, g.world);
    expect(poor.grants).toBeUndefined();
    expect(poor.cash).toBe(10);
    expect(poor.rivalGrants).toMatchObject([{ propertyId: bean.id, studioId: rival }]);
    expect(news[0]!.title).toMatch(/lost/);
    expect(rightsProblem(ctx, poor, bean, g.world)).toMatch(/has the film rights/);
  });
  it('a wanted work goes to bids instead of being signed', () => {
    const c = structuredClone(cfg); c.rights.rivals.bidFrom = 0;
    let seen = 0;
    for (let i = 0; i < 12; i++) {
      const x = contextFor(res, c), play = { ...g.play, saveSeed: `bid${i}` };
      const out = offerForRights(playContext(gameContext(x, g.world), play), play, g.world, bean.id, { ...one, fee: ask });
      if (out.answer.says === 'bidding') { seen++; expect(out.play.cash).toBe(play.cash); expect(out.play.auctions).toHaveLength(1); }
    }
    expect(seen).toBeGreaterThan(0);
  });
});

describe('studios and their own works', () => {
  it('lend an idle one, but not right after a hit', () => {
    const grave = P('gravediggers_daughter'), last = Object.values(ctx.db.films).filter((f) => f.franchiseId === 'base:franchise.gravediggers_daughter' || f.propertyId === grave.id).at(-1)!;
    expect(last).toBeDefined();
    const film = (x: number) => ({ ...last, id: 'x:film.last', year: 1985, week: 9, propertyId: grave.id, domestic: last.budget * x, international: 0 }) as unknown as FilmRecord & { source: 'background' };
    expect(rightsProblem(ctx, g.play, grave, { films: [film(9)] })).toMatch(/hit/);
    expect(rightsProblem(ctx, g.play, grave, { films: [film(0.2)] })).toBeUndefined();
    // It sells after a flop, and not while it is doing fairly well with it.
    expect(dealKinds(ctx, g.play, grave, { films: [film(2)] })).not.toContain('owned');
    const old = grave.holderId, w = { films: [film(0.2)] }, t = { kind: 'owned', films: 1, years: 1 } as const, rich = { ...g.play, cash: 1e9 };
    const bought = offerForRights(ctx, rich, w, grave.id, { ...t, fee: rightsAsk(ctx, rich, w, grave, t) });
    expect(bought.answer.says).toBe('yes');
    const now = playContext(gameContext(on, g.world), bought.play);
    expect(now.db.properties[grave.id]!.holderId).toBe(g.play.studioId);
    expect(rightsMap(now, bought.play, []).find((r) => r.property.id === grave.id)!.mine).toBe(true);
    // And we can sell it on, even back to the studio we had it from.
    const back = answerRightsOffer(ctx.db, { ...bought.play, rightsOffers: [{ id: 's', propertyId: grave.id, studioId: old, fee: 3e6, by: 99999, buy: true }] }, 's', true);
    expect(back.cash - bought.play.cash).toBe(3e6);
    expect(playContext(gameContext(on, g.world), back).db.properties[grave.id]!.holderId).toBe(old);
    expect(back.decisions!.slice(-2).map((d) => d.do)).toEqual(['owner', 'owner']);
  });
  it('a rival pays to use ours, and we keep it', () => {
    const iron = P('ironclad'), play: PlaySave = { ...g.play, rightsOffers: [{ id: 'o', propertyId: iron.id, studioId: rival, fee: 5e6, by: 99999 }] };
    const yes = answerRightsOffer(ctx.db, play, 'o', true);
    expect(yes.cash - play.cash).toBe(5e6);
    expect(filmGrants(ctx, yes, iron.id).map((x) => x.studioId)).toContain(rival);
    expect(answerRightsOffer(ctx.db, play, 'o', false).cash).toBe(play.cash);
  });
});

describe('rivals using what they hold', () => {
  const actor = Object.values(ctx.db.actors).find((a) => a.gender === 'male')!;
  const rec = (genre: string) => ({ id: `bg:film.${genre}`, title: 'T', year: 1985, week: 20, studioId: rival, genre, credits: [{ personId: actor.id, role: 'lead' }] }) as unknown as FilmRecord;
  const off = Object.keys(ctx.db.genres).find((x) => !((bean.genres[x] ?? 0) > 0))!;
  it('rush any film out in the last year', () => {
    const grant = (until: number) => ({ key: 'rival:grant.1', propertyId: bean.id, studioId: rival, kind: 'license' as const, from: 1984, until, films: 1, made: [] });
    const play: PlaySave = { ...g.play, rivalGrants: [grant(1985)] };
    const used = planRivalUse(ctx, { ...play, date: { year: 1985, week: 20 } }, rec(off), actor.id, { films: [] })!;
    expect(used).toMatchObject({ propertyId: bean.id, rushed: true });
    // The film is called after whoever it is about, and opens with them in the lead.
    expect(used.title).not.toBe('T');
    expect(rivalUse(ctx, { ...play, rivalUses: [used] }, rec(off)).rec.credits[0]!.characterId).toBe(used.characterId);
    expect(planRivalUse(ctx, { ...play, rivalGrants: [grant(1990)] }, rec(off), actor.id, { films: [] })?.propertyId).not.toBe(bean.id);
  });
  it('never put a character into a film the pack describes, or into one nobody decided on', () => {
    const film = rec(Object.keys(bean.genres)[0]!), play: PlaySave = { ...g.play, rivalGrants: [{ key: 'rival:grant.1', propertyId: bean.id, studioId: rival, kind: 'license', from: 1984, until: 1985, films: 1, made: [] }] };
    expect(rivalUse(ctx, play, film).rec.credits[0]!.characterId).toBeUndefined();
    const real = { ...ctx, db: { ...ctx.db, planned_films: { [film.id]: { id: film.id, credits: [] } } } } as unknown as typeof ctx;
    expect(planRivalUse(real, play, film, actor.id, { films: [] })).toBeUndefined();
    // A save made before the fix is repaired when it is loaded.
    const wrong = { ...film, source: 'background', credits: [{ personId: actor.id, role: 'lead', characterId: bean.characters[0]!, as: 'X' }] } as unknown as FilmRecord;
    expect(untangle(real.db, [wrong])[0]!.credits[0]).toEqual({ personId: actor.id, role: 'lead' });
    expect(untangle(ctx.db, [wrong])[0]).toBe(wrong);
  });
});

describe('years of it', () => {
  it('rights change hands, nobody holds a work twice, and the save keeps it all', () => {
    let x = startGame(on, 'base:studio.ninth_circle', 1985, 'years');
    while (x.play.date.year < 1989) {
      const b = gameContext(on, x.world);
      if (x.play.slate.filter((p) => !p.result).length < 2) { const p = simplePlan(playContext(b, x.play), x.play) as FilmChoices | null; if (p) x = greenlight(b, x, p).game; }
      x = advanceWeek(b, x).game;
    }
    expect(x.play.rivalGrants?.length).toBeGreaterThan(0);
    const c = playContext(gameContext(on, x.world), x.play);
    for (const p of Object.values(c.db.properties)) if (p.holderId !== x.play.studioId) expect(filmGrants(c, x.play, p.id).filter((q) => q.studioId !== p.holderId).length, p.id).toBeLessThanOrEqual(1);
    expect(x.world.films.some((f) => f.studioId !== x.play.studioId && f.credits.some((q) => q.characterId))).toBe(true);
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(x.play, res.packs, 't', 'l', x.world))), res.packs).save.play;
    expect(back.rivalGrants).toEqual(x.play.rivalGrants);
    expect(holderView(c, x.play, bean.holderId).score).toBe(50);
  });
});
