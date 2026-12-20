import { describe, expect, it } from 'vitest';
import {
  actorOptions, castRoles, defaultBalance, directorOptions, draftPlan, explainResult, makeFilm, newPlaySave, offerPitches,
  releaseWeeks, suggestedMarketing, type SimContext,
} from '../engine';
import { loadBase } from './helpers';

const { db, currencyYears } = await loadBase();
// The old (unfocused) desk, so these seeded films stay the ones the assertions were written for.
const base: SimContext = { cfg: { ...defaultBalance, scriptSupply: { ...defaultBalance.scriptSupply, focusEnabled: false } }, db, currencyYears };

/** Make a film with the lowest-draw lead available (or the highest), many times. */
function films(lead: 'unknown' | 'star', marketing = 1, n = 30) {
  return Array.from({ length: n }, (_, i) => {
    const save = newPlaySave(base, 'base:studio.ninth_circle', 1985, `ex${i}`);
    const offer = offerPitches(base, save).offers[0]!;
    const plan = draftPlan(save, offer.pitch, offer.budgetNeeded);
    const genre = db.genres[offer.pitch.script.genre]!;
    const actors = actorOptions(base, save, plan).sort((a, b) => a.stats.draw! - b.stats.draw!);
    const ordered = lead === 'unknown' ? actors : [...actors].reverse();
    const cast = castRoles(genre).map((role, k) => ({ personId: ordered[k]!.actor.id, role }));
    const week = releaseWeeks(base, save)[6]!;
    const out = makeFilm(base, save, {
      pitch: offer.pitch, directorId: directorOptions(base, save, plan)[0]!.director.id, cast, budget: offer.budgetNeeded, beatIds: [],
      marketing: suggestedMarketing(base, genre, offer.pitch.script.scope, week.date.year) * marketing, release: week.date,
    });
    return { r: out.result, why: explainResult(base, out.result) };
  });
}

describe('explaining results', () => {
  it('says an unknown lead opened small', () => {
    const fs = films('unknown');
    const flagged = fs.filter((f) => f.why.some((w) => w.text.startsWith('Opened small'))).length;
    expect(flagged / fs.length).toBeGreaterThan(0.5);
    expect(films('star').some((f) => f.why.some((w) => w.text.startsWith('Opened small')))).toBe(false);
  });

  it('blames thin marketing when there was almost none', () => {
    const fs = films('star', 0.1, 10);
    expect(fs.every((f) => f.why.some((w) => w.text.includes('marketing was thin')))).toBe(true);
  });

  it('leads with reasons that match the verdict, at most three', () => {
    for (const { r, why } of [...films('unknown', 1, 15), ...films('star', 1, 15)]) {
      expect(why.length).toBeLessThanOrEqual(3);
      if (why.length) expect(why[0]!.tone === (r.profit < 0 ? 'bad' : 'good') || why.every((w) => w.tone === why[0]!.tone)).toBe(true);
    }
  });
});
