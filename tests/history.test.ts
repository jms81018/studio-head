import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  addFilm, allTimeRecords, buildHistoryIndex, compactChronicle, createChronicle, defaultBalance as cfg, filmography,
  logWeekly, priceIndex, Rng, seedHistoryFromPacks, worldwide, type FilmRecord, type HistoryBook, type Chronicle,
} from '../engine';
import { loadBase } from './helpers';

const START = 1985;
const YEARS = 40;
const FILMS_PER_YEAR = 130; // player + background releases, roughly a real release calendar

/**
 * Simulate 40 years of releases and weekly logs, compacting every year like the
 * real game will. Until the weekly loop exists (step 6) the films are synthetic;
 * the test then switches to the real simulation.
 */
async function fortyYears(): Promise<{ book: HistoryBook; chronicle: Chronicle; allFilms: FilmRecord[] }> {
  const { db } = await loadBase();
  const rng = new Rng('forty-years');
  const book = seedHistoryFromPacks(db, START);
  const chronicle = createChronicle();
  const allFilms = [...book.films];
  const actors = Object.keys(db.actors);
  const directors = Object.keys(db.directors);
  const studios = Object.keys(db.studios);
  const genres = Object.keys(db.genres);

  for (let year = START; year < START + YEARS; year++) {
    const tix = priceIndex(cfg, 'ticketPrice', year);
    const cost = priceIndex(cfg, 'productionCost', year);
    for (let i = 0; i < FILMS_PER_YEAR; i++) {
      const week = 1 + Math.floor((i / FILMS_PER_YEAR) * 52);
      const budget = Math.round(rng.range(2e6, 40e6) * cost);
      const domestic = Math.round(Math.exp(rng.normal(Math.log(25e6), 1)) * tix);
      const film: FilmRecord = {
        id: `test:film.y${year}_${i}`,
        title: `Film ${year}-${i}`,
        year, week,
        studioId: rng.pick(studios),
        genre: rng.pick(genres),
        rating: rng.pick(['G', 'PG', 'PG-13', 'R'] as const),
        budget,
        opening: Math.round(domestic * rng.range(0.15, 0.4)),
        domestic,
        international: Math.round(domestic * rng.range(0.4, 1.8)),
        criticScore: rng.int(5, 98),
        audienceScore: rng.int(15, 98),
        legacy: rng.int(0, 100),
        credits: [
          { personId: rng.pick(actors), role: 'lead' },
          { personId: rng.pick(actors), role: 'supporting' },
          { personId: rng.pick(directors), role: 'director' },
        ],
        source: i === 0 ? 'player' : 'background',
      };
      addFilm(book, film);
      allFilms.push(film);
    }
    for (let week = 1; week <= 52; week++) {
      for (let k = 0; k < 6; k++) {
        logWeekly(chronicle, { date: { year, week }, kind: k < 3 ? 'headline' : 'inbox', text: `${year}/${week} #${k}` });
      }
    }
    compactChronicle(cfg, chronicle, year + 1); // end-of-year housekeeping
  }
  return { book, chronicle, allFilms };
}

describe('history book after 40 years', async () => {
  const { book, chronicle, allFilms } = await fortyYears();
  const { db } = await loadBase();

  it('keeps every film ever released, pack history included', () => {
    expect(book.films.length).toBe(allFilms.length);
    expect(book.films.length).toBe(Object.keys(db.films).length + YEARS * FILMS_PER_YEAR);
    expect(book.films.some((f) => f.id === 'base:film.ironclad')).toBe(true);
  });

  it('all-time records match a brute-force calculation over uncompacted data', () => {
    const rec = allTimeRecords(cfg, book, { limit: 10 });
    const brute = [...allFilms].sort((a, b) => worldwide(b) - worldwide(a) || a.id.localeCompare(b.id)).slice(0, 10);
    expect(rec.topWorldwide.map((r) => r.film.id)).toEqual(brute.map((f) => f.id));
    expect(rec.topCritic[0]!.value).toBe(Math.max(...allFilms.map((f) => f.criticScore)));
    expect(rec.topOpening[0]!.value).toBe(Math.max(...allFilms.map((f) => f.opening)));
    expect(rec.biggestFlops.length).toBe(10);
    for (const r of rec.biggestFlops) expect(r.film.budget - worldwide(r.film) * 0.5).toBeCloseTo(r.value);
  });

  it('has a #1 film for every year from the first pack film to the last simulated year', () => {
    const rec = allTimeRecords(cfg, book);
    const years = rec.numberOnes.map((r) => r.film.year);
    for (let y = START; y < START + YEARS; y++) expect(years).toContain(y);
    expect(years[0]).toBe(Math.min(...Object.values(db.films).map((f) => f.year)));
  });

  it('inflation-adjusted records favor older films relative to nominal ones', () => {
    const nominal = allTimeRecords(cfg, book, { limit: 50 });
    const adjusted = allTimeRecords(cfg, book, { limit: 50, adjustToYear: START + YEARS });
    const avgYear = (rows: { film: FilmRecord }[]) => rows.reduce((s, r) => s + r.film.year, 0) / rows.length;
    expect(avgYear(adjusted.topWorldwide)).toBeLessThan(avgYear(nominal.topWorldwide));
  });

  it('filmographies are complete across the whole span', () => {
    const idx = buildHistoryIndex(book);
    const dana = filmography(idx, 'base:actor.dana_whitlock');
    expect(dana.some((e) => e.film.id === 'base:film.honeymoon_hotel')).toBe(true);
    expect(dana.some((e) => e.film.year >= START + YEARS - 5)).toBe(true);
    const expected = allFilms.filter((f) => f.credits.some((c) => c.personId === 'base:actor.dana_whitlock')).length;
    expect(dana.length).toBe(expected);
    expect(filmography(idx, 'base:director.rosa_kincaid').some((e) => e.roles[0]!.role === 'director')).toBe(true);
  });

  it('compacts weekly logs but keeps yearly summaries', () => {
    const lastYear = START + YEARS - 1;
    expect(chronicle.weekly.every((e) => e.date.year >= lastYear + 1 - cfg.history.keepWeeklyYears)).toBe(true);
    expect(chronicle.years.length).toBe(YEARS - cfg.history.keepWeeklyYears);
    expect(chronicle.years[0]).toMatchObject({ year: START, entryCounts: { headline: 156, inbox: 156 } });
    expect(chronicle.years[0]!.highlights.length).toBeLessThanOrEqual(8);
  });

  // The history book alone. The whole save file, history included, is measured in save40.test.ts.
  it('the history book stays small and its records build fast', () => {
    const t0 = performance.now();
    allTimeRecords(cfg, book);
    buildHistoryIndex(book);
    const ms = performance.now() - t0;
    const gz = gzipSync(JSON.stringify({ book, chronicle })).length;
    expect(ms).toBeLessThan(250);
    expect(gz).toBeLessThan(1_000_000);
  });
});
