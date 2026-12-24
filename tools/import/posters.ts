/**
 * Fetches studio logos and film posters for an imported universe, into an art pack of their own beside the portraits.
 *   npm run import:posters
 *   npm run import:posters -- --start 2008 --out "D:\Somewhere" --films 500
 * Wikipedia's articles show them. Most posters are copyrighted: these are small copies for private play on this PC, marked "not free" in
 * CREDITS.txt, and the pack must not be shared. Nothing is ever written inside a code repository.
 * Upcoming films come first, then past films from the newest back. Stop at any time: a rerun fetches only what is missing.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ArtCredits, artManifest, datedLogoKey, recordKey, type ArtCredit, type Film, type PlannedFilm, type Studio } from '../../engine';
import { writeArt } from '../../platform/desktop/artWriter';
import { field, withoutNotes } from './infobox';
import { buckets, chunks, Net, type CommonsFile } from './net';
import { arg, dataRoot } from './paths';
import { readSettings } from './settings';
import { studioKey } from './studios';
import { extOf, freeLicense, plain } from './pictures';

const POSTER_WIDTH = 300;
const LOGO_WIDTH = 400;

/** The picture file an infobox field names: "image = Some film.jpg", or a [[File:...]] link. */
export function fileIn(article: string, ...fields: string[]): string | undefined {
  for (const f of fields) {
    const m = /(?:^|[:[\s|=])([^:[\]|{}=<>\n]+\.(?:jpe?g|png|webp|svg|gif))/i.exec(withoutNotes(field(article, f)));
    const name = m?.[1]!.trim().replace(/_/g, ' ');
    if (name) return name[0]!.toUpperCase() + name.slice(1);
  }
  return undefined;
}

/**
 * A poster stands upright; a wide picture in its place is usually a still or a title card. British cinema posters are wide too (4 by 3),
 * so one up to that shape counts when the article or the file calls it a poster.
 */
export const posterPicture = (f: CommonsFile, called = '') => !f.width || !f.height || f.height >= f.width * 1.15 || (f.width <= f.height * 1.5 && /poster|one[- ]sheet|\bquad\b/i.test(called));

export const posterCredit = (name: string, f: CommonsFile): ArtCredit => ({
  name, author: plain(f.author) || 'the rights holder', license: freeLicense(f.license) ? f.license! : 'NOT FREE: copyrighted, private use only',
  ...(f.licenseUrl && freeLicense(f.license) ? { licenseUrl: f.licenseUrl } : {}), source: f.page,
});

/** The file a credit's page shows: ".../File:Some_logo.svg". */
export const fileOfPage = (page: string | undefined) => (page ? decodeURIComponent(page.slice(page.lastIndexOf('File:') + 5)).replace(/_/g, ' ') : undefined);

interface Want { key: string; name: string; file: string; /** The caption and the file's name. */ called?: string }

async function main() {
  const { root, start } = dataRoot();
  const mod = join(root, 'Mods', `real-${start}`);
  if (!existsSync(join(mod, 'films.json'))) throw new Error(`There is no ${start} universe in ${join(root, 'Mods')} yet. Run "npm run import:world" first.`);
  const load = <T>(f: string) => (existsSync(join(mod, f)) ? JSON.parse(readFileSync(join(mod, f), 'utf8')) as T[] : []);
  const planned = load<PlannedFilm>('planned_films.json');
  const past = load<Film>('films.json').sort((a, b) => b.year - a.year || b.gross.domestic + b.gross.international - a.gross.domestic - a.gross.international);
  const films = [...planned, ...past].slice(0, Number(arg('films') ?? Infinity));
  const studios = load<Studio>('studios.json');

  const dir = `real-${start}-posters`;
  const pack = join(root, 'Mods', dir);
  const inPack = (kind: string) => new Set((existsSync(join(pack, 'images', kind)) ? readdirSync(join(pack, 'images', kind)) : []).map((f) => f.replace(/\.[^.]+$/, '')));
  const posters = inPack('posters'), logos = inPack('logos');
  const kept = existsSync(join(pack, 'credits.json')) ? ArtCredits.parse(JSON.parse(readFileSync(join(pack, 'credits.json'), 'utf8'))) : {};
  const manifest = artManifest(`real_${start}_posters`, `Real world, ${start}: posters and logos`, 'PRIVATE: most of these are copyrighted. For your own play on this PC only; do not share this folder. Sources are in CREDITS.txt.');
  const net = new Net(join(root, 'Importer', 'cache'));
  const missing: string[] = [];

  /** Download into the pack a few at a time, so stopping halfway keeps what is done. */
  const fetchAll = async (kind: 'logos' | 'posters', wants: Want[], width: number, fits: (f: CommonsFile, w: Want) => boolean) => {
    let done = 0;
    for (const group of chunks(wants, 50)) {
      const files = await net.wikiFiles([...new Set(group.map((w) => w.file))].sort(), width);
      for (const part of chunks(group, 10)) {
        const images: Record<string, Uint8Array> = {};
        const credits: Record<string, ArtCredit> = {};
        for (const w of part) {
          const f = files.get(w.file);
          if (!f?.url || !fits(f, w)) { missing.push(w.name); continue; }
          const got = await net.image(f.url);
          const ext = extOf(got.type);
          if (!ext) { missing.push(w.name); continue; }
          images[`images/${kind}/${w.key}.${ext}`] = got.bytes;
          credits[w.key] = posterCredit(w.name, f);
        }
        if (Object.keys(images).length) await writeArt(join(root, 'Mods'), dir, manifest, images, credits);
        done += part.length;
        process.stdout.write(`\r${kind === 'logos' ? `${done} of ${wants.length} logos` : `${inPack('posters').size} of ${films.length} posters`}   `);
      }
    }
  };
  const want = (id: string, name: string, article: string, ...fields: string[]): Want[] => {
    const file = fileIn(article, ...fields);
    if (!file) { missing.push(name); return []; }
    return [{ key: recordKey(id), name, file, called: `${withoutNotes(field(article, 'caption'))} ${file}` }];
  };
  const todo = <T extends { id: string }>(list: T[], have: Set<string>) => list.filter((x) => !have.has(recordKey(x.id)) || !kept[recordKey(x.id)]);

  // Logos the settings name, by date. The rest use the one in the studio's article, which is usually today's.
  const choices = new Map(readSettings(join(root, 'Importer')).studios.map((c) => [studioKey(c.name), c]));
  const datedWants = studios.flatMap((s) => (choices.get(studioKey(s.name))?.logos ?? []).flatMap((l) => {
    const m = /^(\d{4})(?:-(\d{2}))?$/.exec(l.from);
    if (!m) throw new Error(`studios.json: ${s.name} has a logo with the date "${l.from}". Write a year ("1994") or a year and month ("2020-08").`);
    return [{ id: s.id, key: datedLogoKey(s.id, Number(m[1]), Number(m[2] ?? 1)), name: `${s.name} (from ${l.from})`, file: l.file.replace(/_/g, ' ') }];
  }));
  const hasDated = new Set(datedWants.map((w) => w.id));
  // A logo chosen differently since the last run is fetched again.
  await fetchAll('logos', datedWants.filter((w) => !logos.has(w.key) || fileOfPage(kept[w.key]?.source) !== w.file), LOGO_WIDTH, () => true);

  const needLogo = todo(studios.filter((s) => !hasDated.has(s.id)), logos);
  const about = await net.intros(needLogo.map((s) => s.name));
  await fetchAll('logos', needLogo.flatMap((s) => want(s.id, s.name, about.get(s.name) ?? '', 'logo', 'image')), LOGO_WIDTH, () => true);

  const needPoster = todo(films, posters);
  console.log(`\n${films.length} films, ${films.length - needPoster.length} with a poster already. You can stop at any time and run this again: it carries on.`);
  const source = (id: string) => /\.(q\d+)$/.exec(id)?.[1]?.toUpperCase();
  const articleOf = new Map<string, string>();
  for (const ids of buckets(needPoster.flatMap((f) => source(f.id) ?? []), 150)) {
    for (const r of await net.sparql(`SELECT ?f ?article WHERE { VALUES ?f { ${ids.map((i) => `wd:${i}`).join(' ')} } ?a schema:about ?f; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?article }`)) articleOf.set(r.f!, r.article!);
  }
  for (const group of chunks(needPoster, 200)) {
    const title = (f: { id: string }) => articleOf.get(source(f.id) ?? '');
    const text = await net.intros(group.flatMap((f) => title(f) ?? []));
    await fetchAll('posters', group.flatMap((f) => want(f.id, `${f.title} (${f.year})`, text.get(title(f) ?? '') ?? '', 'image')), POSTER_WIDTH, (f, w) => posterPicture(f, w.called));
  }
  const logoKeys = [...inPack('logos')];
  const withLogo = studios.filter((s) => logoKeys.some((k) => k === recordKey(s.id) || k.startsWith(`${recordKey(s.id)}.from-`)));
  const havePosters = inPack('posters');
  const none = studios.filter((s) => !withLogo.includes(s));
  console.log(`\n${withLogo.length} of ${studios.length} studios have a logo${none.length ? ` (none for ${none.map((s) => s.name).join(', ')})` : ''}, ${films.filter((f) => havePosters.has(recordKey(f.id))).length} of these ${films.length} films have a poster.\nPictures: ${pack}`);
  if (missing.length) console.log(`No usable picture: ${missing.slice(0, 15).join(', ')}${missing.length > 15 ? ` and ${missing.length - 15} more` : ''}. The game draws its own for these.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(`\n${e instanceof Error ? e.message : e}`); process.exit(1); });
}
