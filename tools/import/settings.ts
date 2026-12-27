import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { StudioChoice } from './studios';

/** A text file someone may have saved from Notepad. */
const readText = (file: string) => readFileSync(file, 'utf8').replace(/^\uFEFF/, '');

export interface Settings { studios: StudioChoice[]; lines: string[]; warnings: string[] }

/** Files that look like the wanted one but aren't read: "studios.json.txt", "studios (1).json". */
function lookalikes(folder: string, name: string): string[] {
  const stem = name.split('.')[0]!.toLowerCase();
  return existsSync(folder) ? readdirSync(folder).filter((f) => f.toLowerCase().startsWith(stem) && f !== name && !/suggested/i.test(f)) : [];
}

/**
 * The player's two settings files. Going on without them gives a very different world (raw distributor labels as
 * studios, nobody added by name), so anything missing or empty comes back as a warning that names the full path.
 */
export function readSettings(folder: string): Settings {
  const warnings: string[] = [];
  const rename = (name: string) => {
    const l = lookalikes(folder, name);
    return l.length ? ` There is a file called "${l[0]}" there: rename it to exactly "${name}".` : '';
  };

  const studioFile = join(folder, 'studios.json');
  const raw = 'Studios will be raw distributor labels, so one company can appear twice under different names.';
  let studios: StudioChoice[] = [];
  if (!existsSync(studioFile)) warnings.push(`studios.json is MISSING. Looked for: ${studioFile}. ${raw}${rename('studios.json')}`);
  else {
    const text = readText(studioFile);
    if (!text.trim()) warnings.push(`studios.json is EMPTY: ${studioFile}. ${raw}`);
    else {
      let data: unknown;
      try {
        data = JSON.parse(text);
      } catch (e) {
        throw new Error(`studios.json can't be read, so nothing was built and your current mod is unchanged.\n${studioFile}\n${(e as Error).message}`);
      }
      const list = Array.isArray(data) ? data : (data as { studios?: unknown } | null)?.studios;
      studios = Array.isArray(list) ? list.filter((s): s is StudioChoice => typeof (s as StudioChoice | null)?.name === 'string') : [];
      if (!studios.some((s) => !s.skip)) warnings.push(`studios.json lists NO STUDIOS: ${studioFile}. ${raw}`);
    }
  }

  const alwaysFile = join(folder, 'always-include.txt');
  const nobody = 'Nobody will be added by name.';
  let lines: string[] = [];
  if (!existsSync(alwaysFile)) warnings.push(`always-include.txt is MISSING. Looked for: ${alwaysFile}. ${nobody}${rename('always-include.txt')}`);
  else {
    lines = readText(alwaysFile).split(/\r?\n/).map((l) => l.replace(/\s+#.*$/, '').trim()).filter((l) => l && !l.startsWith('#'));
    if (!lines.length) warnings.push(`always-include.txt has NO NAMES in it: ${alwaysFile}. ${nobody}${rename('always-include.txt')}`);
  }
  return { studios, lines, warnings };
}

/** Hard to miss in a terminal. */
export function warningBox(warnings: readonly string[]): string {
  const bar = '!'.repeat(78);
  return `\n${bar}\n${warnings.map((w) => `WARNING: ${w}`).join('\n\n')}\n${bar}\n`;
}
