import { applyArt, ArtCredits, ART_IMAGE_RE, isArtPack } from './art';
import type { z } from 'zod';
import { parseId } from '../model/common';
import {
  COLLECTIONS, COLLECTION_NAMES, LIST_FILES, ListFile, Patch, PackManifest, RESERVED_FILES, Reality, emptyDatabase,
  UNIVERSE_COLLECTIONS, type CollectionName, type Database, type UniverseRules,
} from '../model/pack';
import type { PackSource } from './source';
import { validateReferences } from './references';

export type Severity = 'error' | 'warning' | 'info';

export interface LoadIssue {
  severity: Severity;
  pack?: string;
  file?: string;
  /** Location inside the file, e.g. "[12].stats.charisma". */
  path?: string;
  message: string;
}

export type ConflictKind = 'replaced' | 'patched' | 'removed';

/**
 * Something a later pack changed in a record that an earlier pack wrote.
 * `contested` is true when two or more packs other than the record's owner
 * fought over it: that is the case players most need to see. A single mod
 * overriding a base record is logged too, with contested=false.
 */
export interface Conflict {
  kind: ConflictKind;
  collection: CollectionName;
  id: string;
  /** Pack that wrote the version now in effect. */
  winner: string;
  /** Packs whose earlier writes were overwritten, in load order. */
  overridden: string[];
  /** For patches: the fields involved. */
  fields?: string[];
  contested: boolean;
  message: string;
}

export interface LoadedPack {
  /** Portraits in an art pack. */
  pictures?: number;
  dir: string;
  manifest: PackManifest;
  status: 'loaded' | 'skipped';
  skipReason?: string;
  /** Position in load order (0 = first); -1 if skipped. */
  order: number;
  /** Records this pack defined or replaced, per collection. */
  recordCounts: Partial<Record<CollectionName, number>>;
  patchCount: number;
  /** Word lists this pack contributed to. */
  listCount: number;
  imageFiles: string[];
  /** The base pack under a replacement universe: only its neutral content is in use. */
  neutralOnly?: boolean;
}

/** A universe a game can be played in: the base pack, or a pack with a `universe` block. */
export interface UniverseInfo {
  id: string;
  name: string;
  description: string;
  /** Absent for the base universe. */
  rules?: UniverseRules;
}

export interface RecordOrigin {
  collection: CollectionName;
  /** Pack that first defined the record. */
  owner: string;
  /** Every pack that wrote to it, in load order (owner first). */
  writers: string[];
}

export interface LoadResult {
  db: Database;
  packs: LoadedPack[];
  issues: LoadIssue[];
  conflicts: Conflict[];
  origins: Record<string, RecordOrigin>;
  /** The universe that was loaded, and every one that could be. */
  universe?: UniverseInfo;
  universes: UniverseInfo[];
  /** Pack id → currencyYear, for converting that pack's money values. */
  currencyYears: Record<string, number>;
  /** Real results for the timeline screen only (reality.json). Kept apart from the content the game plays with. */
  reality?: Reality;
  hasErrors: boolean;
}

export interface LoadOptions {
  /** If given, only these pack ids are loaded (dependencies must be listed too). */
  enabled?: string[];
  /** The universe to load (a pack id). Default: the base pack. Unknown: the base pack, with an error. */
  universe?: string;
}

/** Media files: images, plus fonts that era skins bring (images/fonts/). */
const IMAGE_RE = /^images\/.+\.(png|jpe?g|webp|gif|svg|woff2?|ttf|otf)$/i;

