/**
 * One film from pitch to results, printed as a readable report.
 *   npx tsx tools/dev/one-film.ts [seed] [lead actor slug] [genre slug]
 *   npx tsx tools/dev/one-film.ts 7 agnes_thorley action
 */
import { resolve } from 'node:path';
import {
  actorFee, budgetNeeded, defaultBalance, generatePitch, loadPacks, Rng, simulateFilm, typicalMarketing,
  type FilmPlan, type SimContext,
} from '../../engine';
import { fsPackSource } from '../../platform/node/fsPackSource';

const [seed = '1', leadSlug = 'cole_brannigan', genreSlug = 'action'] = process.argv.slice(2);
const res = await loadPacks(fsPackSource(resolve('packs')));
const ctx: SimContext = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears };
const rng = new Rng(seed);
const M = (v: number) => `$${(v / 1e6).toFixed(1)}M`;
const date = { year: 1985, week: 10 };
const release = { year: 1985, week: 24 };

const genre = res.db.genres[`base:genre.${genreSlug}`]!;
const pitch = generatePitch(ctx, rng, genre.id);
const lead = res.db.actors[`base:actor.${leadSlug}`]!;
const director = genre.id === 'base:genre.drama' ? 'viktor_allard' : genre.id === 'base:genre.comedy' ? 'teddy_brennan' : 'rosa_kincaid';
const plan: FilmPlan = {
  script: pitch.script,
  studioId: 'base:studio.ninth_circle',
  directorId: `base:director.${director}`,
  cast: [
    { personId: lead.id, role: 'lead' },
    { personId: 'base:actor.nadia_kowalczyk', role: 'supporting' },
    { personId: 'base:actor.gus_halvorsen', role: 'supporting' },
  ],
  budget: Math.round(budgetNeeded(ctx, genre, pitch.script.scope, date.year) * 1.1),
  shootDate: date,
};
const marketing = Math.round(typicalMarketing(ctx, genre, release.year) * pitch.script.scope);
const r = simulateFilm(ctx, { plan, beatIds: ['base:beat.plot_twist', 'base:beat.post_credits'], release: { date: release, marketing }, saveSeed: 'dev' }, rng);

console.log(`\n━━ PITCH ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
console.log(`"${pitch.script.title}" (${genre.name}, scope ${pitch.script.scope})`);
console.log(`${pitch.script.logline}`);
console.log(`Coverage: ${pitch.coverage}    [hidden quality ${pitch.script.quality}]`);
console.log(`\n━━ PRODUCTION ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
console.log(`Director ${director}, lead ${lead.name.first} ${lead.name.last} (asks ${M(actorFee(ctx, lead, 'lead', date))})`);
console.log(`Budget ${M(plan.budget)} production (needs ${M(r.quality.budgetNeeded)}) + ${M(r.costs.feesTotal)} fees + ${M(marketing)} marketing = ${M(r.costs.total)}`);
const q = r.quality;
console.log(`Quality: script ${q.script} → story ${q.story.toFixed(0)} (director exec ${q.directorExecution.toFixed(0)}), cast ${q.castEffect >= 0 ? '+' : ''}${q.castEffect.toFixed(1)}, budget ${q.budgetEffect >= 0 ? '+' : ''}${q.budgetEffect.toFixed(1)}, luck ${q.noise >= 0 ? '+' : ''}${q.noise.toFixed(1)}${q.event ? `, ${q.event.toUpperCase()} ${q.eventEffect > 0 ? '+' : ''}${q.eventEffect}` : ''}`);
for (const p of q.performances) console.log(`  ${p.personId.split('.')[1]!.padEnd(18)} fit ${p.fit.toFixed(0).padStart(3)} → performance ${p.performance.toFixed(0).padStart(3)}${p.againstType ? (p.inspired ? '  ★ INSPIRED (against type)' : '  (against type)') : ''}`);
console.log(`Story beats: ${r.beats.beats.map((b) => `${b.name} ${b.quality >= 0 ? '+' : ''}${b.quality.toFixed(1)}`).join(', ')}  → final quality ${r.finalQuality}`);
console.log(`\n━━ REVIEWS ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
for (const rv of r.reviews) console.log(`  ${String(rv.score).padStart(3)}  ${rv.name.padEnd(20)} ${rv.outlet.padEnd(26)} "${rv.quote}"`);
console.log(`Critics ${r.criticScore}   Audience ${r.audienceScore}`);
console.log(`\n━━ BOX OFFICE ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
console.log(`Opening weekend ${M(r.boxOffice.openingWeekend)} against ${r.competitors.length} other releases nearby`);
console.log(`Weekly: ${r.boxOffice.weekly.slice(0, 8).map(M).join('  ')}${r.boxOffice.weekly.length > 8 ? ' …' : ''}`);
console.log(`Domestic ${M(r.boxOffice.domestic)} (legs ${r.boxOffice.legs.toFixed(2)}×) + international ${M(r.boxOffice.international)} = ${M(r.worldwide)} worldwide`);
console.log(`Factors: ${Object.entries(r.boxOffice.factors).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', ')}`);
console.log(`\n━━ RESULT ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
console.log(`Theatrical rentals     ${M(r.revenueSplit.theatrical)}`);
console.log(`Home video and TV     ${M(r.revenueSplit.ancillary)}`);
console.log(`Costs                −${M(r.costs.total)}  (script ${M(r.costs.script)}, production ${M(r.costs.production)}, fees ${M(r.costs.feesTotal)}, marketing ${M(r.costs.marketing)})`);
console.log(`Profit               ${r.profit >= 0 ? ' ' : '−'}${M(Math.abs(r.profit))}   ROI ${r.roi.toFixed(2)}   ${r.verdict.toUpperCase()}   legacy ${r.legacy}`);
if (r.revenueSplit.theatrical < r.costs.total && r.profit > 0) console.log(`  Lost money in theaters; home video and TV turned it into a profit.`);
for (const c of r.statChanges) console.log(`  ${c.personId.split('.')[1]} draw ${c.delta > 0 ? '+' : ''}${c.delta} (${c.reason})`);
for (const d of r.discoveries) console.log(`  learned: ${d.personId.split('.')[1]} ${d.stat} is ${d.range.lo}–${d.range.hi}`);
console.log('');
