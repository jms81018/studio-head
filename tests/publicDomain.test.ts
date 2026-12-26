import { describe, expect, it } from 'vitest';
import {
  advanceWeek, contextFor, defaultBalance, dressCast, gameContext, greenlight, isPublic, officialOffer, outlookFor, playContext, readSaveFile, rivalVersion, sellAsOfficial, simplePlan, startGame, toSaveFile, trackingFor, versionEffect, versionsOf, versionSlate,
  type FilmChoices, type FilmRecord, type PlaySave,
} from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const cfg = structuredClone(defaultBalance);
cfg.rights.versions.enabled = true;
const v = cfg.rights.versions, on = contextFor(res, cfg);
const g = startGame(on, 'base:studio.ninth_circle', 1985, 'free_b'), ctx = playContext(gameContext(on, g.world), g.play);
const ghost = ctx.db.properties['base:property.iron_marsh_ghost']!, who = ghost.characters[0]!, rival = 'base:studio.sable_finch';
const cast = [{ personId: Object.keys(ctx.db.actors)[0]!, role: 'lead', characterId: who }] as never;
const film = (x: Partial<FilmRecord>) => ({ id: `t:film.${x.title}`, title: 'T', year: 1984, week: 40, studioId: rival, genre: 'base:genre.horror', budget: 1e6, domestic: 1e6, international: 0, opening: 1e5, criticScore: 60, audienceScore: 60, credits: [{ personId: 'x', role: 'lead', characterId: who }], source: 'background', ...x }) as unknown as FilmRecord;
const world = (...films: FilmRecord[]) => ({ films: films as never });
const horror = { cast, genre: 'base:genre.horror' }, comedy = { cast, genre: 'base:genre.comedy' };
const plan = (): FilmChoices => { const p = simplePlan(ctx, g.play) as FilmChoices; return { ...p, cast: dressCast(ctx, g.play, p.pitch.script, p.cast, { [p.cast[0]!.partId!]: who }).map((x) => x!) }; };

describe('free versions of ours', () => {
  it('the first makes people curious, each one after less', () => {
    expect(isPublic(ctx, g.play, ghost)).toBe(true);
    expect(versionEffect(ctx, g.play, world(), horror).open).toBeCloseTo(v.curiosity);
    expect(versionEffect(ctx, g.play, world(film({ title: 'A' })), horror).open).toBeCloseTo(v.curiosity / 2);
    expect(versionEffect(ctx, g.play, world(film({ title: 'A' }), film({ title: 'B' })), horror).open).toBeCloseTo(v.curiosity / 4, 2);
    // An old one is forgotten.
    expect(versionEffect(ctx, g.play, world(film({ title: 'A', year: 1980 })), horror).open).toBeCloseTo(v.curiosity);
  });
  it('a clashing genre costs fans, and the script’s own people cost nothing', () => {
    expect(versionEffect(ctx, g.play, world(), horror).audience).toBe(0);
    const clash = versionEffect(ctx, g.play, world(), comedy);
    expect(clash.audience).toBeGreaterThanOrEqual(v.newFans - v.anger);
    expect(clash.lines.some((l) => /never/.test(l.text))).toBe(true);
    expect(versionEffect(ctx, g.play, world(), { cast: [{ ...cast[0] as object, characterId: undefined }] as never, genre: 'base:genre.comedy' }).lines).toEqual([]);
  });
  it('are compared with the owner’s own films', () => {
    const own = (audienceScore: number) => versionEffect(ctx, g.play, world(film({ title: 'O', studioId: ghost.holderId, audienceScore })), horror).open;
    expect(own(85)).toBeCloseTo(v.curiosity - v.compared);
    expect(own(40)).toBeCloseTo(v.curiosity + v.compared);
    expect(own(60)).toBeCloseTo(v.curiosity);
  });
  it('reach the tracking, the forecast, the opening and the save', () => {
    const made = greenlight(on, g, plan()), p = made.game.play.slate.at(-1)!;
    expect(p.version!.open).toBeGreaterThan(0);
    const { version: _v, ...plain } = p;
    expect(trackingFor(ctx, made.game.play, p).opening).toBeGreaterThan(trackingFor(ctx, made.game.play, plain).opening);
    expect(outlookFor(ctx, made.game.play, p, 2e7).gross.mid).toBeGreaterThan(outlookFor(ctx, made.game.play, plain, 2e7).gross.mid);
    let x = made.game;
    for (let i = 0; i < 160 && !x.play.films.some((f) => f.id === p.id); i++) x = advanceWeek(gameContext(on, x.world), x).game;
    expect(x.play.films.find((f) => f.id === p.id)!.why!.some((l) => /new version/.test(l.text))).toBe(true);
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(made.game.play, res.packs, 't', 'l', made.game.world))), res.packs).save.play;
    expect(back.slate.at(-1)!.version).toEqual(p.version);
  });
});

