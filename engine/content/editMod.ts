/**
 * The database editor's mod. The editor never changes a pack it didn't make: every edit lands in
 * an "edit mod", a normal content pack in the mods folder marked with ext.editor = true.
 *  - A change to a record from another pack (base included) is stored as a patch of the changed
 *    fields only, so later updates to that pack still reach every field the player didn't touch.
 *  - A new record is the mod's own, with the mod's id prefix.
 *  - Nothing is ever deleted: a person is retired with career.retireAge.
 * Pure: no file system. platform/desktop/editModWriter.ts and the browser store write the files.
 */
import type { z } from 'zod';
import { parseId } from '../model/common';
import { COLLECTIONS, PACK_FORMAT_VERSION, Patch, PackManifest, type CollectionName, type Database } from '../model/pack';
import type { LoadIssue } from './loader';
import { validateReferences } from './references';
import { scenarioProblems, type ScenarioProblem } from './scenarios';
import type { PackSource } from './source';

export const EDITABLE = ['actors', 'directors', 'executives', 'studios', 'properties', 'characters', 'rights_holders', 'franchises', 'critics', 'gossip_sources', 'scenarios'] as const;
export type Editable = (typeof EDITABLE)[number];

/** Files the editor writes and owns inside its mod folder (plus images/). */
export const EDIT_MOD_FILES = ['pack.json', 'patches.json', ...EDITABLE.map((c) => `${c}.json`)] as const;
export const EDIT_IMAGE_RE = /^images\/(actors|directors|executives|studios|properties|characters)\/[a-z0-9_.-]+\.(png|jpe?g|webp)$/;

type Rec = Record<string, unknown>;

export interface EditMod {
  /** Folder name in the mods folder (without the game's "mods:" prefix). */
  dir: string;
  manifest: PackManifest;
  /** Changed fields of other packs' records: target id → dotted path → value. */
  patches: Record<string, Rec>;
  /** The mod's own records. */
  added: Record<Editable, Record<string, Rec>>;
  /** Patches the editor doesn't manage (hand-written removals, other collections): kept as they are. */
  otherPatches: unknown[];
}

export const isEditMod = (m: { ext?: Record<string, unknown> } | undefined) => m?.ext?.editor === true;

export function slugify(s: string): string {
  return s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s-]+/g, '-').replace(/_/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'my-edits';
}

/** A new, empty edit mod whose id and folder don't clash with `taken` (pack ids and folder names). */
export function newEditMod(name: string, author = 'me', taken: Iterable<string> = [], universe: { id: string; currencyYear: number } = { id: 'base', currencyYear: 1985 }): EditMod {
  const used = new Set(taken);
  const root = slugify(name);
  let dir = root;
  for (let n = 2; used.has(dir) || used.has(dir.replace(/-/g, '_')); n++) dir = `${root}-${n}`;
  const manifest = PackManifest.parse({
    id: dir.replace(/-/g, '_'), name: name.trim() || 'My edits', version: '1.0.0', formatVersion: PACK_FORMAT_VERSION, author,
    description: 'Made with the Studio Head database editor.', dependencies: [universe.id], loadAfter: [], currencyYear: universe.currencyYear, ext: { editor: true },
  });
  return { dir, manifest, patches: {}, added: emptyAdded(), otherPatches: [] };
}

/**
 * Give an unsaved mod its real name (asked on first save). The mod's own records take the new
 * id prefix, and so does every reference to them inside the mod.
 */
export function renameEditMod(mod: EditMod, name: string, author: string, taken: Iterable<string> = []): EditMod {
  const fresh = newEditMod(name, author, taken, { id: mod.manifest.dependencies[0] ?? 'base', currencyYear: mod.manifest.currencyYear });
  if (fresh.manifest.id === mod.manifest.id) return { ...mod, manifest: { ...mod.manifest, name: fresh.manifest.name, author } };
  const swap = <T>(v: T): T => JSON.parse(JSON.stringify(v).split(`"${mod.manifest.id}:`).join(`"${fresh.manifest.id}:`)) as T;
  return { ...fresh, patches: swap(mod.patches), added: swap(mod.added), otherPatches: mod.otherPatches };
}

