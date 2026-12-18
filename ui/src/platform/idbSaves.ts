import type { SaveFile, SaveStore } from '../../../engine';

/**
 * Browser saves, kept in IndexedDB. The desktop build will swap this for files on disk
 * behind the same SaveStore interface.
 */
const DB_NAME = 'studio-head';
const STORE = 'saves';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const idbSaves: SaveStore = {
  async list() {
    const keys = (await run('readonly', (s) => s.getAllKeys())) as string[];
    const all = (await run('readonly', (s) => s.getAll())) as Partial<SaveFile>[];
    return keys.map((slot, i) => ({ slot, label: all[i]?.label ?? slot, savedAt: all[i]?.savedAt ?? '' }));
  },
  read: (slot) => run('readonly', (s) => s.get(slot)),
  async write(slot, save) { await run('readwrite', (s) => s.put(save, slot)); },
  async remove(slot) { await run('readwrite', (s) => s.delete(slot)); },
};
