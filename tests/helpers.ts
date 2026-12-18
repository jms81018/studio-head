import { fileURLToPath } from 'node:url';
import { loadPacks, type LoadResult } from '../engine';
import { fsPackSource } from '../platform/node/fsPackSource';

export const PACKS_DIR = fileURLToPath(new URL('../packs', import.meta.url));

let cached: Promise<LoadResult> | null = null;
/** The shipped packs, loaded once per test file. */
export function loadBase(): Promise<LoadResult> {
  return (cached ??= loadPacks(fsPackSource(PACKS_DIR)));
}
