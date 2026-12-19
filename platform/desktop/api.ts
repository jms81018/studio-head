import type { PackSource, SaveStore } from '../../engine';
import { fsSaveStore } from '../node/fsSaveStore';
import type { DesktopFolders } from './folders';
import { modsPackSource } from './modsSource';

/** What the main process offers the game window over IPC. Plain Node, so tests use it directly. */
export interface DesktopApi {
  info(): { folders: DesktopFolders; platform: string };
  mods: PackSource;
  saves: SaveStore;
  folderFor(kind: string): string;
}

export function desktopApi(folders: DesktopFolders): DesktopApi {
  return {
    info: () => ({ folders, platform: process.platform }),
    mods: modsPackSource(folders.mods),
    saves: fsSaveStore(folders.saves),
    folderFor(kind) {
      if (kind === 'saves') return folders.saves;
      if (kind === 'mods') return folders.mods;
      if (kind === 'root') return folders.root;
      throw new Error(`unknown folder "${kind}"`);
    },
  };
}