/** Load, validate and merge every pack the source offers. Never throws for bad content: it reports. */
export async function loadPacks(source: PackSource, options: LoadOptions = {}): Promise<LoadResult> {
  const issues: LoadIssue[] = [];
  const conflicts: Conflict[] = [];
  const origins: Record<string, RecordOrigin> = {};
  const fieldWriters: Record<string, Record<string, string>> = {};
  const db = emptyDatabase();
  const packs: LoadedPack[] = [];
  const reality: Reality = {};

  // 1. Manifests
  let dirs: string[] = [];
  try {
    dirs = await source.listPackDirs();
  } catch (e) {
    issues.push({ severity: 'error', pack: '', message: `cannot list packs: ${errMsg(e)}` });
  }
  for (const dir of dirs) {
    let raw: unknown;
    try {
      raw = JSON.parse(await source.readText(dir, 'pack.json'));
    } catch (e) {
      issues.push({ severity: 'error', pack: dir, file: 'pack.json', message: `cannot read pack.json: ${errMsg(e)}` });
      continue;
    }
    const parsed = PackManifest.safeParse(raw);
    if (!parsed.success) {
      for (const i of zodIssues(parsed.error)) issues.push({ severity: 'error', pack: dir, file: 'pack.json', ...i });
      continue;
    }
    const manifest = parsed.data;
    if (packs.some((p) => p.manifest.id === manifest.id)) {
      issues.push({ severity: 'error', pack: dir, file: 'pack.json', message: `duplicate pack id "${manifest.id}" (also in another folder); skipped` });
      continue;
    }
    packs.push({ dir, manifest, status: 'loaded', order: -1, recordCounts: {}, patchCount: 0, listCount: 0, imageFiles: [] });
  }

  // 2. Enabled filter + dependency check (repeat until stable: skipping one pack can orphan another)
  const skip = (p: LoadedPack, reason: string, severity: Severity = 'error') => {
    p.status = 'skipped';
    p.skipReason = reason;
    issues.push({ severity, pack: p.manifest.id, message: reason });
  };
  if (options.enabled) {
    for (const p of packs) if (!options.enabled.includes(p.manifest.id)) skip(p, 'not enabled', 'info');
  }
  // One universe at a time. A pack made for another universe (it depends on it) sits this one out.
  const universes: UniverseInfo[] = packs.filter((p) => p.status === 'loaded' && (p.manifest.id === 'base' || p.manifest.universe))
    .sort((a, b) => Number(b.manifest.id === 'base') - Number(a.manifest.id === 'base') || a.manifest.name.localeCompare(b.manifest.name))
    .map((p) => ({ id: p.manifest.id, name: p.manifest.name, description: p.manifest.description, ...(p.manifest.universe ? { rules: p.manifest.universe } : {}) }));
  const wanted = options.universe ?? 'base';
  const universe = universes.find((u) => u.id === wanted) ?? universes.find((u) => u.id === 'base');
  if (options.universe && universe?.id !== wanted) issues.push({ severity: 'error', message: `the universe "${wanted}" is not installed` });
  if (universes.length > 1 || universe?.rules) {
    const byId = new Map(packs.map((p) => [p.manifest.id, p]));
    /** The universe a pack was made for; undefined = any. */
    const homeOf = (p: LoadedPack, seen = new Set<string>()): string | undefined => {
      if (p.manifest.universe || p.manifest.id === 'base') return p.manifest.id;
      if (seen.has(p.manifest.id)) return undefined;
      seen.add(p.manifest.id);
      const homes = p.manifest.dependencies.map((d) => byId.get(d)).map((d) => d && homeOf(d, seen)).filter((h): h is string => !!h);
      return homes.find((h) => h !== 'base') ?? homes[0];
    };
    for (const p of packs) {
      if (p.status !== 'loaded') continue;
      if (p.manifest.id === 'base') { if (universe?.rules) p.neutralOnly = true; continue; }
      const home = homeOf(p);
      if (home && home !== universe?.id) skip(p, p.manifest.universe ? 'another universe (choose it in New Game)' : `made for another universe (${universes.find((u) => u.id === home)?.name ?? home})`, 'info');
    }
  }
  for (let changed = true; changed; ) {
    changed = false;
    const active = new Set(packs.filter((p) => p.status === 'loaded').map((p) => p.manifest.id));
    for (const p of packs) {
      if (p.status !== 'loaded') continue;
      const missing = p.manifest.dependencies.filter((d) => !active.has(d));
      if (missing.length) {
        skip(p, `missing dependency: ${missing.join(', ')}`);
        changed = true;
      }
    }
  }

  // 3. Load order: dependencies and loadAfter first; ties → "base" first, then alphabetical.
  const ordered = orderPacks(packs.filter((p) => p.status === 'loaded'), (p, reason) => skip(p, reason));
  ordered.forEach((p, i) => (p.order = i));

  const art: Parameters<typeof applyArt>[1][number][] = [];
  // 4. Records and patches, pack by pack
  for (const pack of ordered) {
    const pid = pack.manifest.id;
    let files: string[];
    try {
      files = [...(await source.listFiles(pack.dir))].sort();
    } catch (e) {
      skip(pack, `cannot read the pack's files: ${errMsg(e)}`);
      continue;
    }
    const fileSet = new Set(files);
    pack.imageFiles = files.filter((f) => IMAGE_RE.test(f));
    const seenInPack = new Set<string>();

    for (const file of files) {
      if (file === 'pack.json' || file === 'patches.json' || IMAGE_RE.test(file) || (file === 'credits.json' && isArtPack(pack.manifest))) continue;
      if (file === 'reality.json') {
        const data = pack.neutralOnly ? undefined : Reality.safeParse(await readJson(source, pack.dir, file, pid, issues));
        if (data?.success) Object.assign(reality, data.data);
        else if (data) issues.push({ severity: 'error', pack: pid, file, message: 'expected { "<film id>": { "opening": 1, "gross": 1 } }' });
        continue;
      }
      const collection = collectionForFile(file);
      if (collection === 'reserved') continue;
      if (collection !== null && typeof collection === 'object') {
        const data = await readJson(source, pack.dir, file, pid, issues);
        if (data === undefined) continue;
        const parsed = ListFile.safeParse(data);
        if (!parsed.success) {
          for (const i of zodIssues(parsed.error)) issues.push({ severity: 'error', pack: pid, file, path: i.path, message: `${i.message}; expected an object of string arrays` });
          continue;
        }
        const neutral = pack.neutralOnly && universe?.rules?.tone !== 'full' && collection.list === 'headlines';
        for (const [name, words] of Object.entries(parsed.data)) {
          let key = name;
          if (neutral) {
            // Neutral lines replace the ones they are named after (see UniverseRules.tone).
            if (parsed.data[`neutral.${name}`]) continue;
            key = name.replace(/^neutral\./, '');
          } else if (name.startsWith('neutral.')) continue;
          const k = `${collection.list}.${key}`;
          db.lists[k] = [...new Set([...(db.lists[k] ?? []), ...words])];
        }
        pack.listCount += Object.keys(parsed.data).length;
        continue;
      }
      if (!collection) {
        if (file.endsWith('.json')) issues.push({ severity: 'warning', pack: pid, file, message: 'unknown data file, ignored' });
        continue;
      }
      const data = await readJson(source, pack.dir, file, pid, issues);
      if (data === undefined) continue;
      const items = Array.isArray(data) ? data : file.includes('/') ? [data] : null;
      if (!items) {
        issues.push({ severity: 'error', pack: pid, file, message: 'expected a JSON array of records' });
        continue;
      }
      if (pack.neutralOnly && UNIVERSE_COLLECTIONS.includes(collection)) continue;
      const { schema, idType } = COLLECTIONS[collection];
      items.forEach((item, index) => {
        const parsed = (schema as z.ZodType).safeParse(item);
        const at = Array.isArray(data) ? `[${index}]` : '';
        if (!parsed.success) {
          for (const i of zodIssues(parsed.error)) {
            issues.push({ severity: 'error', pack: pid, file, path: at + (i.path ? `.${i.path}` : ''), message: `${i.message}; record skipped` });
          }
          return;
        }
        const rec = parsed.data as { id: string; portrait?: string };
        const idParts = parseId(rec.id)!;
        if (idParts.type !== idType) {
          issues.push({ severity: 'error', pack: pid, file, path: `${at}.id`, message: `id "${rec.id}" has type "${idParts.type}", expected "${idType}"; record skipped` });
          return;
        }
        const existing = origins[rec.id];
        if (!existing && idParts.pack !== pid) {
          issues.push({ severity: 'warning', pack: pid, file, path: `${at}.id`, message: `new record "${rec.id}" uses pack prefix "${idParts.pack}"; new records should use "${pid}:"` });
        }
        resolvePortrait(rec, pack.dir, fileSet, pid, file, issues);
        if (collection === 'eras') resolveFontFiles(rec as unknown as { fontFiles: { path: string }[] }, pack.dir, fileSet, pid, file, issues);
        const table = db[collection] as Record<string, unknown>;
        if (existing) {
          if (existing.collection !== collection) {
            issues.push({ severity: 'error', pack: pid, file, message: `id "${rec.id}" already used in ${existing.collection}` });
            return;
          }
          if (seenInPack.has(rec.id)) {
            issues.push({ severity: 'warning', pack: pid, file, path: at, message: `duplicate id "${rec.id}" in this pack; later copy wins` });
          } else {
            const overridden = [...new Set(existing.writers)].filter((w) => w !== pid);
            const contested = overridden.some((w) => w !== existing.owner);
            conflicts.push({
              kind: 'replaced', collection, id: rec.id, winner: pid, overridden, contested,
              message: contested
                ? `${pid} replaced ${rec.id}, overwriting changes from ${overridden.filter((w) => w !== existing.owner).join(', ')}`
                : `${pid} replaced ${rec.id} from ${existing.owner}`,
            });
          }
          if (existing.writers.at(-1) !== pid) existing.writers.push(pid);
          delete fieldWriters[rec.id];
        } else {
          origins[rec.id] = { collection, owner: pid, writers: [pid] };
        }
        seenInPack.add(rec.id);
        table[rec.id] = rec;
        pack.recordCounts[collection] = (pack.recordCounts[collection] ?? 0) + 1;
      });
    }

    if (files.some((f) => ART_IMAGE_RE.test(f)) || isArtPack(pack.manifest)) {
      const credits = ArtCredits.safeParse(fileSet.has('credits.json') ? await readJson(source, pack.dir, 'credits.json', pid, issues) : {});
      if (!credits.success) issues.push({ severity: 'warning', pack: pid, file: 'credits.json', message: 'not a list of picture credits; ignored' });
      art.push({ dir: pack.dir, files, credits: credits.success ? credits.data : {}, mine: pack.manifest.ext?.mine === true });
      pack.pictures = files.filter((f) => ART_IMAGE_RE.test(f)).length;
    }

    if (fileSet.has('patches.json')) {
      const data = await readJson(source, pack.dir, 'patches.json', pid, issues);
      if (data !== undefined) {
        if (!Array.isArray(data)) {
          issues.push({ severity: 'error', pack: pid, file: 'patches.json', message: 'expected a JSON array of patches' });
        } else {
          data.forEach((raw, index) => {
            if (applyPatch(raw, index, pack, db, origins, fieldWriters, conflicts, issues, fileSet)) pack.patchCount++;
          });
        }
      }
    }
  }

  applyArt(db, art);

  // The base pack's sources and agents may name base studios and people that aren't here.
  if (universe?.rules) {
    for (const s of Object.values(db.gossip_sources)) s.leanings = Object.fromEntries(Object.entries(s.leanings).filter(([id]) => db.studios[id]));
    for (const a of Object.values(db.agents)) a.clients = a.clients.filter((id) => db.actors[id] || db.directors[id]);
  }

  // 5. Cross-references (cast ids exist, genres exist, birth/debut years make sense...)
  issues.push(...validateReferences(db));

  const currencyYears: Record<string, number> = {};
  for (const p of packs) currencyYears[p.manifest.id] = p.manifest.currencyYear;

  return { db, packs, issues, conflicts, origins, ...(universe ? { universe } : {}), universes, currencyYears, ...(Object.keys(reality).length ? { reality } : {}), hasErrors: issues.some((i) => i.severity === 'error') };
}

