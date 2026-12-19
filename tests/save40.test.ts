import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  allTimeRecords, buildHistoryIndex, defaultBalance, filmography, playContext, readSaveFile, restoreSave, saveToText, type SimContext,
} from '../engine';
import { buildFortyYearSave } from '../tools/dev/fortyYearSave';
import { loadBase } from './helpers';

/**
 * The real save code on a real 40-year game: the weekly game played by a simple bot (see
 * tools/dev/fortyYearSave.ts). Targets: under 2 MB compressed, under 1 second to load.
 * Load means everything between reading the file and showing the all-time records screen.
 */
const res = await loadBase();
const base: SimContext = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears };
const { save, counts } = buildFortyYearSave(res);
console.log('40-year game:', counts);

describe("a 40-year save", { timeout: 60000 }, () => {
  it('holds a believable 40 years', () => {
    expect(counts.films).toBeGreaterThan(4000);
    expect(counts.playerFilms).toBeGreaterThan(100);
    expect(counts.people).toBeGreaterThan(350); // newcomers top up the pack's own debuts to about 10 a year
    expect(counts.statChanges).toBeGreaterThan(300);
  });

  it('is under 2 MB compressed', () => {
    expect(gzipSync(saveToText(save)).length).toBeLessThan(2_000_000);
  });

  it('loads in under a second, all-time records included', () => {
    const text = saveToText(save);
    const t0 = performance.now();
    const read = readSaveFile(JSON.parse(text), res.packs);
    const r = restoreSave(base, read.save);
    playContext(r.base, r.play);
    allTimeRecords(defaultBalance, r.history);
    buildHistoryIndex(r.history);
    expect(performance.now() - t0).toBeLessThan(1000);
  });

  it('keeps the whole history book through save and load', () => {
    const read = readSaveFile(JSON.parse(saveToText(save)), res.packs);
    expect(read.warnings).toEqual([]);
    expect(read.save).toEqual(save);
    const r = restoreSave(base, read.save);
    const packFilms = Object.values(res.db.films).filter((f) => f.year < save.play.startYear).length;
    expect(r.history.films.length).toBe(packFilms + counts.films);
    expect(r.history.films.some((f) => f.id === 'base:film.ironclad')).toBe(true);
    // Generated people come back, with their careers.
    const newcomer = save.world.people.actors.at(-1)!;
    expect(r.base.db.actors[newcomer.id]).toBeDefined();
    const credited = save.world.films.find((f) => f.source === 'background' && f.credits.length > 0)!;
    expect(filmography(buildHistoryIndex(r.history), credited.credits[0]!.personId).length).toBeGreaterThan(0);
    const rec = allTimeRecords(defaultBalance, r.history);
    expect(rec.numberOnes.at(-1)!.film.year).toBeGreaterThanOrEqual(save.play.startYear + 39);
  });
});