const emptyAdded = (): EditMod['added'] => Object.fromEntries(EDITABLE.map((c) => [c, {}])) as EditMod['added'];

const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)) as T);
const isObj = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function getPath(obj: unknown, dotted: string): unknown {
  let cur = obj;
  for (const k of dotted.split('.')) {
    if (!isObj(cur)) return undefined;
    cur = cur[k];
  }
  return cur;
}

/** Set a dotted path; `undefined` deletes the key (an optional field cleared in the form). */
export function setPath(obj: Rec, dotted: string, value: unknown): void {
  const keys = dotted.split('.');
  let cur = obj;
  for (const k of keys.slice(0, -1)) {
    if (!isObj(cur[k])) cur[k] = {};
    cur = cur[k] as Rec;
  }
  const last = keys.at(-1)!;
  if (value === undefined) delete cur[last];
  else cur[last] = clone(value);
}

/**
 * The fields that differ, as patch paths. Objects are compared key by key; if the edited object
 * lost a key the base had (a genre bonus cleared), the whole object is set, since a patch can't
 * delete a key. Arrays are compared whole.
 */
export function diffFields(base: unknown, edited: unknown, prefix = ''): Rec {
  if (same(base, edited)) return {};
  if (isObj(base) && isObj(edited) && prefix !== '' && Object.keys(base).some((k) => !(k in edited))) return { [prefix]: clone(edited) };
  if (isObj(base) && isObj(edited)) {
    const out: Rec = {};
    for (const k of new Set([...Object.keys(base), ...Object.keys(edited)])) {
      if (k === 'id' && !prefix) continue;
      if (!(k in edited)) {
        // A top-level optional field was cleared: patches can't delete, so this can't be expressed.
        continue;
      }
      Object.assign(out, diffFields(base[k], edited[k], prefix ? `${prefix}.${k}` : k));
    }
    return out;
  }
  return prefix ? { [prefix]: clone(edited) } : {};
}

/** A record with a patch's fields applied (what the loader does). */
export function applyFields(base: Rec, set: Rec | undefined): Rec {
  const next = clone(base);
  for (const [k, v] of Object.entries(set ?? {})) setPath(next, k, v);
  return next;
}

/** Which collection a record id belongs to, from its type ("actor" → actors). */
export function collectionOfId(id: string): Editable | undefined {
  const t = parseId(id)?.type;
  return EDITABLE.find((c) => COLLECTIONS[c].idType === t);
}

/** The record as the edit mod would make it, given the database without the mod (`base`). */
export function editedRecord(mod: EditMod, base: Database, collection: Editable, id: string): Rec | undefined {
  const own = mod.added[collection][id];
  if (own) return own;
  const b = (base[collection] as Record<string, Rec>)[id];
  return b ? applyFields(b, mod.patches[id]) : undefined;
}

/** Store an edited record: a patch of changed fields for others' records, the whole record for the mod's own. */
export function putRecord(mod: EditMod, base: Database, collection: Editable, record: Rec): EditMod {
  const id = String(record.id);
  if (mod.added[collection][id]) return { ...mod, added: { ...mod.added, [collection]: { ...mod.added[collection], [id]: clone(record) } } };
  const b = (base[collection] as Record<string, Rec>)[id];
  if (!b) return { ...mod, added: { ...mod.added, [collection]: { ...mod.added[collection], [id]: clone(record) } } };
  const set = diffFields(b, record);
  const patches = { ...mod.patches };
  if (Object.keys(set).length) patches[id] = set;
  else delete patches[id];
  return { ...mod, patches };
}

/** Fields of a record the mod changed from base (patch paths). Empty for the mod's own records. */
export function changedPaths(mod: EditMod, id: string): string[] {
  return Object.keys(mod.patches[id] ?? {});
}

/** Is the form field at `path` changed from base? True if a patch path is the field, inside it, or contains it. */
export function isChanged(mod: EditMod, id: string, path: string): boolean {
  return changedPaths(mod, id).some((p) => p === path || p.startsWith(path + '.') || path.startsWith(p + '.'));
}

