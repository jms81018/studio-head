/**
 * The database editor's mod, on a real folder on disk: edit a base actor, write the mod into the
 * mods folder, load the game's packs again and find the change, and prove the base pack's files
 * were not touched.
 */
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  changedPaths, combinePackSources, editedRecord, editModFiles, isChanged, loadPacks, modIssues, newEditMod, newRecordId,
  prefixedPackSource, putRecord, readEditMod, renameEditMod, resetField, revertRecord, type Actor, type Database, type EditMod,
} from '../engine';
import { desktopApi } from '../platform/desktop/api';
import { MOD_DIR_PREFIX } from '../platform/desktop/bridge';
import { desktopFolders, ensureFolders } from '../platform/desktop/folders';
import { fsPackSource } from '../platform/node/fsPackSource';

let home: string;
const folders = () => desktopFolders('/unused', home);
const loadWithMods = () => loadPacks(combinePackSources(fsPackSource('packs'), prefixedPackSource(desktopApi(folders()).mods, MOD_DIR_PREFIX)));

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'studio-head-editor-'));
  await ensureFolders(folders());
});
afterEach(async () => {
  await rm(home, { recursive: true, force: true });
});

/** sha256 of every file under a folder, keyed by relative path, plus modification times. */
async function fingerprint(root: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const walk = async (d: string) => {
    for (const e of await readdir(d, { withFileTypes: true })) {
      const full = join(d, e.name);
      if (e.isDirectory()) await walk(full);
      else out[relative(root, full)] = `${createHash('sha256').update(await readFile(full)).digest('hex')} ${(await stat(full)).mtimeMs}`;
    }
  };
  await walk(root);
  return out;
}

const COLE = 'base:actor.cole_brannigan';
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function editCole(mod: EditMod, db: Database): EditMod {
  const cole = editedRecord(mod, db, 'actors', COLE) as unknown as Actor;
  return putRecord(mod, db, 'actors', { ...cole, stats: { ...cole.stats, charisma: 97 }, bio: 'Rewritten in the editor.' } as never);
}

