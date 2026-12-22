import { describe, expect, it } from 'vitest';
import {
  actorOptions, castRoles, defaultBalance, emptyWorld, packList, directorOptions, draftPlan, makeFilm, newPlaySave, offerPitches, playContext,
  readSaveFile, releaseWeeks, SAVE_VERSION, SaveError, suggestedMarketing, toSaveFile, type LoadedPack, type PlaySave, type SimContext,
} from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const base: SimContext = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears };
const STUDIO = 'base:studio.ninth_circle';

/** One sensible film from the given save. */
function nextFilm(save: PlaySave) {
  const ctx = playContext(base, save);
  const { offers, save: s2 } = offerPitches(ctx, save);
  const offer = offers[0]!;
  const plan = draftPlan(s2, offer.pitch, offer.budgetNeeded);
  const genre = base.db.genres[offer.pitch.script.genre]!;
  const actors = actorOptions(ctx, s2, plan);
  const weeks = releaseWeeks(ctx, s2);
  return makeFilm(base, s2, {
    pitch: offer.pitch, directorId: directorOptions(ctx, s2, plan)[0]!.director.id,
    cast: castRoles(ctx, offer.pitch.script).map((role, i) => ({ personId: actors[i]!.actor.id, role })),
    budget: offer.budgetNeeded, beatIds: [],
    marketing: suggestedMarketing(ctx, genre, offer.pitch.script.scope, weeks[3]!.date.year), release: weeks[3]!.date,
  });
}

function playN(n: number, seed = 'save-test') {
  let save = newPlaySave(base, STUDIO, 1985, seed);
  for (let i = 0; i < n; i++) save = nextFilm(save).save;
  return save;
}

/** Through JSON, the way every store keeps it. */
const roundTrip = (play: PlaySave, packs: readonly LoadedPack[] = res.packs) =>
  JSON.parse(JSON.stringify(toSaveFile(play, packs, '2026-01-01T00:00:00.000Z', 'test'))) as unknown;

describe('save files', () => {
  it('round-trips a played studio exactly, with no warnings', () => {
    const play = playN(4);
    const { save, warnings } = readSaveFile(roundTrip(play), res.packs);
    expect(save.play).toEqual(play);
    expect(save.version).toBe(SAVE_VERSION);
    expect(warnings).toEqual([]);
  });

  it('a loaded save plays on exactly as if it had never been saved', () => {
    const play = playN(3);
    const loaded = readSaveFile(roundTrip(play), res.packs).save.play;
    const a = nextFilm(play);
    const b = nextFilm(loaded);
    expect(b.result.boxOffice.domestic).toBe(a.result.boxOffice.domestic);
    expect(b.save).toEqual(a.save);
  });

  it('records packs, not their content, so it stays small', () => {
    const play = playN(8);
    const text = JSON.stringify(toSaveFile(play, res.packs, 'now', 'test'));
    expect(text).not.toContain('"bio"');
    expect(text.length).toBeLessThan(40_000);
  });

  it('warns when the packs differ from the ones the save was made with', () => {
    const fake = { ...res.packs[0]!, manifest: { ...res.packs[0]!.manifest, id: 'gone_pack', version: '1.0.0' } } as LoadedPack;
    const older = res.packs.map((p) => ({ ...p, manifest: { ...p.manifest, version: '0.0.1' } })) as LoadedPack[];
    const { warnings } = readSaveFile(roundTrip(playN(1), [...older, fake]), res.packs);
    expect(warnings.some((w) => w.includes('gone_pack') && w.includes("isn't loaded"))).toBe(true);
    expect(warnings.some((w) => w.includes('0.0.1'))).toBe(true);
  });

  it('upgrades a format 1 save (the step 5 browser autosave) to the current format', () => {
    const play = playN(2);
    // A step 5 save had none of the weekly game's fields.
    const { slate: _s, bookings: _b, flows: _f, inbox: _i, desk: _d, ledger: _l, nextId: _n, ...old } = JSON.parse(JSON.stringify(play)) as typeof play;
    const v1 = { format: 'studio-head-save', version: 1, savedAt: 'x', label: 'old', packs: packList(res.packs), play: old };
    const { save } = readSaveFile(v1, res.packs);
    expect(save.version).toBe(SAVE_VERSION);
    expect(save.play).toEqual({ ...play, slate: [], bookings: [], flows: [], inbox: [], desk: { offers: [], arrived: play.date }, ledger: [], nextId: 1 });
    expect(save.world).toEqual(emptyWorld());
  });

  it('refuses things that are not usable saves, with a reason', () => {
    const good = roundTrip(playN(1)) as Record<string, unknown>;
    expect(() => readSaveFile({ hello: 1 }, res.packs)).toThrow(SaveError);
    expect(() => readSaveFile({ ...good, version: SAVE_VERSION + 1 }, res.packs)).toThrow(/newer version/);
    expect(() => readSaveFile({ ...good, version: 0 }, res.packs)).toThrow(/format 0/);
    expect(() => readSaveFile({ ...good, world: undefined }, res.packs)).toThrow(/damaged: world/);
    expect(() => readSaveFile({ ...good, play: { ...(good.play as object), cash: 'lots' } }, res.packs)).toThrow(/damaged: play\.cash/);
  });
});
