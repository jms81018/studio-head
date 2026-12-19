import { readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import type { SaveFile, SaveStore } from '../../engine';

/**
 * Saves as files in a folder.
 *  - The game writes "<slot>.shsave": the save's JSON, gzipped.
 *  - It also reads "<slot>.json" (an exported save dropped into the folder), gzipped or plain.
 * Writes go to a temporary file first, then replace the old file, so a crash mid-write
 * never leaves a half-written save.
 */
export const SAVE_EXT = '.shsave';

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
      const out: { slot: string; label: string; savedAt: string }[] = [];
      const seen = new Set<string>();
      for (const name of (await files()).sort()) {
        const slot = slotOf(name);
        if (seen.has(slot)) continue;
        seen.add(slot);
        try {
          const s = decode(await readFile(join(dir, name))) as Partial<SaveFile>;
          out.push({ slot, label: s.label ?? slot, savedAt: s.savedAt ?? '' });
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
    },
    async remove(slot) {
      checkSlot(slot);
      for (const ext of [SAVE_EXT, '.json']) await rm(join(dir, slot + ext), { force: true });
    },
  };
}
