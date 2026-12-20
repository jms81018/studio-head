/**
 * How varied the generated text is over a played game: memo and headline repeats, and title word reuse.
 *   npx tsx tools/dev/text-variety.ts [years]
 */
import {
  absWeek, advanceWeek, defaultBalance, gameContext, greenlight, loadPacks, playContext, simplePlan, startGame, titleWords, type SimContext,
} from '../../engine';
import { fsPackSource } from '../../platform/node/fsPackSource';

const years = Number(process.argv[2] ?? 6);
const res = await loadPacks(fsPackSource(new URL('../../packs', import.meta.url).pathname));
const packBase: SimContext = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears };
let game = startGame(packBase, 'base:studio.ninth_circle', 1985, 'variety');
const end = absWeek({ year: 1985 + years, week: 1 });
let trayDupes = 0;
const deskReuse: number[] = [];
while (absWeek(game.play.date) < end && !game.play.over) {
  const base = gameContext(packBase, game.world);
  if (game.play.slate.filter((p) => !p.result).length < 3) {
    const plan = simplePlan(playContext(base, game.play), game.play);
    if (plan) game = greenlight(base, game, plan).game;
  }
  const arrived = game.play.desk.arrived;
  game = advanceWeek(base, game).game;
  const bodies = game.play.inbox.map((i) => i.body);
  trayDupes += bodies.length - new Set(bodies).size;
  if (game.play.desk.arrived !== arrived) {
    const words = game.play.desk.offers.flatMap((o) => titleWords(o.pitch.script.title));
    deskReuse.push(words.length - new Set(words).size);
  }
}
const news = game.world.chronicle.weekly.filter((e) => e.kind === 'headline').map((e) => e.text);
const skeleton = (t: string) => t.replace(/‘[^’]*’/g, '‘…’').replace(/\$[\d.]+[KMB]/g, '$…').replace(/\d+/g, '#');
const byYear = new Map<number, string[]>();
for (const f of game.world.films) byYear.set(f.year, [...(byYear.get(f.year) ?? []), f.title]);
const yearReuse = [...byYear.entries()].map(([y, titles]) => {
  const words = titles.flatMap(titleWords);
  return { y, films: titles.length, reused: words.length - new Set(words).size, distinct: new Set(words).size };
});
console.log(`${years} years played`);
console.log(`In-tray: ${game.play.inbox.length} memos kept, duplicate texts seen in any week's tray: ${trayDupes}`);
console.log(`Headlines (last two years kept weekly): ${news.length}, exact repeats ${news.length - new Set(news).size}, distinct templates used ${new Set(news.map(skeleton)).size}`);
console.log(`Pitch desks: ${deskReuse.length}, desks with a repeated title word: ${deskReuse.filter((n) => n > 0).length}`);
for (const r of yearReuse.slice(-4)) console.log(`Films released ${r.y}: ${r.films}, distinct title words ${r.distinct}, repeated words ${r.reused}`);
console.log('\nSample titles:', game.world.films.slice(-16).map((f) => f.title).join(' · '));
console.log('\nSample headlines:\n  ' + news.slice(-14).join('\n  '));
console.log('\nSample memos:\n  ' + game.play.inbox.slice(-8).map((i) => i.body).join('\n  '));