// ─── helpers ─────────────────────────────────────────────────────────────────

function collectionForFile(file: string): CollectionName | 'reserved' | { list: string } | null {
  const m = /^([a-z_]+)(?:\.json|\/[^/]+\.json)$/.exec(file);
  if (!m) return null;
  const name = m[1]!;
  if ((COLLECTION_NAMES as string[]).includes(name)) return name as CollectionName;
  if ((LIST_FILES as readonly string[]).includes(name)) return { list: name };
  if ((RESERVED_FILES as readonly string[]).includes(name)) return 'reserved';
  return null;
}

function orderPacks(active: LoadedPack[], onCycle: (p: LoadedPack, reason: string) => void): LoadedPack[] {
  const byId = new Map(active.map((p) => [p.manifest.id, p]));
  const before = new Map<string, Set<string>>();
  for (const p of active) {
    const deps = [...p.manifest.dependencies, ...p.manifest.loadAfter].filter((d) => byId.has(d) && d !== p.manifest.id);
    before.set(p.manifest.id, new Set(deps));
  }
  // Ties: base first, then by id; the player's own edits (the database editor's mods) last, so nothing overwrites them.
  const rank = (p: LoadedPack) => (p.manifest.id === 'base' ? '0' : p.manifest.ext?.editor === true || p.manifest.ext?.mine === true ? `2${p.manifest.id}` : `1${p.manifest.id}`);
  const out: LoadedPack[] = [];
  const done = new Set<string>();
  while (out.length < active.length) {
    const ready = active
      .filter((p) => !done.has(p.manifest.id) && [...before.get(p.manifest.id)!].every((d) => done.has(d)))
      .sort((a, b) => rank(a).localeCompare(rank(b)));
    if (!ready.length) {
      const stuck = active.filter((p) => !done.has(p.manifest.id));
      for (const p of stuck) onCycle(p, `load order cycle between: ${stuck.map((s) => s.manifest.id).join(', ')}`);
      break;
    }
    const next = ready[0]!;
    done.add(next.manifest.id);
    out.push(next);
  }
  return out;
}

