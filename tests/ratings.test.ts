/**
 * Step 8b: content levels and ratings. Rules come from rating_rules.json; every effect is measured
 * against the genre's usual rating, so the usual rating changes nothing.
 */
import { describe, expect, it } from 'vitest';
import {
  budgetNeeded, CONTENT_TAGS, criticRatingShift, defaultBalance, explainResult, genreContent, rateContent, ratingEffects, readSaveFile, Rng,
  SAVE_VERSION, simulateFilm, startGame, typicalMarketing, type ContentChoice, type FilmPlan, type SimContext, type SimulateFilmInput,
} from '../engine';
import { loadBase } from './helpers';

const { db, currencyYears } = await loadBase();
const cfgOn = { ...defaultBalance, ratings: { ...defaultBalance.ratings, enabled: true } };
const ctx: SimContext = { cfg: cfgOn, db, currencyYears };
const G = (k: string) => db.genres[`base:genre.${k}`]!;
const studio = db.studios['base:studio.ninth_circle']!;
const lv = (violence: number, language: number, sex: number, drugs: number) => ({ violence, language, sex, drugs });

function input(genre: string, content?: ContentChoice, beats: string[] = []): SimulateFilmInput {
  const g = G(genre);
  const plan: FilmPlan = {
    script: { id: 'test:script.r', title: 'Rated Picture', genre: g.id, logline: '', quality: 60, scope: 1 },
    studioId: studio.id, directorId: 'base:director.rosa_kincaid',
    cast: [{ personId: 'base:actor.cole_brannigan', role: 'lead' }], budget: budgetNeeded(ctx, g, 1, 1995), shootDate: { year: 1995, week: 10 },
  };
  return { plan, beatIds: beats, release: { date: { year: 1995, week: 24 }, marketing: typicalMarketing(ctx, g, 1995) }, competitors: [], saveSeed: 't', ...(content ? { content } : {}) };
}

describe('rating rules (rating_rules.json)', () => {
  it('rates by real-world style rules', () => {
    expect(rateContent(ctx, lv(0, 0, 0, 0), 1995)).toBe('G');
    expect(rateContent(ctx, lv(1, 1, 0, 0), 1995)).toBe('PG');
    expect(rateContent(ctx, lv(0, 2, 0, 0), 1995)).toBe('PG-13'); // one strong word stays PG-13
    expect(rateContent(ctx, lv(0, 3, 0, 0), 1995)).toBe('R'); // more makes it R
    expect(rateContent(ctx, lv(0, 0, 2, 0), 1995)).toBe('R'); // a sex scene means R
    expect(rateContent(ctx, lv(0, 0, 3, 0), 1995)).toBe('NC-17'); // explicit
    expect(rateContent(ctx, lv(3, 0, 0, 0), 1995)).toBe('R');
    expect(rateContent(ctx, lv(0, 0, 0, 2), 1995)).toBe('R');
  });
  it('carries eras: no PG-13 before 1984, X until NC-17 in 1990', () => {
    expect(rateContent(ctx, lv(2, 2, 0, 0), 1980)).toBe('PG');
    expect(rateContent(ctx, lv(2, 2, 0, 0), 1985)).toBe('PG-13');
    expect(rateContent(ctx, lv(0, 0, 3, 0), 1985)).toBe('X');
    expect(rateContent(ctx, lv(0, 0, 3, 0), 1990)).toBe('NC-17');
  });
  it('gives each genre its usual rating', () => {
    const usual = Object.fromEntries(Object.values(db.genres).map((g) => [g.id.split('.')[1], rateContent(ctx, genreContent(g), 1995)]));
    expect(usual).toEqual({ action: 'PG-13', comedy: 'PG-13', drama: 'PG-13', horror: 'R', scifi: 'PG-13', fantasy: 'PG', thriller: 'R', romance: 'PG', animation: 'G' });
  });
});

describe('neutral at the usual rating', () => {
  it('the usual content changes nothing, in every genre and era', () => {
    for (const g of Object.values(db.genres)) for (const year of [1975, 1985, 1990, 2005, 2020]) for (const s of Object.values(db.studios)) {
      const fx = ratingEffects(ctx, g, s, undefined, [], year);
      expect(fx.rating).toBe(fx.usual);
      expect([fx.reach, fx.brandPct, fx.fanPenalty]).toEqual([1, 0, 0]);
      for (const c of Object.values(db.critics)) expect(criticRatingShift(c, fx)).toBe(0);
    }
  });
  it('a film at its usual content plays exactly as one with no content chosen', () => {
    for (const genre of ['action', 'horror', 'animation']) {
      const a = simulateFilm(ctx, input(genre), new Rng(`n-${genre}`));
      const b = simulateFilm(ctx, input(genre, genreContent(G(genre))), new Rng(`n-${genre}`));
      expect(b.profit).toBe(a.profit);
      expect(b.boxOffice).toEqual(a.boxOffice);
      expect(b.reviews).toEqual(a.reviews);
      expect(b.audienceScore).toBe(a.audienceScore);
      expect(b.record.rating).toBe(a.record.rating);
    }
  });
});

