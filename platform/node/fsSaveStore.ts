import { readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { listingFromSave, listingOf, type SaveListing, type SaveStore } from '../../engine';

/**
 * Saves as files in a folder.
 *  - The game writes "<slot>.shsave": the save's JSON, gzipped.
 *  - Beside it, "<slot>.shmeta": the save's listing (label, time, studio, date, cash) as plain JSON,
 *    so the Load screen reads a few hundred bytes per save instead of every save.
 *  - It also reads "<slot>.json" (an exported save dropped into the folder), gzipped or plain.
 * Writes go to a temporary file first, then replace the old file, so a crash mid-write
 * never leaves a half-written save.
 */
export const SAVE_EXT = '.shsave';
export const META_EXT = '.shmeta';

const SLOT_RE = /^[A-Za-z0-9 _.-]{1,80}$/;

export function checkSlot(slot: string): string {
  if (!SLOT_RE.test(slot) || slot.startsWith('.') || slot.includes('..')) throw new Error(`bad save slot name "${slot}"`);
  return slot;
}

function decode(buf: Buffer): unknown {
  const text = buf[0] === 0x1f && buf[1] === 0x8b ? gunzipSync(buf).toString('utf8') : buf.toString('utf8');
  return JSON.parse(text);
}

export function fsSaveStore(dir: string): SaveStore {
  const files = async () => {
    try {
      return (await readdir(dir)).filter((n) => n.endsWith(SAVE_EXT) || n.endsWith('.json'));
    } catch {
      return [];
    }
  };
  const slotOf = (name: string) => name.replace(/\.(shsave|json)$/, '');
  const pathFor = async (slot: string) => {
    checkSlot(slot);
    for (const ext of [SAVE_EXT, '.json']) {
      const p = join(dir, slot + ext);
      try {
        await stat(p);
        return p;
      } catch { /* try next */ }
    }
    return undefined;
  };

  return {
    async list() {
      const out: SaveListing[] = [];
      const seen = new Set<string>();
      for (const name of (await files()).sort()) {
        const slot = slotOf(name);
        if (seen.has(slot)) continue;
        seen.add(slot);
        try {
          const meta = JSON.parse(await readFile(join(dir, slot + META_EXT), 'utf8')) as SaveListing;
          if (name.endsWith(SAVE_EXT) && meta.label) { out.push({ ...meta, slot }); continue; }
        } catch { /* no listing: read the save itself */ }
        try {
          out.push(listingFromSave(slot, decode(await readFile(join(dir, name)))));
        } catch {
          out.push({ slot, label: `${slot} (unreadable)`, savedAt: '' });
        }
      }
      return out;
    },
    async read(slot) {
      const p = await pathFor(slot);
      if (!p) return undefined;
      return decode(await readFile(p));
    },
    async write(slot, save) {
      const p = join(dir, checkSlot(slot) + SAVE_EXT);
      const tmp = `${p}.tmp`;
      await writeFile(tmp, gzipSync(Buffer.from(JSON.stringify(save), 'utf8')));
      await rename(tmp, p);
      // The listing goes second: a listing without its save is never shown (list() needs the save file).
      await writeFile(join(dir, slot + META_EXT), JSON.stringify(listingOf(slot, save)));
    },
    async remove(slot) {
      checkSlot(slot);
      for (const ext of [SAVE_EXT, '.json', META_EXT]) await rm(join(dir, slot + ext), { force: true });
    },
  };
}
