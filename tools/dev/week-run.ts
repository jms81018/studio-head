/**
 * Play the weekly game headless for a few years with a simple bot, and print what happened:
 * cash by year, films, how busy the talent is, a sample chart and the attention-worthy inbox.
 *   npx tsx tools/dev/week-run.ts [years] [seed] [studio]
 */
import { resolve } from 'node:path';
import {
  absWeek, advanceWeek, defaultBalance, gameContext, frontPage, greenlight, ledgerProfit, loadPacks, playContext, simplePlan, startGame, unavailable,
  type SimContext,
} from '../../engine';
import { fsPackSource } from '../../platform/node/fsPackSource';

const years = Number(process.argv[2] ?? 3);
const seed = process.argv[3] ?? 'dev';
const studio = process.argv[4] ?? 'base:studio.ninth_circle';
const res = await loadPacks(fsPackSource(resolve('packs')));
const packBase: SimContext = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears };
let game = startGame(packBase, studio, 1985, seed);
const m = (v: number) => `$${(v / 1e6).toFixed(1)}M`;
console.log(`Start ${game.play.date.year} w${game.play.date.week}: cash ${m(game.play.cash)}`);
let busyActors = 0;
let busyDirectors = 0;
let samples = 0;
const t0 = performance.now();
const end = absWeek({ year: game.play.startYear + years, week: 10 });
while (absWeek(game.play.date) < end && !game.play.over) {
  const base = gameContext(packBase, game.world);
  const ctx = playContext(base, game.play);
  if (game.play.slate.filter((p) => !p.result).length < 3) {
    const plan = simplePlan(ctx, game.play);
    if (plan) game = greenlight(base, game, plan).game;
  }
  const r = advanceWeek(base, game);
  game = r.game;
  const busy = unavailable(ctx, game.play);
  busyActors += [...busy.keys()].filter((id) => base.db.actors[id]).length / Object.keys(base.db.actors).length;
  busyDirectors += [...busy.keys()].filter((id) => base.db.directors[id]).length / Object.keys(base.db.directors).length;
  samples++;
  for (const e of r.events) if (e.attention) console.log(`  ${e.date.year} w${String(e.date.week).padStart(2)} [${e.kind}] ${e.title}: ${e.body}`);
}
const ms = performance.now() - t0;
console.log(`\n${samples} weeks in ${ms.toFixed(0)} ms (${(ms / samples).toFixed(1)} ms/week)`);
for (const l of game.play.ledger) {
  console.log(`${l.year}: profit ${m(ledgerProfit(l))} (spent ${m(l.spent)}, marketing ${m(l.marketing)}, overhead ${m(l.overhead)}, theatrical ${m(l.theatrical)}, video/TV ${m(l.ancillary)})`);
}
console.log(`cash ${m(game.play.cash)}; films finished ${game.play.films.length}; in slate ${game.play.slate.length}`);
for (const f of game.play.films) console.log(`  ${f.release.year} ${f.title.padEnd(28)} ${f.verdict.padEnd(10)} opened ${m(f.openingWeekend)} profit ${m(f.profit)}`);
console.log(`Unavailable for a new shoot, on average: actors ${(100 * busyActors / samples).toFixed(0)}%, directors ${(100 * busyDirectors / samples).toFixed(0)}%`);
const credited = game.world.films.filter((f) => f.source === 'background' && f.credits.length).length;
console.log(`World films: ${game.world.films.length} (${credited} rival films with real cast), headlines kept ${game.world.chronicle.weekly.length}`);
const base = gameContext(packBase, game.world);
const page = frontPage(playContext(base, game.play), game);
console.log(`People who entered the business: ${game.world.people.actors.length} actors, ${game.world.people.directors.length} directors`);
console.log(`\nChart ${page.date.year} w${page.date.week}:`);
for (const r of page.chart) {
  console.log(`  ${String(r.rank).padStart(2)} ${String(r.lastRank ?? 'new').padStart(3)} ${r.title.padEnd(30)} ${m(r.weekend).padStart(8)} total ${m(r.total).padStart(8)} wk ${r.weeks}${r.productionId ? '  <- you' : ''}`);
}
console.log('Headlines:', page.headlines);