/** Put one field back to its base value. */
export function resetField(mod: EditMod, base: Database, collection: Editable, id: string, path: string): EditMod {
  const b = (base[collection] as Record<string, Rec>)[id];
  const cur = editedRecord(mod, base, collection, id);
  if (!b || !cur) return mod;
  const next = clone(cur);
  // The narrowest patch path that holds this field decides what to restore.
  const holder = changedPaths(mod, id).find((p) => path.startsWith(p + '.'));
  const at = holder ?? path;
  setPath(next, at, getPath(b, at));
  return putRecord(mod, base, collection, next);
}

/** Drop every change to a record (or remove a record the mod added). */
export function revertRecord(mod: EditMod, collection: Editable, id: string): EditMod {
  const patches = { ...mod.patches };
  delete patches[id];
  const own = { ...mod.added[collection] };
  delete own[id];
  return { ...mod, patches, added: { ...mod.added, [collection]: own } };
}

/** A fresh id for a new record in this mod, e.g. "my_edits:actor.jane_doe". */
export function newRecordId(mod: EditMod, base: Database, collection: Editable, name: string): string {
  const type = COLLECTIONS[collection].idType;
  const slug = slugify(name).replace(/-/g, '_') || 'new';
  const taken = (id: string) => !!(base[collection] as Rec)[id] || !!mod.added[collection][id];
  let id = `${mod.manifest.id}:${type}.${slug}`;
  for (let n = 2; taken(id); n++) id = `${mod.manifest.id}:${type}.${slug}_${n}`;
  return id;
}

export interface FieldIssue { path: string; message: string }

/** Check a record against its pack schema; the issue paths match the form's field paths. */
export function checkRecord(collection: Editable, record: Rec): FieldIssue[] {
  const res = (COLLECTIONS[collection].schema as z.ZodType).safeParse(record);
  const out: FieldIssue[] = res.success ? [] : res.error.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message }));
  const t = parseId(String(record.id))?.type;
  if (t !== COLLECTIONS[collection].idType) out.push({ path: 'id', message: `id must be of type "${COLLECTIONS[collection].idType}"` });
  return out;
}

/** Every record the mod touches, with its problems. Save is refused while any has one. */
export function modIssues(mod: EditMod, base: Database): { id: string; collection: Editable; issues: FieldIssue[] }[] {
  const out: { id: string; collection: Editable; issues: FieldIssue[] }[] = [];
  for (const c of EDITABLE) {
    const ids = new Set([...Object.keys(mod.added[c]), ...Object.keys(mod.patches).filter((id) => (base[c] as Rec)[id])]);
    for (const id of ids) {
      const r = editedRecord(mod, base, c, id);
      const issues = r ? checkRecord(c, r) : [{ path: '', message: 'record not found' }];
      if (issues.length) out.push({ id, collection: c, issues });
    }
  }
  return out;
}

/** The database as it would be with the mod's edits in it. Records with problems are left as they were. */
export function editedDatabase(mod: EditMod, base: Database): Database {
  const db = { ...base } as Record<string, unknown>;
  for (const c of EDITABLE) {
    const ids = new Set([...Object.keys(mod.added[c]), ...Object.keys(mod.patches).filter((id) => (base[c] as Rec)[id])]);
    if (!ids.size) continue;
    const table = { ...(base[c] as Record<string, unknown>) };
    for (const id of ids) {
      const parsed = (COLLECTIONS[c].schema as z.ZodType).safeParse(editedRecord(mod, base, c, id));
      if (parsed.success) table[id] = parsed.data;
    }
    db[c] = table;
  }
  return db as unknown as Database;
}

/** What is wrong with a scenario the mod holds, in the pack checker's words. Empty while the form itself has problems. */
export function scenarioCheck(mod: EditMod, base: Database, id: string): ScenarioProblem[] {
  const db = editedDatabase(mod, base), s = db.scenarios[id], rec = editedRecord(mod, base, 'scenarios', id);
  return s && rec && !checkRecord('scenarios', rec).length ? scenarioProblems(db, s) : [];
}

