/**
 * Fetches freely licensed photos for the people in an imported universe, into an art pack of their own.
 *   npm run import:pictures
 *   npm run import:pictures -- --start 2008 --out "D:\Somewhere"
 * Wikidata says which photo shows whom; Wikimedia Commons holds the photo, its author and its licence. Only free licences are taken, and every
 * photo's credit is written to CREDITS.txt. Nothing is ever written inside a code repository.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ArtCredits, artManifest, defaultBalance, fullName, personStatsAt, type Actor, type ArtCredit, type Director, type Executive } from '../../engine';
import { writeArt } from '../../platform/desktop/artWriter';
import { buckets, chunks, Net, type CommonsFile } from './net';
import { dataRoot } from './paths';

const WIDTH = 500;

/** Licences that let anyone use a photo: public domain, CC0, CC BY, CC BY-SA and their like. Never "non-commercial" or "no changes". */
export function freeLicense(name: string | undefined): boolean {
  if (!name || /\b(NC|ND)\b|non-?commercial|no.?deriv|fair use/i.test(name)) return false;
  return /^(CC0|CC BY|CC-BY|Public domain|PD\b|PDM|GFDL|FAL|Free Art|Attribution|OGL|KOGL|No restrictions|MIT)/i.test(name.trim());
}

/** Text out of the small pieces of HTML the site keeps authors in. */
export function plain(html: string | undefined): string {
  return (html ?? '').replace(/<(style|script)[^>]*>[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim().slice(0, 160);
}

export function creditOf(name: string, f: CommonsFile): ArtCredit {
  return { name, author: plain(f.author) || 'unknown author', license: f.license!, ...(f.licenseUrl ? { licenseUrl: f.licenseUrl } : {}), source: f.page, changes: 'made smaller; the game crops it' };
}

export const extOf = (type: string | null) => (type?.includes('png') ? 'png' : type?.includes('webp') ? 'webp' : type?.includes('jpeg') ? 'jpg' : undefined);

async function main() {
  const { root, start } = dataRoot();
  const mod = join(root, 'Mods', `real-${start}`);
  if (!existsSync(join(mod, 'actors.json'))) throw new Error(`There is no ${start} universe in ${join(root, 'Mods')} yet. Run "npm run import:world" first.`);
  const load = <T>(f: string) => JSON.parse(readFileSync(join(mod, f), 'utf8')) as T[];
  const people = new Map<string, { id: string; name: string; fame: number }>();
  const add = (p: Actor | Director | Executive, fame: number) => {
    const id = String(p.ext?.source ?? '');
    if (/^Q\d+$/.test(id)) people.set(id, { id, name: fullName(p), fame: Math.max(fame, people.get(id)?.fame ?? 0) });
  };
  const now = (p: Actor | Director, stat: string) => personStatsAt(defaultBalance, p, { year: start, week: 1 }).stats[stat] ?? 0;
  for (const a of load<Actor>('actors.json')) add(a, now(a, 'draw'));
  for (const d of load<Director>('directors.json')) add(d, now(d, 'commercial'));
  if (existsSync(join(mod, 'executives.json'))) for (const x of load<Executive>('executives.json')) add(x, 25);

  const dir = `real-${start}-portraits`;
  const pack = join(root, 'Mods', dir);
  const have = new Set((existsSync(join(pack, 'images/people')) ? readdirSync(join(pack, 'images/people')) : []).map((f) => f.replace(/\.[^.]+$/, '')));
  const kept = existsSync(join(pack, 'credits.json')) ? ArtCredits.parse(JSON.parse(readFileSync(join(pack, 'credits.json'), 'utf8'))) : {};
  const todo = [...people.values()].filter((p) => !have.has(p.id.toLowerCase()) || !kept[p.id.toLowerCase()]);
  const manifest = artManifest(`real_${start}_portraits`, `Real world, ${start}: portraits`, 'Freely licensed photos from Wikimedia Commons. Credits are in CREDITS.txt.');
  const net = new Net(join(root, 'Importer', 'cache'));
  console.log(`${people.size} people, ${people.size - todo.length} with a photo already.`);

  const fileOf = new Map<string, string>();
  for (const ids of buckets(todo.map((p) => p.id), 150)) {
    for (const r of await net.sparql(`SELECT ?p ?f WHERE { VALUES ?p { ${ids.map((i) => `wd:${i}`).join(' ')} } ?p wdt:P18 ?f }`)) {
      const f = decodeURIComponent(r.f!.slice(r.f!.lastIndexOf('/') + 1)).replace(/_/g, ' ');
      if (!fileOf.has(r.p!) || f < fileOf.get(r.p!)!) fileOf.set(r.p!, f);
    }
  }
  const files = await net.commons([...new Set(fileOf.values())].sort(), WIDTH);
  const refused: string[] = [];
  let done = 0;
  const wanted = todo.filter((p) => {
    const f = files.get(fileOf.get(p.id) ?? '');
    if (f && !freeLicense(f.license)) refused.push(`${p.name}: licence "${f.license ?? 'none given'}"`);
    return f?.url && freeLicense(f.license);
  }).sort((a, b) => b.fame - a.fame);
  for (const part of chunks(wanted, 10)) {
    const images: Record<string, Uint8Array> = {};
    const credits: Record<string, ArtCredit> = {};
    for (const p of part) {
      const f = files.get(fileOf.get(p.id)!)!;
      const got = await net.image(f.url!);
      const ext = extOf(got.type);
      if (!ext) { refused.push(`${p.name}: not a picture the game can show`); continue; }
      const key = p.id.toLowerCase();
      images[`images/people/${key}.${ext}`] = got.bytes;
      credits[key] = creditOf(p.name, f);
      have.add(key);
    }
    await writeArt(join(root, 'Mods'), dir, manifest, images, credits);
    done += part.length;
    process.stdout.write(`\r${done} of ${wanted.length} photos`);
  }

  const mine = existsSync(join(root, 'Mods/my-pictures/images/people')) ? readdirSync(join(root, 'Mods/my-pictures/images/people')).map((f) => f.replace(/\.[^.]+$/, '')) : [];
  for (const k of mine) have.add(k);
  const missing = [...people.values()].filter((p) => !have.has(p.id.toLowerCase())).sort((a, b) => b.fame - a.fame);
  const list = join(root, 'Importer', 'missing-portraits.txt');
  writeFileSync(list, [`${missing.length} of ${people.size} people have no picture, most famous first. Add them in the game: main menu, Pictures.`, '', ...missing.map((p, i) => `${String(i + 1).padStart(4)}  ${p.name} (fame ${Math.round(p.fame)})`), ...(refused.length ? ['', 'Photos left alone:', ...refused] : []), ''].join('\n'));
  console.log(`\n${people.size - missing.length} of ${people.size} people have a picture.\nPictures: ${pack}\nMissing:  ${list}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(`\n${e instanceof Error ? e.message : e}`); process.exit(1); });
}
