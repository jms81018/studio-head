import { mkdtemp, readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { artManifest, combinePackSources, loadPacks, matchArt, prefixedPackSource, type Actor } from '../engine';
import { fsPackSource } from '../platform/node/fsPackSource';
import { modsPackSource } from '../platform/desktop/modsSource';
import { writeArt, writeMyPictures } from '../platform/desktop/artWriter';
import { creditOf, freeLicense, plain } from '../tools/import/pictures';

const person = (id: string, first: string, last: string, source?: string) => ({ id, name: { first, last }, stats: {}, ...(source ? { ext: { source } } : {}) }) as unknown as Actor;
const people = [person('x:actor.a', 'Ada', 'Quill', 'Q123'), person('x:director.a', 'Ada', 'Quill', 'Q123'), person('x:actor.b', 'Zoë', "O'Marsh"), person('x:actor.c', 'Sam', 'Twin'), person('x:actor.d', 'Sam', 'Twin')];
const pic = new Uint8Array([1, 2, 3]);

describe('matching picture files to people', () => {
  it('reads names however the file spells them', () => {
    const m = matchArt(['Ada Quill.jpg', 'omarsh_zoe (2).PNG'], people);
    expect(m.map((x) => x.key)).toEqual(['q123', 'x__actor.b']);
    expect(matchArt(['q123.webp'], people)[0]!.name).toBe('Ada Quill');
    expect(matchArt(['ada-quill-headshot-1987.jpg'], people)[0]!.key).toBe('q123');
  });
  it('says why a file was not used, and never guesses', () => {
    const m = matchArt(['Ada Quill.jpg', 'ada quill 2.jpg', 'Sam Twin.jpg', 'Nobody Here.jpg', 'notes.txt'], people);
    expect(m.slice(1).every((x) => !x.key && x.why)).toBe(true);
  });
});

describe('art packs', () => {
  const load = async (mods: string) => loadPacks(combinePackSources(fsPackSource('packs'), prefixedPackSource(modsPackSource(mods), 'mods:')));
  it('gives people their pictures by id; the player\'s own win, and can turn one down', async () => {
    const mods = await mkdtemp(join(tmpdir(), 'art-'));
    const db = (await load(mods)).db;
    const [a, b, c] = Object.keys(db.actors) as [string, string, string];
    const key = (id: string) => id.replace(':', '__');
    await writeArt(mods, 'faces', artManifest('faces', 'Faces', ''), Object.fromEntries([a, b].map((i) => [`images/people/${key(i)}.jpg`, pic])), { [key(a)]: { name: 'A', author: 'Someone', license: 'CC BY 4.0', source: 'https://example.org' } });
    await writeMyPictures(mods, { [`images/people/${key(c)}.png`]: pic }, { [key(b)]: { hidden: true } });
    let r = await load(mods);
    expect(r.issues.filter((i) => i.severity !== 'info')).toEqual([]);
    expect(r.db.actors[a]!.portrait).toBe(`mods:faces/images/people/${key(a)}.jpg`);
    expect(r.db.actors[a]!.ext!.photo).toBe('Photo: Someone, CC BY 4.0');
    expect(r.db.actors[b]!.portrait).toBeUndefined();
    expect(r.db.actors[c]!.portrait).toBe(`mods:my-pictures/images/people/${key(c)}.png`);
    expect(await readFile(join(mods, 'faces/CREDITS.txt'), 'utf8')).toContain('Someone, CC BY 4.0');
    // A new picture replaces the old one, whatever its type, and lifts the refusal.
    await writeMyPictures(mods, { [`images/people/${key(c)}.jpg`]: pic, [`images/people/${key(b)}.jpg`]: pic }, { [key(b)]: { name: 'B' } });
    expect((await readdir(join(mods, 'my-pictures/images/people'))).length).toBe(2);
    r = await load(mods);
    expect(r.db.actors[b]!.portrait).toContain('my-pictures');
  });
  it('never writes over a mod that is not an art pack, or outside its folder', async () => {
    const mods = await mkdtemp(join(tmpdir(), 'art-'));
    await mkdir(join(mods, 'my-pictures'));
    await writeFile(join(mods, 'my-pictures', 'pack.json'), '{"id":"mine"}');
    await expect(writeMyPictures(mods, { 'images/people/a.jpg': pic }, {})).rejects.toThrow('art pack');
    await expect(writeArt(mods, 'ok', artManifest('ok', 'ok', ''), { 'images/people/../../a.jpg': pic }, {})).rejects.toThrow();
  });
});

describe('free photos', () => {
  it('takes only free licences', () => {
    for (const l of ['CC BY-SA 4.0', 'CC0', 'Public domain', 'CC BY 2.0']) expect(freeLicense(l)).toBe(true);
    for (const l of ['CC BY-NC 2.0', 'CC BY-ND 4.0', 'Fair use', undefined, 'All rights reserved']) expect(freeLicense(l)).toBe(false);
  });
  it('credits the author in plain text', () => {
    expect(plain('<a href="x">Pat &amp; Co</a>')).toBe('Pat & Co');
    expect(creditOf('Ada Quill', { page: 'p', author: '<b>Pat</b>', license: 'CC0' })).toMatchObject({ author: 'Pat', license: 'CC0' });
  });
});
