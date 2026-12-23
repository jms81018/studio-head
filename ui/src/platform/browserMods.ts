import { ART_IMAGE_RE, artManifest, EDIT_IMAGE_RE, EDIT_MOD_FILES, MY_PICTURES, type ArtCredit, type ArtCredits, type PackSource } from '../../../engine';
import { zipFiles } from './zip';

/**
 * Browser build: the database editor's mods live in IndexedDB (there is no mods folder to write
 * to). They load like any mod, under the same "mods:" prefix the desktop build uses, and can be
 * downloaded as a zip to unzip into a desktop build's Mods folder.
 */
const DB_NAME = 'studio-head-mods';
const STORE = 'mods';

interface StoredMod { dir: string; files: Record<string, string>; images: Record<string, Uint8Array> }

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'dir' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const req = fn(t.objectStore(STORE));
      t.oncomplete = () => resolve(req.result);
      t.onerror = () => reject(t.error);
    });
  } finally {
    db.close();
  }
}

let cache: Promise<Map<string, StoredMod>> | null = null;
const urls = new Map<string, string>();

function all(): Promise<Map<string, StoredMod>> {
  return (cache ??= (async () => {
    let mods: StoredMod[] = [];
    try {
      mods = typeof indexedDB === 'undefined' ? [] : await tx('readonly', (s) => s.getAll() as IDBRequest<StoredMod[]>);
    } catch {
      mods = [];
    }
    for (const u of urls.values()) URL.revokeObjectURL(u);
    urls.clear();
    for (const m of mods) {
      for (const [p, bytes] of Object.entries(m.images)) {
        const type = p.endsWith('.png') ? 'image/png' : p.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
        urls.set(`${m.dir}/${p}`, URL.createObjectURL(new Blob([bytes as BlobPart], { type })));
      }
    }
    return new Map(mods.map((m) => [m.dir, m]));
  })());
}

/** The stored edit mods as a pack source (prefix it with "mods:" like the desktop mods folder). */
export const browserModsSource: PackSource = {
  async listPackDirs() {
    return [...(await all()).keys()].sort();
  },
  async listFiles(dir) {
    const m = (await all()).get(dir);
    return m ? [...Object.keys(m.files), ...Object.keys(m.images)].sort() : [];
  },
  async readText(dir, path) {
    const text = (await all()).get(dir)?.files[path];
    if (text === undefined) throw new Error(`file not found: ${path}`);
    return text;
  },
};

/** Object URL for a stored mod image, for an asset key like "mods:my-edits/images/actors/x.png". Ready once the mods have loaded. */
export function browserModAssetUrl(key: string): string | undefined {
  return urls.get(key.replace(/^mods:/, ''));
}

/** Save an edit mod. Images already stored for it are kept unless replaced. */
export async function saveBrowserMod(dir: string, files: Record<string, string>, images: Record<string, Uint8Array>): Promise<void> {
  for (const f of Object.keys(files)) if (!(EDIT_MOD_FILES as readonly string[]).includes(f)) throw new Error(`the editor doesn't write ${f}`);
  for (const p of Object.keys(images)) if (!EDIT_IMAGE_RE.test(p)) throw new Error(`bad image path ${p}`);
  const old = (await all()).get(dir);
  await tx('readwrite', (s) => s.put({ dir, files, images: { ...old?.images, ...images } } satisfies StoredMod));
  cache = null;
}

/** Add to the player's own pictures (a null credit forgets it; `remove` drops a person's picture). */
export async function saveBrowserPictures(images: Record<string, Uint8Array>, credits: Record<string, ArtCredit | null>, remove: readonly string[]): Promise<void> {
  for (const p of Object.keys(images)) if (!ART_IMAGE_RE.test(p)) throw new Error(`bad image path ${p}`);
  const old = (await all()).get(MY_PICTURES);
  const key = (p: string) => p.slice(p.lastIndexOf('/') + 1, p.lastIndexOf('.'));
  const gone = new Set([...Object.keys(images).map(key), ...remove]);
  const kept = Object.fromEntries(Object.entries(old?.images ?? {}).filter(([p]) => !gone.has(key(p))));
  const next = { ...(JSON.parse(old?.files['credits.json'] ?? '{}') as ArtCredits) };
  for (const [k, c] of Object.entries(credits)) if (c) next[k] = c; else delete next[k];
  const files = { 'pack.json': JSON.stringify(artManifest('my_pictures', 'My pictures', 'Portraits you added in the game.', true)), 'credits.json': JSON.stringify(next) };
  await tx('readwrite', (s) => s.put({ dir: MY_PICTURES, files, images: { ...kept, ...images } } satisfies StoredMod));
  cache = null;
}

/** The stored mod as a zip, its files inside a folder named after the mod. */
export async function browserModZip(dir: string): Promise<Uint8Array | null> {
  const m = (await all()).get(dir);
  if (!m) return null;
  const files: Record<string, string | Uint8Array> = {};
  for (const [p, t] of Object.entries(m.files)) files[`${dir}/${p}`] = t;
  for (const [p, b] of Object.entries(m.images)) files[`${dir}/${p}`] = b;
  return zipFiles(files);
}

/** Forget what was read, so the next load sees saved changes. */
export function refreshBrowserMods() {
  cache = null;
}
