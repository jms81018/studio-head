import type { ArtCredit, PackSource, SaveStore } from '../../engine';
import { fsSaveStore } from '../node/fsSaveStore';
import type { DesktopFolders } from './folders';
import { modsPackSource } from './modsSource';
import { writeEditMod } from './editModWriter';
import { writeMyPictures } from './artWriter';

/** What the main process offers the game window over IPC. Plain Node, so tests use it directly. */
export interface DesktopApi {
  info(): { folders: DesktopFolders; platform: string };
  mods: PackSource;
  writeEditMod(dir: string, files: Record<string, string>, images: Record<string, Uint8Array>): Promise<void>;
  writeMyPictures(images: Record<string, Uint8Array>, credits: Record<string, ArtCredit | null>, remove: string[]): Promise<void>;
  saves: SaveStore;
  folderFor(kind: string): string;
}

export function desktopApi(folders: DesktopFolders): DesktopApi {
  return {
    info: () => ({ folders, platform: process.platform }),
    mods: modsPackSource(folders.mods),
    writeEditMod: (dir, files, images) => writeEditMod(folders.mods, dir, files, images),
    writeMyPictures: (images, credits, remove) => writeMyPictures(folders.mods, images, credits, remove),
    saves: fsSaveStore(folders.saves),
    folderFor(kind) {
      if (kind === 'saves') return folders.saves;
      if (kind === 'mods') return folders.mods;
      if (kind === 'root') return folders.root;
      throw new Error(`unknown folder "${kind}"`);
    },
  };
}
