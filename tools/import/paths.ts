/** Where the importer puts things: the game's folder in Documents, never a code repository. */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { FOLDER_NAME } from '../../platform/desktop/folders';

export const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };

/** Is this folder inside a git checkout (this repo or any other)? */
export function insideRepo(dir: string): boolean {
  for (let d = resolve(dir); ; d = dirname(d)) {
    if (existsSync(join(d, '.git'))) return true;
    if (dirname(d) === d) return false;
  }
}

/** The Documents folder, wherever Windows has moved it (OneDrive does). */
function documents(): string {
  if (process.platform === 'win32') {
    try {
      const d = execFileSync('powershell.exe', ['-NoProfile', '-Command', "[Console]::OutputEncoding=[Text.Encoding]::UTF8; [Environment]::GetFolderPath('MyDocuments')"], { encoding: 'utf8' }).trim();
      if (d) return d;
    } catch { /* fall through */ }
  }
  return join(homedir(), 'Documents');
}

/** The folder to write to (--out, or Documents/Studio Head) and the universe's start year. */
export function dataRoot(): { root: string; start: number } {
  const root = resolve(arg('out') ?? join(documents(), FOLDER_NAME));
  if (insideRepo(root)) throw new Error(`${root} is inside a code repository. This data must stay out of it: choose another folder with --out.`);
  return { root, start: Number(arg('start') ?? 2008) };
}
