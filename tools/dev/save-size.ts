/**
 * How big a 40-year save is and how long it takes to load, measured on the real save code.
 *   npx tsx tools/dev/save-size.ts [years]
 */
import { gzipSync } from 'node:zlib';
import { allTimeRecords, buildHistoryIndex, defaultBalance, playContext, readSaveFile, restoreSave, saveToText } from '../../engine';
import { fsPackSource } from '../../platform/node/fsPackSource';
import { loadPacks } from '../../engine';
import { buildFortyYearSave } from './fortyYearSave';

const years = Number(process.argv[2] ?? 40);
const res = await loadPacks(fsPackSource(new URL('../../packs', import.meta.url).pathname));
const base = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears };
const { save, counts } = buildFortyYearSave(res, years);
console.log(`${years}-year save:`, counts);

const runs = 7;
const times = { write: [] as number[], parse: [] as number[], validate: [] as number[], restore: [] as number[], records: [] as number[] };
let text = '';
let gz = 0;
for (let i = 0; i < runs; i++) {
  let t = performance.now();
  text = saveToText(save);
  gz = gzipSync(text).length;
  times.write.push(performance.now() - t);
  t = performance.now();
  const raw = JSON.parse(text);
  times.parse.push(performance.now() - t);
  t = performance.now();
  const { save: read } = readSaveFile(raw, res.packs);
  times.validate.push(performance.now() - t);
  t = performance.now();
  const r = restoreSave(base, read);
  playContext(r.base, r.play);
  times.restore.push(performance.now() - t);
  t = performance.now();
  allTimeRecords(defaultBalance, r.history);
  buildHistoryIndex(r.history);
  times.records.push(performance.now() - t);
}
const med = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
const load = med(times.parse) + med(times.validate) + med(times.restore) + med(times.records);
console.log(`size: ${(text.length / 1e6).toFixed(2)} MB raw, ${(gz / 1e6).toFixed(2)} MB gzipped (target under 2 MB)`);
console.log(`write + gzip: ${med(times.write).toFixed(0)} ms`);
console.log(`load: ${load.toFixed(0)} ms (target under 1000) = parse ${med(times.parse).toFixed(0)} + validate ${med(times.validate).toFixed(0)} + restore ${med(times.restore).toFixed(0)} + records and filmographies ${med(times.records).toFixed(0)}`);
console.log(`first (cold) load: ${(times.parse[0]! + times.validate[0]! + times.restore[0]! + times.records[0]!).toFixed(0)} ms`);
