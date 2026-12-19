/**
 * The desktop build's file handling, on real folders on disk: mods, broken mods, saves.
 * This is the same code the Electron main process runs (platform/desktop, platform/node);
 * tools/dev/desktop-check.cjs then drives the real Electron app on top of it.
 */
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { combinePackSources, defaultBalance, loadPacks, prefixedPackSource, startGame, summarize, toSaveFile, readSaveFile } from '../engine';
import { desktopApi } from '../platform/desktop/api';
import { MOD_DIR_PREFIX, modAssetUrl } from '../platform/desktop/bridge';
import { desktopFolders, ensureFolders } from '../platform/desktop/folders';
import { insideRoot } from '../platform/desktop/modsSource';
import { fsPackSource } from '../platform/node/fsPackSource';
import { checkSlot } from '../platform/node/fsSaveStore';

let home: string;
const folders = () => desktopFolders('/unused', home);

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'studio-head-'));
  await ensureFolders(folders());
});
afterEach(async () => {
  await rm(home, { recursive: true, force: true });
});

/** Base packs as bundled, plus the mods folder: what the desktop game window loads. */
const loadWithMods = () => {
  const api = desktopApi(folders());
  return loadPacks(combinePackSources(fsPackSource('packs'), prefixedPackSource(api.mods, MOD_DIR_PREFIX)));
};
const writeJson = (path: string, data: unknown) => writeFile(path, typeof data === 'string' ? data : JSON.stringify(data, null, 2));

describe('desktop folders', () => {
  it('creates Saves and Mods with a readme, and is safe to run twice', async () => {
    const f = folders();
    expect(f.saves).toBe(join(home, 'Saves'));
    expect(f.mods).toBe(join(home, 'Mods'));
    await ensureFolders(f);
    expect((await readdir(home)).sort()).toEqual(['Mods', 'Saves']);
    expect(await readFile(join(f.mods, 'README.txt'), 'utf8')).toContain('pack.json');
  });

  it('defaults to Documents/Studio Head', () => {
    expect(desktopFolders('/docs').root).toBe(join('/docs', 'Studio Head'));
  });
});

