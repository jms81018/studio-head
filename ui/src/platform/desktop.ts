import { combinePackSources, prefixedPackSource, type PackSource, type SaveStore } from '../../../engine';
import { MOD_DIR_PREFIX, type StudioHeadBridge } from '../../../platform/desktop/bridge';
import { globPackSource } from './globPackSource';
import { idbSaves } from './idbSaves';

/**
 * Which platform the game is running on. In the desktop build the preload script puts
 * window.studioHead in place; in the browser build it's missing and everything falls back
 * to bundled packs and IndexedDB saves.
 */
declare global {
  interface Window { studioHead?: StudioHeadBridge }
}

export const desktop: StudioHeadBridge | undefined = typeof window !== 'undefined' ? window.studioHead : undefined;
export const isDesktop = !!desktop;

/** Bundled packs, plus the mods folder on desktop. */
export const packSource: PackSource = desktop ? combinePackSources(globPackSource, prefixedPackSource(desktop.mods, MOD_DIR_PREFIX)) : globPackSource;

/** Saves: files in the Saves folder on desktop, IndexedDB in the browser. */
export const saveStore: SaveStore = desktop
  ? { list: desktop.saves.list, read: desktop.saves.read, write: (slot, save) => desktop.saves.write(slot, save), remove: desktop.saves.remove }
  : idbSaves;