describe('database editor mod', () => {
  it('edits a base actor, writes the mod to a real folder, reloads it, and leaves the base pack untouched', async () => {
    const before = await fingerprint('packs/base');
    const first = await loadWithMods();
    const db = first.db;
    const oldCharisma = db.actors[COLE]!.stats.charisma;
    expect(oldCharisma).not.toBe(97);

    let mod = newEditMod('My edits', 'tester', first.packs.map((p) => p.manifest.id));
    mod = editCole(mod, db);
    // Only the changed fields are stored.
    expect(mod.patches[COLE]).toEqual({ 'stats.charisma': 97, bio: 'Rewritten in the editor.' });
    expect(isChanged(mod, COLE, 'stats.charisma')).toBe(true);
    expect(isChanged(mod, COLE, 'stats.range')).toBe(false);

    // A new actor of the mod's own, with a portrait.
    const id = newRecordId(mod, db, 'actors', 'Juniper Okafor');
    expect(id).toBe('my_edits:actor.juniper_okafor');
    const template = db.actors[COLE]!;
    mod = putRecord(mod, db, 'actors', { ...template, id, name: { first: 'Juniper', last: 'Okafor' }, birthYear: 1960, debutYear: 1982, portrait: 'images/actors/juniper_okafor.png' } as never);
    expect(modIssues(mod, db)).toEqual([]);

    const api = desktopApi(folders());
    await api.writeEditMod(mod.dir, editModFiles(mod), { 'images/actors/juniper_okafor.png': PNG });
    expect((await readdir(join(folders().mods, 'my-edits'))).sort()).toEqual(['actors.json', 'images', 'pack.json', 'patches.json']);

    const second = await loadWithMods();
    expect(second.hasErrors).toBe(false);
    expect(second.db.actors[COLE]!.stats.charisma).toBe(97);
    expect(second.db.actors[COLE]!.bio).toBe('Rewritten in the editor.');
    // Untouched fields still come from base.
    expect(second.db.actors[COLE]!.stats.range).toBe(db.actors[COLE]!.stats.range);
    expect(second.db.actors[id]!.portrait).toBe('mods:my-edits/images/actors/juniper_okafor.png');
    expect(second.conflicts.some((c) => c.kind === 'patched' && c.id === COLE && c.winner === 'my_edits')).toBe(true);

    // The base pack's files are byte-for-byte the same, with the same modification times.
    expect(await fingerprint('packs/base')).toEqual(before);

    // The mod reads back as it was written.
    const source = combinePackSources(fsPackSource('packs'), prefixedPackSource(api.mods, MOD_DIR_PREFIX));
    const back = await readEditMod(source, 'mods:my-edits');
    expect(back.patches).toEqual(mod.patches);
    expect(Object.keys(back.added.actors)).toEqual([id]);
  });

  it('resets one field to base, and reverting the record drops the patch', async () => {
    const { db } = await loadWithMods();
    let mod = editCole(newEditMod('Edits'), db);
    mod = resetField(mod, db, 'actors', COLE, 'stats.charisma');
    expect(changedPaths(mod, COLE)).toEqual(['bio']);
    expect((editedRecord(mod, db, 'actors', COLE) as unknown as Actor).stats.charisma).toBe(db.actors[COLE]!.stats.charisma);
    mod = resetField(mod, db, 'actors', COLE, 'bio');
    expect(mod.patches[COLE]).toBeUndefined();
    mod = revertRecord(editCole(mod, db), 'actors', COLE);
    expect(mod.patches).toEqual({});
  });

  it('clearing a genre bonus stores the whole genre map, and reset restores it', async () => {
    const { db } = await loadWithMods();
    const actor = Object.values(db.actors).find((a) => Object.keys(a.genres).length >= 2)!;
    const [drop] = Object.keys(actor.genres);
    const genres = { ...actor.genres };
    delete genres[drop!];
    let mod = putRecord(newEditMod('Edits'), db, 'actors', { ...actor, genres } as never);
    expect(mod.patches[actor.id]).toEqual({ genres });
    expect(isChanged(mod, actor.id, `genres.${drop}`)).toBe(true);
    mod = resetField(mod, db, 'actors', actor.id, `genres.${drop}`);
    expect(mod.patches[actor.id]).toBeUndefined();
  });

  it('refuses invalid records, and refuses to write over a hand-made mod or outside the mods folder', async () => {
    const { db } = await loadWithMods();
    const cole = db.actors[COLE]!;
    const bad = putRecord(newEditMod('Edits'), db, 'actors', { ...cole, stats: { ...cole.stats, draw: 140 } } as never);
    expect(modIssues(bad, db)[0]!.issues[0]!.path).toBe('stats.draw');

    const api = desktopApi(folders());
    const hand = join(folders().mods, 'hand-made');
    await mkdir(hand);
    await writeFile(join(hand, 'pack.json'), JSON.stringify({ id: 'hand_made', name: 'Hand', version: '1.0.0', formatVersion: 1 }));
    const mod = { ...newEditMod('Hand made'), dir: 'hand-made' };
    await expect(api.writeEditMod('hand-made', editModFiles(mod), {})).rejects.toThrow(/didn't make/);
    await expect(api.writeEditMod('../escape', editModFiles(mod), {})).rejects.toThrow(/not a usable/);
    await expect(api.writeEditMod('ok', { ...editModFiles(mod), 'genres.json': '[]' }, {})).rejects.toThrow(/doesn't write/);
    await expect(api.writeEditMod('ok', editModFiles(mod), { '../../x.png': PNG })).rejects.toThrow(/images must/);
    expect(JSON.parse(await readFile(join(hand, 'pack.json'), 'utf8')).name).toBe('Hand');
  });

  it('naming an unsaved mod moves its own records, and references to them, to the new prefix', async () => {
    const { db } = await loadWithMods();
    let mod = newEditMod('My edits');
    const id = newRecordId(mod, db, 'actors', 'Pat Quill');
    mod = putRecord(mod, db, 'actors', { ...db.actors[COLE]!, id, name: { first: 'Pat', last: 'Quill' } } as never);
    mod = editCole(mod, db);
    const named = renameEditMod(mod, 'Eighties Fixes', 'me', ['base', 'my_edits']);
    expect(named.dir).toBe('eighties-fixes');
    expect(Object.keys(named.added.actors)).toEqual(['eighties_fixes:actor.pat_quill']);
    expect(named.patches[COLE]).toEqual(mod.patches[COLE]);
    expect(modIssues(named, db)).toEqual([]);
  });

  it('a record whose changes are all undone leaves no files behind', async () => {
    const { db } = await loadWithMods();
    const api = desktopApi(folders());
    let mod = editCole(newEditMod('Edits'), db);
    await api.writeEditMod(mod.dir, editModFiles(mod), {});
    mod = revertRecord(mod, 'actors', COLE);
    await api.writeEditMod(mod.dir, editModFiles(mod), {});
    expect(await readdir(join(folders().mods, 'edits'))).toEqual(['pack.json']);
  });
});
