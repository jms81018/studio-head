/**
 * Gives the base pack's history its producers: npx tsx tools/data/film-producers.ts
 * Run it after rebuild-history.ts. About six films in ten name one, chosen by genre and by who was working that year. Deterministic.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import type { Executive, Film } from '../../engine';
import { Rng } from '../../engine';

const read = <T>(f: string) => JSON.parse(readFileSync(`packs/base/${f}.json`, 'utf8')) as T;
const people = read<Executive[]>('executives').filter((x) => x.roles.includes('producer'));
const films = read<Film[]>('films');
const load = new Map<string, number>();
for (const f of films) {
  const rng = new Rng(`producer:${f.id}`);
  delete f.producers;
  const at = (x: Executive) => x.jobs.find((j) => j.from <= f.year && (j.to ?? 9999) >= f.year)?.studioId;
  const free = people.filter((x) => x.debutYear <= f.year && (x.retireYear ?? 9999) >= f.year && (!at(x) || at(x) === f.studioId) && (load.get(`${x.id}${f.year}`) ?? 0) < 4);
  if (!free.length || !rng.chance(0.6)) continue;
  const x = rng.weighted(free, (p) => Math.exp((p.genres[f.genre] ?? -4) / 4) * (at(p) ? 3 : 1));
  load.set(`${x.id}${f.year}`, (load.get(`${x.id}${f.year}`) ?? 0) + 1);
  f.producers = [x.id];
}
writeFileSync('packs/base/films.json', `[\n${films.map((f) => `  ${JSON.stringify(f)}`).join(',\n')}\n]\n`);
console.log(`${films.filter((f) => f.producers).length} of ${films.length} films name a producer`);
