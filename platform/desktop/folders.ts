import { mkdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * Where the desktop build keeps the player's files: one folder in Documents that's easy to find.
 *   Documents/Studio Head/Saves   save files (gzipped JSON)
 *   Documents/Studio Head/Mods    one folder per mod, each with a pack.json
 */
export interface DesktopFolders {
  root: string;
  saves: string;
  mods: string;
}

export const FOLDER_NAME = 'Studio Head';

export function desktopFolders(documentsDir: string, override?: string): DesktopFolders {
  const root = override || join(documentsDir, FOLDER_NAME);
  return { root, saves: join(root, 'Saves'), mods: join(root, 'Mods') };
}

const MODS_README = `STUDIO HEAD mods folder
=======================

Put each mod in its own folder here. A mod folder needs a pack.json, plus any data files
(actors.json, studios.json, patches.json ...) and an images folder.

  Mods/
    my-mod/
      pack.json
      actors.json
      images/actors/someone.png

Restart the game (or press "Reload mods" on the Mods screen) after adding or changing a mod.
The Mods screen lists every mod, its load order, what it changed, and any errors.
A broken file is reported there and skipped; the rest of the game still loads.

The full format is in docs/content-packs.md in the game's source.
`;

/** Create the folders if they're missing, with a short readme in Mods. Safe to call on every start. */
export async function ensureFolders(f: DesktopFolders): Promise<void> {
  await mkdir(f.saves, { recursive: true });
  await mkdir(f.mods, { recursive: true });
  const readme = join(f.mods, 'README.txt');
  try {
    await stat(readme);
  } catch {
    await writeFile(readme, MODS_README, 'utf8');
  }
}