function applyPatch(
  raw: unknown, index: number, pack: LoadedPack, db: Database,
  origins: Record<string, RecordOrigin>, fieldWriters: Record<string, Record<string, string>>,
  conflicts: Conflict[], issues: LoadIssue[], fileSet: Set<string>,
): boolean {
  const pid = pack.manifest.id;
  const file = 'patches.json';
  const parsed = Patch.safeParse(raw);
  if (!parsed.success) {
    for (const i of zodIssues(parsed.error)) issues.push({ severity: 'error', pack: pid, file, path: `[${index}]${i.path ? '.' + i.path : ''}`, message: i.message });
    return false;
  }
  const patch = parsed.data;
  const origin = origins[patch.target];
  if (!origin) {
    issues.push({ severity: 'warning', pack: pid, file, path: `[${index}]`, message: `patch target "${patch.target}" not found (is its pack loaded?)` });
    return false;
  }
  const table = db[origin.collection] as Record<string, unknown>;

  if (patch.remove) {
    const overridden = [...new Set(origin.writers)].filter((w) => w !== pid);
    const contested = overridden.some((w) => w !== origin.owner);
    delete table[patch.target];
    conflicts.push({ kind: 'removed', collection: origin.collection, id: patch.target, winner: pid, overridden, contested, message: `${pid} removed ${patch.target}` });
    origin.writers.push(pid);
    return true;
  }

  const current = table[patch.target];
  if (current === undefined) {
    issues.push({ severity: 'warning', pack: pid, file, path: `[${index}]`, message: `patch target "${patch.target}" was removed by an earlier pack` });
    return false;
  }
  const next = JSON.parse(JSON.stringify(current)) as Record<string, unknown>;
  const fields = Object.keys(patch.set!);
  for (const f of fields) setPath(next, f, patch.set![f]);
  if ('portrait' in patch.set!) resolvePortrait(next as { portrait?: string }, pack.dir, fileSet, pid, file, issues);

  const schema = COLLECTIONS[origin.collection].schema as z.ZodType;
  const check = schema.safeParse(next);
  if (!check.success) {
    for (const i of zodIssues(check.error)) issues.push({ severity: 'error', pack: pid, file, path: `[${index}] → ${patch.target}.${i.path}`, message: `${i.message}; patch not applied` });
    return false;
  }

  // Who wrote each field before? A field-level writer, else whoever wrote the whole record last.
  const fw = (fieldWriters[patch.target] ??= {});
  const lastRecordWriter = origin.writers.at(-1)!;
  const priorWriters = [...new Set(fields.map((f) => fw[f] ?? lastRecordWriter))].filter((w) => w !== pid);
  const contested = priorWriters.some((w) => w !== origin.owner);
  conflicts.push({
    kind: 'patched', collection: origin.collection, id: patch.target, winner: pid, overridden: priorWriters, fields, contested,
    message: contested
      ? `${pid} changed ${fields.join(', ')} on ${patch.target}, overwriting ${priorWriters.filter((w) => w !== origin.owner).join(', ')}`
      : `${pid} changed ${fields.join(', ')} on ${patch.target}`,
  });
  for (const f of fields) fw[f] = pid;
  origin.writers.push(pid);
  table[patch.target] = check.data;
  return true;
}

