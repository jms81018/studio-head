import { listingFromSave, listingOf, type SaveListing, type SaveStore } from '../../../engine';

/**
 * Browser saves, kept in IndexedDB: the saves themselves in one store, and beside each a small
 * listing (label, time, studio, date, cash) so the Load screen doesn't read every save.
 */
const DB_NAME = 'studio-head';
const STORE = 'saves';
const META = 'meta';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(stores: string[], mode: IDBTransactionMode, fn: (tx: IDBTransaction) => IDBRequest<T> | void): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(stores, mode);
      const req = fn(tx);
      tx.oncomplete = () => resolve(req ? req.result : (undefined as T));
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const idbSaves: SaveStore = {
  async list() {
    const keys = (await run([STORE], 'readonly', (tx) => tx.objectStore(STORE).getAllKeys())) as string[];
    const metas = (await run([META], 'readonly', (tx) => tx.objectStore(META).getAll())) as SaveListing[];
    const bySlot = new Map(metas.map((m) => [m.slot, m]));
    const out: SaveListing[] = [];
    for (const slot of keys) {
      const m = bySlot.get(slot);
      if (m) { out.push(m); continue; }
      // A save from before listings: read it once.
      out.push(listingFromSave(slot, await run([STORE], 'readonly', (tx) => tx.objectStore(STORE).get(slot))));
    }
    return out;
  },
  read: (slot) => run([STORE], 'readonly', (tx) => tx.objectStore(STORE).get(slot)),
  async write(slot, save) {
    await run([STORE, META], 'readwrite', (tx) => {
      tx.objectStore(STORE).put(save, slot);
      tx.objectStore(META).put(listingOf(slot, save), slot);
    });
  },
  async remove(slot) {
    await run([STORE, META], 'readwrite', (tx) => {
      tx.objectStore(STORE).delete(slot);
      tx.objectStore(META).delete(slot);
    });
  },
};
