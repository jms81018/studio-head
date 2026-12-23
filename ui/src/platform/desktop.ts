import { combinePackSources, prefixedPackSource, type ArtCredit, type PackSource, type SaveStore } from '../../../engine';
import { MOD_DIR_PREFIX, type StudioHeadBridge } from '../../../platform/desktop/bridge';
import { globPackSource } from './globPackSource';
import { idbSaves } from './idbSaves';
import { browserModsSource, refreshBrowserMods, saveBrowserMod, saveBrowserPictures } from './browserMods';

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

/** Bundled packs, plus the mods folder on desktop, or the editor's mods kept in the browser. */
export const packSource: PackSource = combinePackSources(globPackSource, prefixedPackSource(desktop ? desktop.mods : browserModsSource, MOD_DIR_PREFIX));

/** A fresh pack source for reloading after the editor saves (the combined source caches its folder list). */
let latest = packSource;
export function freshPackSource(): PackSource {
  if (!desktop) refreshBrowserMods();
  latest = combinePackSources(globPackSource, prefixedPackSource(desktop ? desktop.mods : browserModsSource, MOD_DIR_PREFIX));
  return latest;
}
/** The pack source the game last loaded from. */
export const latestPackSource = () => latest;

/** Write the database editor's mod: into the Mods folder on desktop, into the browser's storage otherwise. */
export function writeEditMod(dir: string, files: Record<string, string>, images: Record<string, Uint8Array>): Promise<void> {
  return desktop ? desktop.mods.writeEditMod(dir, files, images) : saveBrowserMod(dir, files, images);
}

/** Add to the player's own pictures (Mods/my-pictures on desktop). */
export function writeMyPictures(images: Record<string, Uint8Array>, credits: Record<string, ArtCredit | null>, remove: string[] = []): Promise<void> {
  return desktop ? desktop.mods.writeMyPictures(images, credits, remove) : saveBrowserPictures(images, credits, remove);
}

/** Saves: files in the Saves folder on desktop, IndexedDB in the browser. */
export const saveStore: SaveStore = desktop
  ? { list: desktop.saves.list, read: desktop.saves.read, write: (slot, save) => desktop.saves.write(slot, save), remove: desktop.saves.remove }
  : idbSaves;