function setPath(obj: Record<string, unknown>, dotted: string, value: unknown) {
  const keys = dotted.split('.');
  let cur: Record<string, unknown> = obj;
  for (const k of keys.slice(0, -1)) {
    if (typeof cur[k] !== 'object' || cur[k] === null) cur[k] = {};
    cur = cur[k] as Record<string, unknown>;
  }
  cur[keys.at(-1)!] = value;
}

/** Turn a pack-relative portrait path into a packs-root-relative asset key, or drop it if the file is missing. */
/** Portraits and logos: pack-relative paths become asset keys; missing files are dropped with a warning. */
function resolvePortrait(rec: { portrait?: string; logo?: string; logos?: { image: string }[] }, dir: string, fileSet: Set<string>, pid: string, file: string, issues: LoadIssue[]) {
  if (rec.logo && !rec.logo.startsWith(dir + '/')) {
    if (fileSet.has(rec.logo)) rec.logo = `${dir}/${rec.logo}`;
    else { issues.push({ severity: 'warning', pack: pid, file, message: `logo "${rec.logo}" not found; the studio's name will be used` }); delete rec.logo; }
  }
  if (rec.logos) rec.logos = rec.logos.flatMap((l) => {
    if (l.image.startsWith(dir + '/')) return [l];
    if (fileSet.has(l.image)) return [{ ...l, image: `${dir}/${l.image}` }];
    issues.push({ severity: 'warning', pack: pid, file, message: `logo "${l.image}" not found; ignored` });
    return [];
  });
  if (!rec.portrait) return;
  if (rec.portrait.startsWith(dir + '/')) return; // already resolved
  if (!fileSet.has(rec.portrait)) {
    issues.push({ severity: 'warning', pack: pid, file, message: `portrait "${rec.portrait}" not found; placeholder will be used` });
    delete rec.portrait;
    return;
  }
  rec.portrait = `${dir}/${rec.portrait}`;
}

