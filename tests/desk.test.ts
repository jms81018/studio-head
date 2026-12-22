import { describe, expect, it } from 'vitest';
import {
  actorOptions, castRoles, defaultBalance, directorOptions, draftPlan, filmCost, makeFilm, newPlaySave, offerPitches, personStatsAt,
  playContext, releaseWeeks, suggestedMarketing, type SimContext,
} from '../engine';
import { loadBase } from './helpers';

const { db, currencyYears } = await loadBase();
const base: SimContext = { cfg: defaultBalance, db, currencyYears };
const STUDIO = 'base:studio.ninth_circle';

/** Play one film the way a sensible player would, straight through the desk. */
function playOne(seed: string) {
  let save = newPlaySave(base, STUDIO, 1985, seed);
  const ctx = playContext(base, save);
  const { offers, save: s2 } = offerPitches(ctx, save);
  save = s2;
  const offer = offers[0]!;
  const plan = draftPlan(save, offer.pitch, offer.budgetNeeded);
  const director = directorOptions(ctx, save, plan)[0]!;
  const genre = db.genres[offer.pitch.script.genre]!;
  const actors = actorOptions(ctx, save, plan);
  const cast = castRoles(ctx, offer.pitch.script).map((role, i) => ({ personId: actors[i]!.actor.id, role }));
  const weeks = releaseWeeks(ctx, save);
  const choices = {
    pitch: offer.pitch, directorId: director.director.id, cast, budget: offer.budgetNeeded, beatIds: [],
    marketing: suggestedMarketing(ctx, genre, offer.pitch.script.scope, weeks[4]!.date.year), release: weeks[4]!.date,
  };
  const cost = filmCost(ctx, save, choices);
  const before = save;
  const out = makeFilm(base, save, choices);
  return { before, after: out.save, result: out.result, cost, offers, weeks };
}

describe('film desk', () => {
  it('starts a studio with its cash in the start year\'s dollars', () => {
    const s85 = newPlaySave(base, STUDIO, 1985, 'x');
    const s15 = newPlaySave(base, STUDIO, 2015, 'x');
    expect(s85.cash).toBe(db.studios[STUDIO]!.cash);
    expect(s15.cash).toBeGreaterThan(s85.cash * 3);
  });

  it('offers varied pitches, new each time, reproducible from the seed', () => {
    const save = newPlaySave(base, STUDIO, 1985, 'seed');
    const a = offerPitches(base, save);
    const again = offerPitches(base, save);
    const next = offerPitches(base, a.save);
    expect(new Set(a.offers.map((o) => o.pitch.script.genre)).size).toBe(a.offers.length);
    expect(again.offers.map((o) => o.pitch.script.title)).toEqual(a.offers.map((o) => o.pitch.script.title));
    expect(next.offers.map((o) => o.pitch.script.title)).not.toEqual(a.offers.map((o) => o.pitch.script.title));
    for (const o of a.offers) expect(o.price).toBeGreaterThan(0);
  });

  it('most desks have a script worth making, and prestige draws better writers', () => {
    const desks = (studio: string) => Array.from({ length: 300 }, (_, i) => offerPitches(base, newPlaySave(base, studio, 1985, `d${i}`)).offers);
    const ninth = desks(STUDIO);
    const silver = desks('base:studio.silver_harbor');
    const decent = ninth.filter((d) => d.some((o) => o.pitch.script.quality >= defaultBalance.pitch.desk.decentQuality)).length / ninth.length;
    expect(decent).toBeGreaterThan(0.9);
    const avg = (ds: typeof ninth) => ds.flat().reduce((s, o) => s + o.pitch.script.quality, 0) / ds.flat().length;
    expect(avg(silver)).toBeGreaterThan(avg(ninth) + 1);
  });

  it('shows hidden stats as ranges that contain the truth', () => {
    const save = newPlaySave(base, STUDIO, 1985, 'h');
    const { offers } = offerPitches(base, save);
    const plan = draftPlan(save, offers[0]!.pitch, offers[0]!.budgetNeeded);
    for (const o of actorOptions(base, save, plan)) {
      const truth = personStatsAt(defaultBalance, o.actor, save.date).hidden;
      for (const [k, r] of Object.entries(o.hidden)) {
        expect(r.lo).toBeLessThanOrEqual(truth[k]!);
        expect(r.hi).toBeGreaterThanOrEqual(truth[k]!);
      }
    }
  });

  it('lists release weeks after the shoot, with the same rivals every time', () => {
    const save = newPlaySave(base, STUDIO, 1985, 'r');
    const a = releaseWeeks(base, save);
    const b = releaseWeeks(base, save);
    expect(a.length).toBeGreaterThan(10);
    expect(a[0]!.date.week).toBeGreaterThan(save.date.week + 20);
    expect(a.map((w) => w.rivals.length)).toEqual(b.map((w) => w.rivals.length));
  });

  it('making a film moves cash by its profit, moves the clock past release and records it', () => {
    const { before, after, result, cost } = playOne('one');
    expect(result.costs.total).toBeCloseTo(cost, -3);
    expect(after.cash).toBe(before.cash + result.profit);
    expect(after.films).toHaveLength(1);
    expect(after.films[0]!.title).toBe(result.title);
    expect(after.date.year * 52 + after.date.week).toBeGreaterThan(before.date.year * 52 + before.date.week + 20);
    expect(after.statChanges.length).toBe(result.statChanges.length);
    for (const d of result.discoveries) expect(after.discovered[d.personId]![d.stat]).toEqual(d.range);
  });

  it('is deterministic for a seed', () => {
    expect(playOne('same').result.worldwide).toBe(playOne('same').result.worldwide);
  });
});
