import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import type { PackSource } from '../../engine';

/** Reads packs from a folder on disk: <root>/<packDir>/pack.json ... */
export function fsPackSource(root: string): PackSource {
  return {
    async listPackDirs() {
      const entries = await readdir(root, { withFileTypes: true });
      const dirs: string[] = [];
      for (const e of entries) {
        if (!e.isDirectory()) continue;
        try {
          await stat(join(root, e.name, 'pack.json'));
          dirs.push(e.name);
        } catch {
          /* not a pack folder */
        }
      }
      return dirs.sort();
    },
    async listFiles(dir) {
      const base = join(root, dir);
      const out: string[] = [];
      const walk = async (d: string) => {
        for (const e of await readdir(d, { withFileTypes: true })) {
          const full = join(d, e.name);
          if (e.isDirectory()) await walk(full);
          else if (!e.name.startsWith('.')) out.push(relative(base, full).split(sep).join('/'));
        }
      };
      await walk(base);
      return out.sort();
    },
    async readText(dir, path) {
      return readFile(join(root, dir, path), 'utf8');
    },
  };
}
