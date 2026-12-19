/**
 * Prints the base pack's people ranked by prominence in a year, with what they're known for.
 * Used to review the cast in chunks (step 7b) and to pick the top names that get hand-written profiles.
 *
 *   npx tsx tools/data/roster.ts actors 1985 [from] [count]
 *   npx tsx tools/data/roster.ts directors 1985
 *   npx tsx tools/data/roster.ts debuts           # debut years by decade, and the 1985/2015 star mix
 */
import { ageAt, defaultBalance, loadPacks, personStatsAt, type Actor, type Director } from '../../engine';
import { fsPackSource } from '../../platform/node/fsPackSource';
import { join } from 'node:path';

const [kind = 'actors', yearArg = '1985', fromArg = '1', countArg = '50'] = process.argv.slice(2);
const res = await loadPacks(fsPackSource(join(process.cwd(), 'packs')));
const db = res.db;
const year = Number(yearArg);
const at = { year, week: 26 };
const films = Object.values(db.films);
const credits = new Map<string, { n: number; best: string; bestGross: number }>();
for (const f of films) {
  const ids = (f.credits ?? []).map((c) => c.personId);
  for (const id of ids) {
    const c = credits.get(id) ?? { n: 0, best: '', bestGross: 0 };
    c.n++;
    const g = (f.gross?.domestic ?? 0) + (f.gross?.international ?? 0);
    if (g > c.bestGross) { c.bestGross = g; c.best = `${f.title} (${f.year})`; }
    credits.set(id, c);
  }
}
const name = (p: Actor | Director) => `${p.name.first} ${p.name.last}`;
const short = (id: string) => id.split(':')[1]!.replace(/^(genre|actor|director)\./, '');
const topGenres = (p: Actor | Director) => Object.entries(p.genres ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([g]) => short(g)).join('/');

if (kind === 'debuts') {
  for (const who of ['actors', 'directors'] as const) {
    const ps = Object.values(who === 'actors' ? db.actors : db.directors);
    const dec: Record<string, number> = {};
    for (const p of ps) { const d = `${Math.floor(p.debutYear / 10) * 10}s`; dec[d] = (dec[d] ?? 0) + 1; }
    console.log(who, Object.entries(dec).sort().map(([d, n]) => `${d}:${n}`).join('  '));
  }
  for (const y of [1985, 1995, 2005, 2015]) {
    const act = Object.values(db.actors).filter((a) => a.debutYear <= y && ageAt(a, y) <= 80);
    const draws = act.map((a) => personStatsAt(defaultBalance, a, { year: y, week: 26 }).stats.draw ?? 0);
    const stars = draws.filter((d) => d >= 70).length, names = draws.filter((d) => d >= 52 && d < 70).length;
    console.log(`${y}: ${act.length} working pack actors, stars ${stars}, names ${names}, others ${act.length - stars - names}`);
  }
  process.exit(0);
}

const people = Object.values(kind === 'actors' ? db.actors : db.directors) as (Actor | Director)[];
const score = (p: Actor | Director) => {
  const s = personStatsAt(defaultBalance, p as Actor, at).stats as Record<string, number>;
  return kind === 'actors' ? (s.draw ?? 0) : ((s.vision ?? 0) + (s.craft ?? 0) + (s.commercial ?? 0)) / 3;
};
const ranked = people.filter((p) => p.debutYear <= year).sort((a, b) => score(b) - score(a));
const from = Number(fromArg), count = Number(countArg);
ranked.slice(from - 1, from - 1 + count).forEach((p, i) => {
  const s = personStatsAt(defaultBalance, p as Actor, at).stats as Record<string, number>;
  const c = credits.get(p.id);
  const stats = Object.entries(s).map(([k, v]) => `${k.slice(0, 3)}${Math.round(v)}`).join(' ');
  console.log(`${String(from + i).padStart(3)} ${name(p).padEnd(22)} ${p.gender[0]} age ${ageAt(p as Actor, year)} debut ${p.debutYear} ${topGenres(p).padEnd(16)} [${p.tags.join(',')}] ${stats} | ${c?.n ?? 0} credits, best: ${c?.best ?? '-'} | ${short(p.id)}`);
  console.log(`      bio: ${p.bio}`);
});
