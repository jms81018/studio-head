/**
 * A later start year, checked: the star mix of the built world, and how the simple bot fares in the
 * weekly game from that year compared with 1985.
 *   npx tsx tools/dev/start-year.ts [year=2015] [runs=6] [studio=base:studio.ninth_circle]
 */
import {
  absWeek, advanceWeek, ageAt, buildWorld, defaultBalance, gameContext, greenlight, indexStatChanges, ledgerProfit, loadPacks,
  personStatsAt, playContext, simplePlan, startGame, type SimContext,
} from '../../engine';
import { fsPackSource } from '../../platform/node/fsPackSource';

const year = Number(process.argv[2] ?? 2015);
const runs = Number(process.argv[3] ?? 6);
const studio = process.argv[4] ?? 'base:studio.ninth_circle';
const YEARS = 10;
const res = await loadPacks(fsPackSource(new URL('../../packs', import.meta.url).pathname));
const packBase: SimContext = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears };

function mix(start: number) {
  const built = start > 1985 ? buildWorld(packBase, start, 'mix') : undefined;
  const ctx = built ? { ...gameContext(packBase, built.world), statChanges: indexStatChanges(built.statChanges) } : packBase;
  const t = { stars: 0, names: 0, others: 0 };
  for (const a of Object.values(ctx.db.actors)) {
    if (a.debutYear > start || ageAt(a, start) < 18 || ageAt(a, start) > 75) continue;
    const d = personStatsAt(ctx.cfg, a, { year: start, week: 10 }, ctx.statChanges).stats.draw ?? 0;
    t[d >= 75 ? 'stars' : d >= 55 ? 'names' : 'others']++;
  }
  const n = t.stars + t.names + t.others;
  const pct = (x: number) => `${Math.round((100 * x) / n)}%`;
  console.log(`${start}: ${n} working actors; stars (draw 75+) ${t.stars} ${pct(t.stars)}, names (55-74) ${t.names} ${pct(t.names)}, others ${t.others} ${pct(t.others)}`);
}

function economy(start: number) {
  let films = 0, losing = 0, profitable = 0, years = 0, overdrawn = 0;
  const margins: number[] = [];
  for (let s = 0; s < runs; s++) {
    const seed = `start-year-${s}`;
    let g = startGame(packBase, studio, start, seed, start > 1985 ? buildWorld(packBase, start, seed) : undefined);
    const end = absWeek({ year: start + YEARS, week: 1 });
    let wentUnder = false;
    while (absWeek(g.play.date) < end) {
      const base = gameContext(packBase, g.world);
      if (g.play.slate.filter((p) => !p.result).length < 3) {
        const plan = simplePlan(playContext(base, g.play), g.play);
        if (plan) g = greenlight(base, g, plan).game;
      }
      g = advanceWeek(base, g).game;
      if (g.play.cash < 0) wentUnder = true;
    }
    if (wentUnder) overdrawn++;
    let profit = 0, spent = 0;
    for (const l of g.play.ledger) {
      if (l.year >= start + YEARS) continue;
      years++;
      if (ledgerProfit(l) >= 0) profitable++;
      profit += ledgerProfit(l);
      spent += l.spent + l.marketing + l.overhead;
    }
    margins.push(profit / spent);
    films += g.play.films.length;
    losing += g.play.films.filter((f) => f.profit < 0).length;
  }
  margins.sort((a, b) => a - b);
  const p = (x: number) => `${Math.round(100 * x)}%`;
  console.log(`${start}: ${runs} runs x ${YEARS} years, simple bot at ${studio}: films losing money ${p(losing / films)}, profitable years ${p(profitable / years)}, ` +
    `margin median ${p(margins[Math.floor(runs / 2)]!)} (range ${p(margins[0]!)} to ${p(margins.at(-1)!)}), overdrawn at some point ${overdrawn}/${runs}`);
}

console.log('Star mix');
mix(1985);
mix(year);
console.log('\nWeekly game economy');
economy(1985);
economy(year);
