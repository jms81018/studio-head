/**
 * The shape of window.studioHead, shared by the preload script (which builds it) and the UI
 * (which uses it when present). Types plus small pure helpers, so the UI can import it.
 */
import type { ArtCredit, SaveListing } from '../../engine';

export const MOD_SCHEME = 'studio-mod';
/** Pack folders from the mods folder get this prefix in the game, so they never clash with bundled packs. */
export const MOD_DIR_PREFIX = 'mods:';

export interface StudioHeadBridge {
  desktop: true;
  info(): Promise<{ folders: { root: string; saves: string; mods: string }; platform: string }>;
  mods: {
    listPackDirs(): Promise<string[]>;
    listFiles(dir: string): Promise<string[]>;
    readText(dir: string, path: string): Promise<string>;
    /** The database editor's mod: only into a new folder or one the editor made (see editModWriter.ts). */
    writeEditMod(dir: string, files: Record<string, string>, images: Record<string, Uint8Array>): Promise<void>;
    /** The player's own portraits: Mods/my-pictures (see artWriter.ts). */
    writeMyPictures(images: Record<string, Uint8Array>, credits: Record<string, ArtCredit | null>, remove: string[]): Promise<void>;
  };
  saves: {
    list(): Promise<SaveListing[]>;
    read(slot: string): Promise<unknown | undefined>;
    write(slot: string, save: unknown): Promise<void>;
    remove(slot: string): Promise<void>;
  };
  openFolder(kind: 'saves' | 'mods' | 'root'): Promise<void>;
  /** Close the app (the main menu's Quit). */
  quit(): Promise<void>;
}

/** URL of a file in a mod folder, for an asset key like "mods:my-mod/images/actors/x.png". */
export function modAssetUrl(key: string): string | undefined {
  if (!key.startsWith(MOD_DIR_PREFIX)) return undefined;
  const parts = key.slice(MOD_DIR_PREFIX.length).split('/').map(encodeURIComponent);
  return `${MOD_SCHEME}://pack/${parts.join('/')}`;
}