/** Era skins' font files: pack-relative paths become asset keys; missing files are dropped with a warning. */
function resolveFontFiles(rec: { fontFiles: { path: string }[] }, dir: string, fileSet: Set<string>, pid: string, file: string, issues: LoadIssue[]) {
  rec.fontFiles = rec.fontFiles.filter((f) => {
    if (f.path.startsWith(dir + '/')) return true;
    if (!fileSet.has(f.path)) {
      issues.push({ severity: 'warning', pack: pid, file, message: `font "${f.path}" not found; the next font in the stack will be used` });
      return false;
    }
    f.path = `${dir}/${f.path}`;
    return true;
  });
}

async function readJson(source: PackSource, dir: string, file: string, pid: string, issues: LoadIssue[]): Promise<unknown> {
  try {
    return JSON.parse(await source.readText(dir, file));
  } catch (e) {
    issues.push({ severity: 'error', pack: pid, file, message: `invalid JSON: ${errMsg(e)}` });
    return undefined;
  }
}

function zodIssues(err: z.ZodError): { path: string; message: string }[] {
  return err.issues.map((i) => ({
    path: i.path.map((p) => (typeof p === 'number' ? `[${p}]` : String(p))).join('.').replace(/\.\[/g, '['),
    message: i.message,
  }));
}

function errMsg(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}