describe('the official one', () => {
  it('only the owner can sell it, once, for money', () => {
    const made = greenlight(on, g, plan()).game.play, id = made.slate.at(-1)!.id;
    expect(officialOffer(ctx, made, world(), made.slate.at(-1)!)).toBeUndefined();
    const db = { ...ctx.db, properties: { ...ctx.db.properties, [ghost.id]: { ...ghost, holderId: made.studioId } } }, own = { ...ctx, db };
    const loved = world(film({ title: 'O', studioId: made.studioId, audienceScore: 90 }));
    const sold = sellAsOfficial(own, made, loved, id), p = sold.slate.find((x) => x.id === id)!;
    expect(made.cash - sold.cash).toBe(p.official);
    expect(p.version!.open).toBeCloseTo(v.official);
    expect(p.campaign!.tourSpent).toBe(p.official);
    expect(() => sellAsOfficial(own, sold, loved, id)).toThrow(/already/);
    expect(officialOffer(own, made, world(film({ title: 'O', studioId: made.studioId, audienceScore: 45 })), made.slate.at(-1)!)!.worth).toBeLessThan(v.official / 2);
  });
});

describe('rivals’ free versions', () => {
  const male = ctx.db.characters[who]!.gender === 'female' ? 'female' : 'male';
  const actor = Object.values(ctx.db.actors).find((a) => a.gender === male)!.id;
  const rec = (i: number, studioId = rival) => film({ id: `bg:film.${i}`, title: `R${i}`, studioId, year: 1985, week: 10, credits: [{ personId: actor, role: 'lead' }] as never });
  const count = (studioId: string, w = world()) => Array.from({ length: 1500 }, (_, i) => rivalVersion(ctx, g.play, w, rec(i, studioId))).filter((x) => x.property).length;
  it('come mostly from small studios, and stop at the limit', () => {
    const small = count(rival), big = count('base:studio.gilded_mile');
    expect(small).toBeGreaterThan(0);
    expect(big).toBeLessThan(small);
    const full = world(...Array.from({ length: v.most }, (_, i) => film({ title: `F${i}` })));
    expect(versionsOf(ctx, g.play, full, ghost, v.window).free).toHaveLength(v.most);
    expect(Array.from({ length: 600 }, (_, i) => rivalVersion(ctx, g.play, full, rec(i))).some((x) => x.property?.id === ghost.id)).toBe(false);
  });
  it('and with the setting or the rights off, nothing changes', () => {
    const off = { ...ctx, cfg: defaultBalance };
    expect(versionSlate(off, g.play, world())).toBe(g.play.slate);
    expect(rivalVersion(off, g.play, world(), rec(1)).property).toBeUndefined();
    const frozen: PlaySave = { ...g.play, settings: { ...g.play.settings, characterRights: 'off' } as never };
    expect(versionEffect(ctx, frozen, world(), horror).lines).toEqual([]);
  });
});
