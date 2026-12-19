import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { EDIT_IMAGE_RE, EDIT_MOD_FILES, isEditMod } from '../../engine/content/editMod';
import { insideRoot } from './modsSource';

/**
 * Writes the database editor's mod into the mods folder. The only place the desktop build writes
 * into Mods, and it is deliberately narrow:
 *  - only inside the mods folder (never the game's own packs);
 *  - only into a new folder or one the editor made (pack.json with ext.editor = true), so a
 *    hand-made mod is never overwritten;
 *  - only the editor's own file names, and portrait images under images/.
 */
export const EDIT_DIR_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;
export const MAX_EDIT_IMAGE_BYTES = 5 * 1024 * 1024;

export async function writeEditMod(
  modsRoot: string, dir: string, files: Record<string, string>, images: Record<string, Uint8Array> = {},
): Promise<void> {
  if (!EDIT_DIR_RE.test(dir)) throw new Error(`"${dir}" is not a usable mod folder name (lowercase letters, digits, - and _)`);
  const folder = insideRoot(modsRoot, dir);
  for (const f of Object.keys(files)) if (!(EDIT_MOD_FILES as readonly string[]).includes(f)) throw new Error(`the editor doesn't write ${f}`);
  if (!files['pack.json'] || !isEditMod(JSON.parse(files['pack.json']) as { ext?: Record<string, unknown> })) throw new Error('pack.json must mark the mod as made by the editor');
  for (const [p, bytes] of Object.entries(images)) {
    if (!EDIT_IMAGE_RE.test(p)) throw new Error(`images must be PNG, JPEG or WebP under images/<kind>/: ${p}`);
    if (bytes.byteLength > MAX_EDIT_IMAGE_BYTES) throw new Error(`${p} is larger than 5 MB`);
  }

  // Refuse a folder that holds something the editor didn't make.
  let existing: string[] = [];
  try {
    existing = await readdir(folder);
  } catch {
    /* new folder */
  }
  if (existing.length) {
    let ours = false;
    try {
      ours = isEditMod(JSON.parse(await readFile(insideRoot(folder, 'pack.json'), 'utf8')) as { ext?: Record<string, unknown> });
    } catch {
      ours = false;
    }
    if (!ours) throw new Error(`Mods/${dir} holds a mod the editor didn't make; choose another name`);
  }

  await mkdir(folder, { recursive: true });
  const put = async (rel: string, data: string | Uint8Array) => {
    const full = insideRoot(folder, rel);
    await mkdir(dirname(full), { recursive: true });
    const tmp = `${full}.tmp`;
    await writeFile(tmp, data);
    await rename(tmp, full);
  };
  for (const [p, text] of Object.entries(images)) await put(p, text);
  // pack.json last: a half-written mod is never mistaken for a finished one by a second run.
  for (const [p, text] of Object.entries(files)) if (p !== 'pack.json') await put(p, text);
  await put('pack.json', files['pack.json']);
  // Collections the mod no longer has.
  for (const f of EDIT_MOD_FILES) if (!(f in files)) await rm(insideRoot(folder, f), { force: true });
}
