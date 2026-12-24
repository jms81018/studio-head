import { mkdtemp, readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { artManifest, combinePackSources, datedLogoKey, logoAt, memoryPackSource, posterFor, recordKey, loadPacks, matchArt, prefixedPackSource, type Actor } from '../engine';
import { fsPackSource } from '../platform/node/fsPackSource';
import { modsPackSource } from '../platform/desktop/modsSource';
import { writeArt, writeMyPictures } from '../platform/desktop/artWriter';
import { creditOf, freeLicense, plain } from '../tools/import/pictures';
import { fileIn, posterCredit, posterPicture } from '../tools/import/posters';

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

describe('posters and logos', () => {
  const plan = { id: 'alt:film.paper_moon_two', title: 'The Paper Lighthouse', studioId: 'base:studio.silver_harbor', year: 1986, week: 10, genre: 'base:genre.drama', credits: [{ name: 'Ada Quill', role: 'lead' }] };
  const files = { alt: { 'pack.json': { id: 'alt', name: 'Alt', version: '1.0.0', formatVersion: 1, dependencies: ['base'] }, 'planned_films.json': [plan] } };

  it('go to films and studios by record id, and leave everything else as it was', async () => {
    const mods = await mkdtemp(join(tmpdir(), 'art-'));
    const load = () => loadPacks(combinePackSources(fsPackSource('packs'), memoryPackSource(files), prefixedPackSource(modsPackSource(mods), 'mods:')));
    const before = (await load()).db;
    const past = Object.values(before.films)[0]!, studio = Object.keys(before.studios)[0]!, face = Object.keys(before.actors)[0]!;
    await writeArt(mods, 'art', artManifest('art', 'Art', ''), {
      [`images/posters/${recordKey(past.id)}.jpg`]: pic, [`images/posters/${recordKey(plan.id)}.png`]: pic, [`images/logos/${recordKey(studio)}.webp`]: pic, [`images/people/${recordKey(face)}.jpg`]: pic,
    }, {});
    // A new poster takes the old one's place, whatever its type; the portrait pack's other pictures stay.
    await writeArt(mods, 'art', artManifest('art', 'Art', ''), { [`images/posters/${recordKey(past.id)}.png`]: pic }, {});
    const r = await load();
    expect(r.issues.filter((i) => i.pack === 'art')).toEqual([]);
    expect(posterFor(r.db, { id: past.id, title: past.title })).toBe(`mods:art/images/posters/${recordKey(past.id)}.png`);
    expect(r.db.studios[studio]!.logo).toBe(`mods:art/images/logos/${recordKey(studio)}.webp`);
    expect(r.db.actors[face]!.portrait).toBeTruthy();
    expect(Object.values(r.db.films).filter((f) => f.poster)).toHaveLength(1);
    expect(Object.values(r.db.studios).filter((s) => s.logo)).toHaveLength(1);
    expect(Object.values(before.films).some((f) => f.poster)).toBe(false);
    await expect(writeArt(mods, 'art', artManifest('art', 'Art', ''), { 'images/other/a.jpg': pic }, {})).rejects.toThrow();
  });

  it('a studio\'s logo follows the calendar', async () => {
    const mods = await mkdtemp(join(tmpdir(), 'art-'));
    const id = 'base:studio.silver_harbor';
    await writeArt(mods, 'art', artManifest('art', 'Art', ''), Object.fromEntries([datedLogoKey(id, 1986), datedLogoKey(id, 2020, 8), datedLogoKey(id, 2001)].map((k) => [`images/logos/${k}.png`, pic])), {});
    const s = (await loadPacks(combinePackSources(fsPackSource('packs'), prefixedPackSource(modsPackSource(mods), 'mods:')))).db.studios[id]!;
    const at = (year: number, week = 1) => /from-([\d-]+)/.exec(logoAt(s, { year, week })!)![1];
    expect([at(1980), at(1986), at(2000, 52), at(2001), at(2020, 26), at(2020, 34), at(2030)]).toEqual(['1986', '1986', '1986', '2001', '2001', '2020-08', '2020-08']);
    expect(logoAt({ logo: 'x' }, { year: 1990, week: 1 })).toBe('x');
    expect(logoAt({}, { year: 1990, week: 1 })).toBeUndefined();
  });

  it('a planned film keeps its poster until it is retitled or its lead is recast', async () => {
    const { db } = await loadPacks(combinePackSources(fsPackSource('packs'), memoryPackSource(files)));
    db.planned_films[plan.id]!.poster = 'x';
    const [a, b] = Object.values(db.actors) as [Actor, Actor];
    a.name = { first: 'Ada', last: 'Quill' };
    const f = { planId: plan.id, title: plan.title };
    expect(posterFor(db, f)).toBe('x');
    expect(posterFor(db, { ...f, leadIds: [a.id] })).toBe('x');
    expect(posterFor(db, { ...f, leadIds: [b.id] })).toBeUndefined();
    expect(posterFor(db, { ...f, title: 'Something Else' })).toBeUndefined();
    // A finished film of the player's carries a production id, not the plan's.
    expect(posterFor(db, { id: 'prod.1', title: plan.title, leadIds: [a.id] })).toBe('x');
    expect(posterFor(db, { id: 'prod.1', title: plan.title, leadIds: [b.id] })).toBeUndefined();
  });

  it('reads the picture an article names, and marks copyrighted ones', () => {
    const box = (v: string) => `{{Infobox film\n| name = The Paper Lighthouse\n| image = ${v}\n| director = Ada Quill\n}}`;
    expect(fileIn(box('paper_Lighthouse poster.jpg'), 'image')).toBe('Paper Lighthouse poster.jpg');
    expect(fileIn(box('[[File:Lighthouse.png|250px|alt=A lamp]]'), 'image')).toBe('Lighthouse.png');
    expect(fileIn(box('<!-- no.jpg --> Lamp (film).JPG <ref>x</ref>'), 'image')).toBe('Lamp (film).JPG');
    expect(fileIn(box(''), 'image')).toBeUndefined();
    expect(posterPicture({ page: '', width: 270, height: 400 })).toBe(true);
    expect(posterPicture({ page: '', width: 400, height: 225 })).toBe(false);
    // A British cinema poster is wide; a still of the same shape isn't a poster, nor is a banner far wider.
    expect(posterPicture({ page: '', width: 365, height: 273 }, 'Theatrical release poster')).toBe(true);
    expect(posterPicture({ page: '', width: 365, height: 273 }, 'The cast on the set')).toBe(false);
    expect(posterPicture({ page: '', width: 800, height: 273 }, 'Poster')).toBe(false);
    expect(posterCredit('X', { page: 'p', license: 'Fair use' }).license).toMatch(/NOT FREE/);
    expect(posterCredit('X', { page: 'p', license: 'Public domain' }).license).toBe('Public domain');
  });
});