describe('mods from a real folder', () => {
  it('loads the example mod copied into the mods folder', async () => {
    await cp('examples/mods/director-cut', join(folders().mods, 'director-cut'), { recursive: true });
    const res = await loadWithMods();
    expect(res.hasErrors).toBe(false);
    const mod = res.packs.find((p) => p.manifest.id === 'director_cut')!;
    expect(mod.dir).toBe('mods:director-cut');
    expect(mod.status).toBe('loaded');
    expect(res.db.actors['director_cut:actor.vera_lindgren']?.name.last).toBe('Lindgren');
    expect(res.db.directors['base:director.viktor_allard']?.hidden.ego).toBe(95);
    expect(res.conflicts.some((c) => c.winner === 'director_cut')).toBe(true);
  });

  it('serves a mod portrait from the mods folder', async () => {
    const dir = join(folders().mods, 'faces');
    await mkdir(join(dir, 'images', 'actors'), { recursive: true });
    await writeFile(join(dir, 'images', 'actors', 'dana.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    await writeJson(join(dir, 'pack.json'), { id: 'faces', name: 'Faces', version: '1.0.0', formatVersion: 1, author: 't', dependencies: ['base'] });
    await writeJson(join(dir, 'patches.json'), [{ target: 'base:actor.dana_whitlock', set: { portrait: 'images/actors/dana.png' } }]);
    const res = await loadWithMods();
    const key = res.db.actors['base:actor.dana_whitlock']!.portrait!;
    expect(key).toBe('mods:faces/images/actors/dana.png');
    expect(modAssetUrl(key)).toBe('studio-mod://pack/faces/images/actors/dana.png');
    expect(insideRoot(folders().mods, 'faces', 'images/actors/dana.png')).toBe(join(dir, 'images', 'actors', 'dana.png'));
  });

  it('a mod can share a folder name with a bundled pack without clashing', async () => {
    await cp('examples/mods/director-cut', join(folders().mods, 'base'), { recursive: true });
    const res = await loadWithMods();
    expect(res.packs.map((p) => p.dir)).toEqual(expect.arrayContaining(['base', 'mods:base']));
    expect(res.hasErrors).toBe(false);
  });

  it('works with no mods folder at all', async () => {
    await rm(folders().mods, { recursive: true });
    const res = await loadWithMods();
    expect(res.hasErrors).toBe(false);
    expect(res.packs.some((p) => p.dir.startsWith(MOD_DIR_PREFIX))).toBe(false);
  });
});

describe('broken mods never stop the game', () => {
  it('reports each kind of break with the file, and still loads the base game and good mods', async () => {
    const m = folders().mods;
    await cp('examples/mods/director-cut', join(m, 'good'), { recursive: true });
    // 1. a folder with no pack.json
    await mkdir(join(m, 'no-manifest'));
    await writeFile(join(m, 'no-manifest', 'actors.json'), '[]');
    // 2. pack.json that isn't JSON
    await mkdir(join(m, 'bad-json'));
    await writeFile(join(m, 'bad-json', 'pack.json'), '{ "id": "bad_json", ');
    // 3. pack.json missing required fields
    await mkdir(join(m, 'bad-manifest'));
    await writeJson(join(m, 'bad-manifest', 'pack.json'), { name: 'No id' });
    // 4. a good manifest, with a data file that isn't JSON and a record with a bad stat
    await mkdir(join(m, 'bad-data'));
    await writeJson(join(m, 'bad-data', 'pack.json'), { id: 'bad_data', name: 'Bad data', version: '1.0.0', formatVersion: 1, author: 't', dependencies: ['base'] });
    await writeFile(join(m, 'bad-data', 'studios.json'), '[{ oops');
    const vera = JSON.parse(await readFile('examples/mods/director-cut/actors/newcomers.json', 'utf8'))[0];
    await writeJson(join(m, 'bad-data', 'actors.json'), [
      { ...vera, id: 'bad_data:actor.ok_one' },
      { ...vera, id: 'bad_data:actor.too_good', stats: { ...vera.stats, charisma: 140 } },
    ]);
    // 5. a mod that needs a pack nobody has
    await mkdir(join(m, 'orphan'));
    await writeJson(join(m, 'orphan', 'pack.json'), { id: 'orphan', name: 'Orphan', version: '1.0.0', formatVersion: 1, author: 't', dependencies: ['missing_pack'] });
    // 6. stray files in the mods folder itself
    await writeFile(join(m, 'notes.txt'), 'hello');
    await writeFile(join(m, 'pack.json'), '{}');
    // 7. a Windows editor's byte-order mark is fine
    await mkdir(join(m, 'bom'));
    await writeFile(join(m, 'bom', 'pack.json'), '\uFEFF' + JSON.stringify({ id: 'bom', name: 'BOM', version: '1.0.0', formatVersion: 1, author: 't', dependencies: ['base'] }));

    const res = await loadWithMods();
    const errs = res.issues.filter((i) => i.severity === 'error');
    const errFor = (pack: string) => errs.filter((i) => i.pack === pack).map((i) => `${i.file ?? ''} ${i.path ?? ''} ${i.message}`).join('\n');

    expect(errFor('mods:no-manifest')).toMatch(/no pack\.json/);
    expect(errFor('mods:bad-json')).toMatch(/pack\.json.*cannot read pack\.json/);
    expect(errFor('mods:bad-manifest')).toMatch(/pack\.json/);
    expect(errFor('bad_data')).toMatch(/studios\.json.*invalid JSON/);
    expect(errFor('bad_data')).toMatch(/actors\.json.*charisma/);
    expect(errFor('orphan')).toMatch(/missing dependency: missing_pack/);
    expect(errFor('bom')).toBe('');

    // Everything that could load did.
    expect(res.db.actors['bad_data:actor.ok_one']).toBeDefined();
    expect(res.db.actors['bad_data:actor.too_good']).toBeUndefined();
    expect(res.db.actors['director_cut:actor.vera_lindgren']).toBeDefined();
    expect(res.packs.find((p) => p.manifest.id === 'bom')?.status).toBe('loaded');
    expect(Object.keys(res.db.studios).length).toBeGreaterThanOrEqual(3);

    // And a game still starts on it.
    const studioId = Object.keys(res.db.studios)[0]!;
    expect(() => startGame({ cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears }, studioId, 1985, 'mods')).not.toThrow();
  });

  it('refuses paths that leave the mods folder', async () => {
    const api = desktopApi(folders());
    await expect(api.mods.readText('..', 'Saves/autosave.shsave')).rejects.toThrow(/leaves the mods folder/);
    await expect(api.mods.readText('x', '../../secret.txt')).rejects.toThrow(/leaves the mods folder/);
    expect(() => insideRoot(folders().mods, '..', 'Saves')).toThrow();
  });
});

describe('saves on disk', () => {
  it('writes gzipped files to the Saves folder and reads them back', async () => {
    const res = await loadPacks(fsPackSource('packs'));
    const studioId = Object.keys(res.db.studios)[0]!;
    const game = startGame({ cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears }, studioId, 1985, 'saves');
    const file = toSaveFile(game.play, res.packs, '2026-12-19T00:00:00.000Z', 'Test studio', game.world);
    const api = desktopApi(folders());

    await api.saves.write('autosave', file);
    const onDisk = await readFile(join(folders().saves, 'autosave.shsave'));
    expect(onDisk[0]).toBe(0x1f); // gzip
    expect(JSON.parse(gunzipSync(onDisk).toString('utf8')).label).toBe('Test studio');
    expect((await readdir(folders().saves)).filter((n) => n.endsWith('.tmp'))).toEqual([]);

    const back = await api.saves.read('autosave');
    expect(readSaveFile(back, res.packs).save.play.studioId).toBe(studioId);
    // Saves written without a summary are listed with one built from the save itself.
    expect(await api.saves.list()).toEqual([{
      slot: 'autosave', label: 'Test studio', savedAt: '2026-12-19T00:00:00.000Z',
      summary: { gameId: 'saves', studioId, studioName: 'Test studio', year: 1985, week: game.play.date.week, cash: Math.round(game.play.cash), films: 0, kind: 'auto' },
    }]);

    // An exported save (plain JSON) dropped into the folder is listed and readable too.
    await writeFile(join(folders().saves, 'backup.json'), JSON.stringify({ ...file, label: 'Backup' }));
    expect((await api.saves.list()).map((s) => s.label)).toEqual(['Test studio', 'Backup']);
    expect(((await api.saves.read('backup')) as { label: string }).label).toBe('Backup');

    await api.saves.remove('autosave');
    expect(await api.saves.read('autosave')).toBeUndefined();
    expect(await api.saves.read('nothing-here')).toBeUndefined();
  });

  it('writes a small listing beside each save, so the Load screen reads only that', async () => {
    const res = await loadPacks(fsPackSource('packs'));
    const studioId = Object.keys(res.db.studios)[0]!;
    const game = startGame({ cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears }, studioId, 1985, 'g1');
    const summary = summarize(game.play, game.world, 'Some Studio', 'named', 'Before the big one');
    const file = toSaveFile(game.play, res.packs, '2026-12-19T01:00:00.000Z', 'Before the big one', game.world, summary);
    const api = desktopApi(folders());
    await api.saves.write('g1-n-1', file);
    const meta = JSON.parse(await readFile(join(folders().saves, 'g1-n-1.shmeta'), 'utf8'));
    expect(meta).toEqual({ slot: 'g1-n-1', label: 'Before the big one', savedAt: '2026-12-19T01:00:00.000Z', summary });
    expect(JSON.stringify(meta).length).toBeLessThan(600);
    // The list comes from the listing: change the save under it and the list doesn't open it.
    await writeFile(join(folders().saves, 'g1-n-1.shsave'), 'not even a save');
    expect(await api.saves.list()).toEqual([meta]);
    // A listing whose save is gone isn't shown; removing a save removes its listing.
    await writeFile(join(folders().saves, 'orphan.shmeta'), JSON.stringify({ ...meta, slot: 'orphan' }));
    expect((await api.saves.list()).map((x) => x.slot)).toEqual(['g1-n-1']);
    await api.saves.remove('g1-n-1');
    expect((await readdir(folders().saves)).filter((n) => n.startsWith('g1-n-1'))).toEqual([]);
  });

  it('lists an unreadable save instead of failing', async () => {
    await writeFile(join(folders().saves, 'broken.shsave'), 'not a save');
    const api = desktopApi(folders());
    expect(await api.saves.list()).toEqual([{ slot: 'broken', label: 'broken (unreadable)', savedAt: '' }]);
    await expect(api.saves.read('broken')).rejects.toThrow();
  });

  it('rejects slot names that could escape the folder', () => {
    for (const bad of ['../x', '..', '.hidden', 'a/b', 'a\\b', '']) expect(() => checkSlot(bad)).toThrow();
    expect(checkSlot('autosave')).toBe('autosave');
  });
});
