import type { PackSource } from '../../../engine';
import { MOD_DIR_PREFIX, modAssetUrl } from '../../../platform/desktop/bridge';
import { browserModAssetUrl } from './browserMods';

/**
 * Browser build: the packs/ folder is bundled by Vite. Players' own mod folders
 * need the desktop build (see docs/desktop-and-steam.md).
 */
const PREFIX = '../../../packs/';
const json = import.meta.glob('../../../packs/**/*.json', { query: '?raw', import: 'default' }) as Record<string, () => Promise<string>>;
const images = import.meta.glob('../../../packs/**/images/**/*.{png,jpg,jpeg,webp,gif,svg,woff2,woff,ttf,otf}', {
  query: '?url', import: 'default', eager: true,
}) as Record<string, string>;

const split = (key: string) => {
  const rest = key.slice(PREFIX.length);
  const slash = rest.indexOf('/');
  return { dir: rest.slice(0, slash), path: rest.slice(slash + 1) };
};

export const globPackSource: PackSource = {
  async listPackDirs() {
    return [...new Set(Object.keys(json).map((k) => split(k).dir))].filter((d) => json[`${PREFIX}${d}/pack.json`]).sort();
  },
  async listFiles(dir) {
    return [...Object.keys(json), ...Object.keys(images)].map(split).filter((f) => f.dir === dir).map((f) => f.path).sort();
  },
  async readText(dir, path) {
    const load = json[`${PREFIX}${dir}/${path}`];
    if (!load) throw new Error(`no file ${dir}/${path}`);
    return load();
  },
};

/** URL for a resolved asset key like "base/images/actors/x.png". */
export function assetUrl(key: string | undefined): string | undefined {
  if (!key) return undefined;
  if (key.startsWith(MOD_DIR_PREFIX)) return typeof window !== 'undefined' && window.studioHead ? modAssetUrl(key) : browserModAssetUrl(key);
  return images[PREFIX + key];
}