/** The pack checker, on the mod's own records only: links to things that don't exist, and changes that do nothing. */
export function checkMod(mod: EditMod, base: Database): { id: string; collection: Editable; message: string; severity: LoadIssue['severity'] }[] {
  const before = new Set(validateReferences(base).map((i) => `${i.path}|${i.message}`));
  return validateReferences(editedDatabase(mod, base)).filter((i) => !before.has(`${i.path}|${i.message}`)).flatMap((i) => {
    const collection = i.path ? collectionOfId(i.path) : undefined;
    return collection ? [{ id: i.path!, collection, message: i.message, severity: i.severity }] : [];
  });
}

/** Where a record is mentioned: every record that holds its id. */
export function usesOf(db: Database, id: string, most = 200): { collection: CollectionName; id: string; name: string }[] {
  const out: { collection: CollectionName; id: string; name: string }[] = [], needle = `"${id}"`;
  for (const c of Object.keys(COLLECTIONS) as CollectionName[]) for (const r of Object.values((db[c] ?? {}) as Record<string, Rec>)) {
    if (r.id === id || !JSON.stringify(r).includes(needle)) continue;
    const n = r.name as string | { first: string; last: string } | undefined;
    out.push({ collection: c, id: String(r.id), name: typeof n === 'string' ? n : n ? `${n.first} ${n.last}`.trim() : String(r.title ?? r.id) });
    if (out.length >= most) return out;
  }
  return out;
}

/** How many records the mod changes or adds. */
export function modSize(mod: EditMod): { patched: number; added: number } {
  return { patched: Object.keys(mod.patches).length, added: EDITABLE.reduce((n, c) => n + Object.keys(mod.added[c]).length, 0) };
}

const json = (v: unknown) => JSON.stringify(v, null, 2) + '\n';

/** The mod's files (path → text). Empty collections are left out; the writer deletes their old files. */
export function editModFiles(mod: EditMod): Record<string, string> {
  const files: Record<string, string> = { 'pack.json': json({ ...mod.manifest, ext: { ...mod.manifest.ext, editor: true } }) };
  const patches = [
    ...Object.entries(mod.patches).sort(([a], [b]) => a.localeCompare(b)).map(([target, set]) => ({ target, set })),
    ...mod.otherPatches,
  ];
  if (patches.length) files['patches.json'] = json(patches);
  for (const c of EDITABLE) {
    const recs = Object.values(mod.added[c]).sort((a, b) => String(a.id).localeCompare(String(b.id)));
    if (recs.length) files[`${c}.json`] = json(recs);
  }
  return files;
}

/** Read an edit mod back from its folder (as the game's pack source names it, e.g. "mods:my-edits"). */
export async function readEditMod(source: PackSource, sourceDir: string, dir = sourceDir.replace(/^mods:/, '')): Promise<EditMod> {
  const files = new Set(await source.listFiles(sourceDir));
  const read = async (f: string) => JSON.parse(await source.readText(sourceDir, f)) as unknown;
  const manifest = PackManifest.parse(await read('pack.json'));
  if (!isEditMod(manifest)) throw new Error(`${dir} was not made by the database editor`);
  const mod: EditMod = { dir, manifest, patches: {}, added: emptyAdded(), otherPatches: [] };
  if (files.has('patches.json')) {
    const raw = await read('patches.json');
    for (const p of Array.isArray(raw) ? raw : []) {
      const parsed = Patch.safeParse(p);
      const coll = parsed.success ? collectionOfId(parsed.data.target) : undefined;
      if (!parsed.success || parsed.data.remove || !parsed.data.set || !coll) {
        mod.otherPatches.push(p);
        continue;
      }
      mod.patches[parsed.data.target] = { ...mod.patches[parsed.data.target], ...parsed.data.set };
    }
  }
  for (const c of EDITABLE) {
    if (!files.has(`${c}.json`)) continue;
    const raw = await read(`${c}.json`);
    for (const r of Array.isArray(raw) ? raw : []) if (isObj(r) && typeof r.id === 'string') mod.added[c][r.id] = r;
  }
  return mod;
}

/** Collections other than the editable ones, so callers can type-check names. */
export const isEditable = (c: CollectionName): c is Editable => (EDITABLE as readonly string[]).includes(c);
