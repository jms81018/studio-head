/**
 * Where packs come from. The engine never touches the file system or the network itself.
 * Implementations:
 *  - platform/node/fsPackSource.ts   (tests, tools, desktop main process)
 *  - ui/src/platform/globPackSource.ts (browser dev build: bundled packs)
 *  - later: Electron mods folder, Steam Workshop folders
 */
export interface PackSource {
  /** Folder names of all available packs (each folder should contain pack.json). */
  listPackDirs(): Promise<string[]>;
  /** All files in a pack folder, as relative POSIX paths (e.g. "actors/leads.json"). */
  listFiles(dir: string): Promise<string[]>;
  /** Read one file as UTF-8 text. */
  readText(dir: string, path: string): Promise<string>;
}

/** A PackSource backed by an in-memory map. Handy for tests and for packs built in-game. */
export function memoryPackSource(packs: Record<string, Record<string, unknown>>): PackSource {
  return {
    async listPackDirs() {
      return Object.keys(packs).sort();
    },
    async listFiles(dir) {
      return Object.keys(packs[dir] ?? {}).sort();
    },
    async readText(dir, path) {
      const v = packs[dir]?.[path];
      if (v === undefined) throw new Error(`no file ${dir}/${path}`);
      return typeof v === 'string' ? v : JSON.stringify(v);
    },
  };
}

/**
 * Merge several sources into one (e.g. bundled base packs + user mods folder + Steam Workshop folders).
 * If two sources have a folder with the same name, later ones are renamed "<dir>~<n>";
 * duplicate pack ids are then reported by the loader.
 */
export function combinePackSources(...sources: PackSource[]): PackSource {
  type Entry = { src: PackSource; dir: string };
  let pending: Promise<Map<string, Entry>> | null = null;
  const build = () =>
    (pending ??= (async () => {
      const map = new Map<string, Entry>();
      for (const [i, src] of sources.entries()) {
        for (const dir of await src.listPackDirs()) map.set(map.has(dir) ? `${dir}~${i}` : dir, { src, dir });
      }
      return map;
    })());
  const get = async (key: string) => {
    const hit = (await build()).get(key);
    if (!hit) throw new Error(`unknown pack folder ${key}`);
    return hit;
  };
  return {
    async listPackDirs() {
      return [...(await build()).keys()];
    },
    async listFiles(key) {
      const { src, dir } = await get(key);
      return src.listFiles(dir);
    },
    async readText(key, path) {
      const { src, dir } = await get(key);
      return src.readText(dir, path);
    },
  };
}
