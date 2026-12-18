/**
 * Run named production scenarios through the quality model many times and
 * print the spread. Use it to judge how the formula feels while tuning
 * config/balance.json → quality.
 *   npx tsx tools/dev/quality-scenarios.ts [runs]
 */
import { resolve } from 'node:path';
import { budgetNeeded, computeQuality, defaultBalance, loadPacks, Rng, type CastSlot, type FilmPlan, type SimContext } from '../../engine';
import { fsPackSource } from '../../platform/node/fsPackSource';

const RUNS = Number(process.argv[2] ?? 5000);
const res = await loadPacks(fsPackSource(resolve('packs')));
const ctx: SimContext = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears };
const date = { year: 1985, week: 10 };

const A = (s: string) => `base:actor.${s}`;
const lead = (s: string): CastSlot => ({ personId: A(s), role: 'lead' });
const sup = (s: string): CastSlot => ({ personId: A(s), role: 'supporting' });

interface Scenario { name: string; genre: string; script: number; director: string; cast: CastSlot[]; budget?: number }

const scenarios: Scenario[] = [
  { name: 'Great drama script, great director, strong cast', genre: 'drama', script: 88, director: 'viktor_allard', cast: [lead('agnes_thorley'), sup('rex_calloway'), sup('rosalind_adeyemi')] },
  { name: 'Great drama script, weak director, strong cast', genre: 'drama', script: 88, director: 'teddy_brennan', cast: [lead('agnes_thorley'), sup('rex_calloway'), sup('rosalind_adeyemi')] },
  { name: 'Bad drama script, great director, strong cast', genre: 'drama', script: 28, director: 'viktor_allard', cast: [lead('agnes_thorley'), sup('rex_calloway'), sup('rosalind_adeyemi')] },
  { name: 'Bad drama script, weak director, strong cast', genre: 'drama', script: 28, director: 'teddy_brennan', cast: [lead('agnes_thorley'), sup('rex_calloway'), sup('rosalind_adeyemi')] },
  { name: 'Bad romance script, two big stars', genre: 'romance', script: 28, director: 'teddy_brennan', cast: [lead('sterling_ashby'), lead('tamsin_greer')] },
  { name: 'Bad romance script, journeyman cast', genre: 'romance', script: 28, director: 'teddy_brennan', cast: [lead('gus_halvorsen'), lead('celeste_duvall')] },
  { name: 'Great romance script, journeyman cast', genre: 'romance', script: 85, director: 'teddy_brennan', cast: [lead('gus_halvorsen'), lead('celeste_duvall')] },
  { name: 'Average action script, action director, action star', genre: 'action', script: 55, director: 'rosa_kincaid', cast: [lead('cole_brannigan'), sup('buck_stoddard')] },
  { name: '  same, at half the budget it needs', genre: 'action', script: 55, director: 'rosa_kincaid', cast: [lead('cole_brannigan'), sup('buck_stoddard')], budget: 0.5 },
  { name: '  same, at double the budget', genre: 'action', script: 55, director: 'rosa_kincaid', cast: [lead('cole_brannigan'), sup('buck_stoddard')], budget: 2 },
  { name: 'Average action script, prestige actress miscast as lead', genre: 'action', script: 55, director: 'rosa_kincaid', cast: [lead('agnes_thorley'), sup('buck_stoddard')] },
  { name: 'Average drama script, half the budget it needs', genre: 'drama', script: 55, director: 'viktor_allard', cast: [lead('marisol_vega_hart')], budget: 0.5 },
  { name: 'Average comedy, volatile comic lead (risky set)', genre: 'comedy', script: 55, director: 'teddy_brennan', cast: [lead('mickey_szabo'), sup('lou_pellegrino')] },
];

const pct = (xs: number[], p: number) => xs[Math.min(xs.length - 1, Math.floor(p * xs.length))]!;
const f1 = (n: number) => (n >= 0 ? '+' : '') + n.toFixed(1);

console.log(`\nQuality scenarios, ${RUNS} runs each, shooting in 1985 (scores 1-100)\n`);
console.log('scenario'.padEnd(58) + 'avg  p10  p90  ≥75   ≤35  | exec  story  cast  budget  troubled magic');
for (const s of scenarios) {
  const genre = res.db.genres[`base:genre.${s.genre}`]!;
  const plan: FilmPlan = {
    script: { id: 'x', title: s.name, genre: genre.id, logline: '', quality: s.script, scope: 1 },
    studioId: 'base:studio.silver_harbor', directorId: `base:director.${s.director}`, cast: s.cast,
    budget: budgetNeeded(ctx, genre, 1, date.year) * (s.budget ?? 1), shootDate: date,
  };
  const rng = new Rng(s.name);
  const qs: number[] = [];
  let exec = 0, story = 0, cast = 0, budget = 0, troubled = 0, magic = 0;
  for (let i = 0; i < RUNS; i++) {
    const b = computeQuality(ctx, plan, rng);
    qs.push(b.quality);
    exec += b.directorExecution; story += b.story; cast += b.castEffect; budget += b.budgetEffect;
    if (b.event === 'troubled') troubled++;
    if (b.event === 'magic') magic++;
  }
  qs.sort((a, b) => a - b);
  const avg = qs.reduce((a, b) => a + b, 0) / RUNS;
  const hi = qs.filter((q) => q >= 75).length / RUNS;
  const lo = qs.filter((q) => q <= 35).length / RUNS;
  console.log(
    s.name.padEnd(58) +
    `${avg.toFixed(0).padStart(3)}  ${String(pct(qs, 0.1)).padStart(3)}  ${String(pct(qs, 0.9)).padStart(3)}  ${(hi * 100).toFixed(0).padStart(3)}%  ${(lo * 100).toFixed(0).padStart(3)}%  |` +
    ` ${(exec / RUNS).toFixed(0).padStart(4)}  ${(story / RUNS).toFixed(0).padStart(5)}  ${f1(cast / RUNS).padStart(5)}  ${f1(budget / RUNS).padStart(6)}  ${(troubled / RUNS * 100).toFixed(1).padStart(6)}%  ${(magic / RUNS * 100).toFixed(1)}%`,
  );
}
console.log('\nexec = director execution, story = script after direction, cast/budget = quality points added.\n');
