/** Scripts written for known characters: who, what kind of film, the title, the hurry, and the rights they need. */
import { describe, expect, it } from 'vitest';
import {
  absWeek, advanceWeek, rightsProblem, commissionProblems, commissionQuote, commissionScript, contextFor, defaultBalance, gameContext, offerForRights, playContext, readSaveFile, rightsAsk, SAVE_VERSION,
  startGame, subjectKinds, titleIdeas, toSaveFile, universeConfig, type CommissionRequest, type Database, type Game, type PlaySave,
} from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const cfg = structuredClone(defaultBalance);
const ctx0 = contextFor(res, cfg);
const HERO = 'base:character.humphrey_bean', RAIL = 'base:character.third_rail';
const g = startGame(ctx0, 'base:studio.ninth_circle', 1985, 'subject'), ctx = playContext(gameContext(ctx0, g.world), g.play);
const work = ctx.db.properties[ctx.db.characters[HERO]!.propertyId!]!;
const plain: CommissionRequest = { genre: Object.keys(ctx.db.genres)[0]!, scope: 'standard' };
const licensed = (() => { const t = { kind: 'license', films: 1, years: 3 } as const; return { ...g, play: offerForRights(ctx, g.play, g.world, work.id, { ...t, fee: rightsAsk(ctx, g.play, g.world, work, t) }).play }; })();
const arrive = (game: Game): Game => { let x = game; for (let i = 0; i < 40 && x.play.commissions?.length; i++) x = advanceWeek(ctx0, x).game; return x; };

describe('a script about somebody', () => {
  const about = { kind: 'solo' as const, characters: [HERO] };
  it('needs the film rights', () => {
    expect(commissionProblems(ctx, g.play, { ...plain, about }).join()).toMatch(/can't film/);
    expect(commissionProblems(ctx, licensed.play, { ...plain, about })).toEqual([]);
    expect(commissionProblems(ctx, licensed.play, { ...plain, about: { kind: 'solo', characters: [] } }).join()).toMatch(/Pick who/);
  });
  it('arrives with them in the lead and our title, and survives a save', () => {
    const ordered = commissionScript(ctx0, licensed, { ...plain, about, title: 'Bean Rides Again' });
    const memo = ordered.play.inbox.at(-1)!;
    expect(memo.title).toContain('Bean Rides Again');
    expect(memo.body).toContain(ctx.db.characters[HERO]!.name);
    const round = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(ordered.play, res.packs, 't', 'l', ordered.world))), res.packs).save;
    expect(round.play.commissions).toEqual(ordered.play.commissions);
    const h = arrive(ordered).play.development.find((x) => x.commissioned)!;
    expect(h.pitch.script.title).toBe('Bean Rides Again');
    expect(Object.values(h.characters!)).toEqual([HERO]);
    expect(h.about).toEqual(about);
  });
  it('offers the kinds that fit, and titles nobody has used', () => {
    expect(subjectKinds(ctx, licensed.play, g.world, [])).toEqual([]);
    expect(subjectKinds(ctx, licensed.play, g.world, [HERO])[0]).toBe('solo');
    expect(subjectKinds(ctx, licensed.play, g.world, [HERO, RAIL])[0]).toBe('crossover');
    const used = new Set(Object.values(ctx.db.films).map((f) => f.title));
    const ideas = titleIdeas(ctx, licensed.play, g.world, about);
    expect(ideas.length).toBeGreaterThan(1);
    expect(ideas.some((t) => used.has(t))).toBe(false);
  });
});

describe('in a hurry', () => {
  it('costs more, or gives a rougher script, and takes about half as long', () => {
    const usual = commissionQuote(ctx, g.play, plain), paid = commissionQuote(ctx, g.play, { ...plain, rush: 'paid' }), fast = commissionQuote(ctx, g.play, { ...plain, rush: 'fast' });
    expect(paid.fee).toBeGreaterThan(usual.fee);
    expect(fast.fee).toBe(usual.fee);
    expect(paid.weeks[1]).toBeLessThan(usual.weeks[1]);
    const one = (rush?: 'paid' | 'fast') => arrive(commissionScript(ctx0, g, { ...plain, ...(rush ? { rush } : {}) })).play.development.find((x) => x.commissioned)!.pitch.script.quality;
    expect(one('fast')).toBeLessThan(one('paid'));
  });
});

describe('rights a holder still deals in', () => {
  const planned = { id: 'base:film.plan_x', title: 'The Plan', year: 1988, week: 20, genre: plain.genre, studioId: 'base:studio.redwood_crown', budget: 2e7, propertyId: work.id, partners: [], credits: [], tags: {} };
  const db = { ...ctx.db, planned_films: { [planned.id]: planned }, rights: { ...ctx.db.rights, 'base:right.x': { id: 'base:right.x', propertyId: work.id, characters: [], studioId: 'base:studio.redwood_crown', media: ['film'], kind: 'license', from: 1980, exclusive: false, confidence: 'sourced', ext: {} } } } as unknown as Database;
  const open = { ...ctx, db }, play: PlaySave = { ...g.play, planned: true };
  it('can be licensed although another studio may film it, and stops that studio’s later films', () => {
    expect(rightsProblem(open, play, work, g.world)).toBeUndefined();
    const shut = { ...open, db: { ...db, rights: { ...db.rights, 'base:right.x': { ...db.rights['base:right.x']!, exclusive: true } } } };
    expect(rightsProblem(shut, play, work, g.world)).toMatch(/has the film rights/);
    const t = { kind: 'license', films: 1, years: 3 } as const;
    const { play: after, answer } = offerForRights(open, play, g.world, work.id, { ...t, fee: rightsAsk(open, play, g.world, work, t) });
    expect(answer.text).toContain('The Plan');
    expect(after.taken).toEqual([planned.id]);
  });
  it('a film about to open goes ahead', () => {
    const soon = { ...open, db: { ...db, planned_films: { [planned.id]: { ...planned, year: 1985, week: 30 } } } as unknown as Database };
    const t = { kind: 'license', films: 1, years: 3 } as const;
    expect(offerForRights(soon, play, g.world, work.id, { ...t, fee: rightsAsk(soon, play, g.world, work, t) }).play.taken ?? []).toEqual([]);
    expect(absWeek(play.date)).toBeGreaterThan(0);
  });
});

it('a universe gets the extra systems it names, and only those', () => {
  const u = { startYear: 2000, startWeek: 1 } as unknown as Parameters<typeof universeConfig>[1];
  const without = universeConfig(cfg, u), withs = universeConfig(cfg, { ...u, systems: ['known_characters', 'shared_characters'] } as typeof u);
  expect(cfg.tv.links.enabled).toBe(false);
  expect(without.tv.links.enabled).toBe(false);
  expect(withs.tv.links.enabled).toBe(true);
  expect(withs.characters.pull.enabled).toBe(true);
  expect(withs.boxOffice.plannedFilms?.enabled).toBe(false);
  expect(SAVE_VERSION).toBeGreaterThan(0);
});
