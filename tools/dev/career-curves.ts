/** Print how base-pack careers evolve over time. Handy when tuning config/balance.json → aging. */
import { resolve } from 'node:path';
import { loadPacks, personStatsAt, defaultBalance as cfg } from '../../engine';
import { fsPackSource } from '../../platform/node/fsPackSource';

const { db } = await loadPacks(fsPackSource(resolve('packs')));
const ids = process.argv.slice(2);
const people = ids.length ? ids.map((id) => db.actors[id] ?? db.directors[id]).filter(Boolean) : Object.values(db.actors).slice(0, 6);
for (const p of people) {
  console.log(`\n${p!.name.first} ${p!.name.last} (${p!.career.curve}, born ${p!.birthYear})`);
  for (let y = 1975; y <= 2025; y += 10) {
    const s = personStatsAt(cfg, p!, { year: y, week: 1 }).stats;
    console.log(`  ${y} age ${String(y - p!.birthYear).padStart(2)}  ` + Object.entries(s).map(([k, v]) => `${k} ${String(v).padStart(3)}`).join('  '));
  }
}
