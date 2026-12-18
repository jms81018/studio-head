/**
 * The cast-against-type gamble and the worst cases the cast rules can produce.
 *   npx tsx tools/dev/miscast.ts [runs]
 */
import { resolve } from 'node:path';
import {
  budgetNeeded, computeQuality, defaultBalance, loadPacks, Rng,
  type Actor, type CastSlot, type Database, type Director, type FilmPlan, type SimContext,
} from '../../engine';
import { fsPackSource } from '../../platform/node/fsPackSource';

const RUNS = Number(process.argv[2] ?? 20000);
const res = await loadPacks(fsPackSource(resolve('packs')));
const date = { year: 1985, week: 10 };
const A = (s: string) => `base:actor.${s}`;

function run(name: string, db: Database, director: string, cast: CastSlot[], script = 55) {
  const ctx: SimContext = { cfg: defaultBalance, db, currencyYears: res.currencyYears };
  const genre = db.genres['base:genre.action']!;
  const plan: FilmPlan = {
    script: { id: 'x', title: name, genre: genre.id, logline: '', quality: script, scope: 1 },
    studioId: 'base:studio.ninth_circle', directorId: director, cast,
    budget: budgetNeeded(ctx, genre, 1, date.year), shootDate: date,
  };
  const rng = new Rng(name);
  const all: number[] = [], inspiredQ: number[] = [], flatQ: number[] = [], castFx: number[] = [];
  let fit = 0, minCast = Infinity;
  for (let i = 0; i < RUNS; i++) {
    const b = computeQuality(ctx, plan, rng);
    all.push(b.quality);
    castFx.push(b.castEffect);
    minCast = Math.min(minCast, b.castEffect);
    fit += b.performances[0]?.fit ?? 0;
    (b.performances.some((p) => p.inspired) ? inspiredQ : flatQ).push(b.quality);
  }
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
  all.sort((a, b) => a - b);
  console.log(
    `${name.padEnd(56)} fit ${(fit / RUNS).toFixed(0).padStart(3)} | quality avg ${mean(all).toFixed(1).padStart(5)}  p10 ${String(all[Math.floor(RUNS * 0.1)]).padStart(3)}  p90 ${String(all[Math.floor(RUNS * 0.9)]).padStart(3)}` +
    ` | inspired ${(inspiredQ.length / RUNS * 100).toFixed(1).padStart(4)}% → ${mean(inspiredQ).toFixed(0).padStart(3)}, otherwise ${mean(flatQ).toFixed(0).padStart(3)}` +
    ` | cast effect avg ${mean(castFx).toFixed(1).padStart(5)}, worst ${minCast.toFixed(1)}`,
  );
}

const db = res.db;
console.log(`\nAction film, average script (55), Rosa Kincaid directing, 1985. ${RUNS} runs each.\n`);
run('Action star lead (Cole Brannigan)', db, 'base:director.rosa_kincaid', [{ personId: A('cole_brannigan'), role: 'lead' }]);
run('Miscast: Agnes Thorley (54, drama, range 93)', db, 'base:director.rosa_kincaid', [{ personId: A('agnes_thorley'), role: 'lead' }]);
run('Miscast: Priya Ramaswamy (drama, range 86 at peak)', db, 'base:director.rosa_kincaid', [{ personId: A('priya_ramaswamy'), role: 'lead' }]);
run('Miscast: Lou Pellegrino (comic, range 66)', db, 'base:director.rosa_kincaid', [{ personId: A('lou_pellegrino'), role: 'lead' }]);

// Worst cases: the same miscast under a director who can't handle actors, then a cast of complete misfits.
const hopeless: Director = { ...db.directors['base:director.rosa_kincaid']!, id: 'test:director.hopeless', stats: { vision: 60, craft: 86, actorDirection: 1, commercial: 82 } };
const misfit = (n: number): Actor => ({
  ...db.actors[A('agnes_thorley')]!, id: `test:actor.misfit${n}`,
  stats: { range: 1, charisma: 1, draw: 1, action: 1, comedy: 1, drama: 1 },
  hidden: { consistency: 1, ego: 50, leakRisk: 50, professionalism: 50 }, genres: {},
});
const worldWithWorst: Database = {
  ...db,
  directors: { ...db.directors, [hopeless.id]: hopeless },
  actors: { ...db.actors, ...Object.fromEntries([1, 2, 3].map((n) => [misfit(n).id, misfit(n)])) },
};
console.log('\nWorst cases (director handling stacking with miscasting):\n');
run('Thorley miscast, director with actorDirection 1', worldWithWorst, hopeless.id, [{ personId: A('agnes_thorley'), role: 'lead' }]);
run('All-1 stats lead + 2 supporting, actorDirection 1', worldWithWorst, hopeless.id, [
  { personId: 'test:actor.misfit1', role: 'lead' }, { personId: 'test:actor.misfit2', role: 'supporting' }, { personId: 'test:actor.misfit3', role: 'supporting' },
]);
run('  same misfits on a great script (88)', worldWithWorst, hopeless.id, [
  { personId: 'test:actor.misfit1', role: 'lead' }, { personId: 'test:actor.misfit2', role: 'supporting' }, { personId: 'test:actor.misfit3', role: 'supporting' },
], 88);
console.log(`\nCast effect floor (maxPenalty): -${defaultBalance.quality.cast.maxPenalty}\n`);