describe('effects against the usual rating', () => {
  it('an R costs a family genre far more reach than horror', () => {
    const anim = ratingEffects(ctx, G('animation'), studio, lv(3, 3, 0, 0), [], 1995);
    const action = ratingEffects(ctx, G('action'), studio, lv(3, 2, 0, 0), [], 1995);
    expect(anim.rating).toBe('R');
    expect(anim.reach).toBeLessThan(action.reach);
    expect(action.reach).toBeLessThan(1);
  });
  it('NC-17 loses most screens', () => {
    expect(ratingEffects(ctx, G('drama'), studio, lv(1, 2, 3, 1), [], 1995).reach).toBeLessThan(0.5);
  });
  it('a softer horror film reaches more people but disappoints its fans', () => {
    const fx = ratingEffects(ctx, G('horror'), studio, lv(2, 2, 1, 0), [], 1995);
    expect(fx.rating).toBe('PG-13');
    expect(fx.reach).toBeGreaterThan(1);
    expect(fx.fanPenalty).toBe(cfgOn.ratings.fanPenalty);
    expect(fx.fanShort).toEqual(['violence']);
    const r = simulateFilm(ctx, input('horror', lv(2, 2, 1, 0)), new Rng('soft'));
    const base = simulateFilm(ctx, input('horror'), new Rng('soft'));
    expect(r.audienceScore).toBeLessThan(base.audienceScore + 1);
    expect(r.boxOffice.factors.rating).toBeGreaterThan(1);
  });
  it('brand fit: an R moves a family studio down and an edgy studio up', () => {
    const fam = { ...studio, brand: { ...studio.brand, familyFriendly: 90, edgy: 10 } };
    const edgy = { ...studio, brand: { ...studio.brand, familyFriendly: 10, edgy: 90 } };
    expect(ratingEffects(ctx, G('action'), fam, lv(3, 3, 0, 0), [], 1995).brandPct).toBeLessThan(0);
    expect(ratingEffects(ctx, G('action'), edgy, lv(3, 3, 0, 0), [], 1995).brandPct).toBeGreaterThan(0);
  });
  it('critics with rating tastes shift relative to the usual rating', () => {
    const bea = db.critics['base:critic.bea_lindstrom']!;
    const fx = ratingEffects(ctx, G('animation'), studio, lv(3, 3, 0, 0), [], 1995);
    expect(criticRatingShift(bea, fx)).toBe((bea.ratingBias.R ?? 0) - (bea.ratingBias.G ?? 0));
  });
  it('story beats raise content: a major death takes animation from G to PG', () => {
    const fx = ratingEffects(ctx, G('animation'), studio, undefined, ['base:beat.major_death'], 1995);
    expect(fx.content.violence).toBe(1);
    expect(fx.rating).toBe('PG');
  });
  it('merchandise potential is recorded and an R cuts it', () => {
    const g = ratingEffects(ctx, G('animation'), studio, undefined, [], 1995);
    const r = ratingEffects(ctx, G('animation'), studio, lv(3, 3, 0, 0), [], 1995);
    expect(g.merch).toBeGreaterThan(r.merch);
  });
  it('the results screen explains a rating that cost the film', () => {
    const r = simulateFilm(ctx, input('animation', lv(3, 3, 0, 0)), new Rng('why'));
    expect(explainResult(ctx, r, 20).some((x) => x.text.startsWith('Rated R, not the usual G'))).toBe(true);
  });
  it('switched off, nothing changes but the label', () => {
    const off = { ...ctx, cfg: { ...defaultBalance, ratings: { ...defaultBalance.ratings, enabled: false } } };
    const a = simulateFilm(off, input('animation', lv(3, 3, 0, 0)), new Rng('off'));
    const b = simulateFilm(off, input('animation'), new Rng('off'));
    expect(a.profit).toBe(b.profit);
    expect(a.record.rating).toBe('R');
  });
});

describe('saves', () => {
  it('a production keeps its content through a save', () => {
    const g = startGame(ctx, studio.id, 1985, 'rt');
    const file = JSON.parse(JSON.stringify({ format: 'studio-head-save', version: SAVE_VERSION, savedAt: '2026-01-01', label: 't', packs: [{ id: 'base', version: '0.2.0' }], play: g.play, world: g.world }));
    expect(readSaveFile(file, []).save.play.slate).toEqual(g.play.slate);
    expect(CONTENT_TAGS.length).toBe(4);
  });
});
