import { readdir, readFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import type { PackSource } from '../../engine';

/**
 * The player's mods folder as a PackSource. Unlike fsPackSource (for trusted folders), this one:
 *  - lists every subfolder, even one without pack.json, so the loader reports it instead of
 *    silently ignoring a mod the player expected to see;
 *  - refuses paths that leave the mods folder;
 *  - never throws for a missing mods folder (it just has no mods);
 *  - turns file system errors into short messages for the Mods screen.
 */
export const MAX_MOD_FILE_BYTES = 20 * 1024 * 1024;

export function insideRoot(root: string, ...parts: string[]): string {
  const base = resolve(root);
  const full = resolve(base, ...parts);
  if (full !== base && !full.startsWith(base + sep)) throw new Error(`path leaves the mods folder: ${parts.join('/')}`);
  return full;
}

const short = (e: unknown, what: string) => {
  const code = (e as NodeJS.ErrnoException)?.code;
  if (code === 'ENOENT') return new Error(what === 'pack.json' ? 'this folder has no pack.json, so it is not a mod (see Mods/README.txt)' : `file not found: ${what}`);
  if (code === 'EACCES' || code === 'EPERM') return new Error(`no permission to read ${what}`);
  if (code === 'EISDIR') return new Error(`${what} is a folder, not a file`);
  return e instanceof Error ? e : new Error(String(e));
};

export function modsPackSource(root: string): PackSource {
  return {
    async listPackDirs() {
      try {
        const entries = await readdir(root, { withFileTypes: true });
        return entries.filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => e.name).sort();
      } catch {
        return [];
      }
    },
    async listFiles(dir) {
      const base = insideRoot(root, dir);
      const out: string[] = [];
      const walk = async (d: string, depth: number) => {
        if (depth > 8) return;
        for (const e of await readdir(d, { withFileTypes: true })) {
          if (e.name.startsWith('.')) continue;
          const full = join(d, e.name);
          if (e.isDirectory()) await walk(full, depth + 1);
          else if (e.isFile()) out.push(relative(base, full).split(sep).join('/'));
        }
      };
      try {
        await walk(base, 0);
      } catch (e) {
        throw short(e, dir);
      }
      return out.sort();
    },
    async readText(dir, path) {
      const full = insideRoot(root, dir, path);
      try {
        const buf = await readFile(full);
        if (buf.length > MAX_MOD_FILE_BYTES) throw new Error(`${path} is larger than ${MAX_MOD_FILE_BYTES / 1024 / 1024} MB`);
        return buf.toString('utf8').replace(/^\uFEFF/, '');
      } catch (e) {
        throw short(e, path);
      }
    },
  };
}
