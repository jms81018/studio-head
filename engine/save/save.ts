/**
 * Save files. A save never copies pack content: it records which packs (and versions) it was
 * made with, plus only what changed during play. Every save carries a format version; older
 * saves are migrated forward step by step when loaded, so updates never strand a save.
 *
 * Where saves are stored is the platform's job (IndexedDB in the browser, files in the desktop
 * build), behind the SaveStore interface below.
 */
import { z } from 'zod';
import type { LoadedPack } from '../content/loader';
import type { PlaySave } from '../play/desk';

export const SAVE_FORMAT = 'studio-head-save';
/** Bump when the save shape changes, and add a migration from the previous version. */
export const SAVE_VERSION = 1;

const GameDate = z.object({ year: z.number().int(), week: z.number().int().min(1).max(52) });
const Range = z.object({ lo: z.number(), hi: z.number() });

const PlaySaveSchema = z.object({
  saveSeed: z.string().min(1),
  studioId: z.string().min(1),
  startYear: z.number().int(),
  date: GameDate,
  cash: z.number(),
  statChanges: z.array(z.object({
    personId: z.string(), date: GameDate, stat: z.string(), delta: z.number(), kind: z.enum(['injury','scandal','comeback','training','fame','event','other']), reason: z.string(), sourceId: z.string().optional(),
  })),
  discovered: z.record(z.string(), z.record(z.string(), Range)),
  films: z.array(z.object({
    title: z.string(), genre: z.string(), release: GameDate, leadIds: z.array(z.string()), directorId: z.string(),
    criticScore: z.number(), audienceScore: z.number(), openingWeekend: z.number(), worldwide: z.number(),
    cost: z.number(), profit: z.number(), roi: z.number(), verdict: z.string(), legacy: z.number(),
  })),
  pitchCounter: z.number().int().min(0),
});

const SaveFileSchema = z.object({
  format: z.literal(SAVE_FORMAT),
  version: z.number().int().min(1),
  /** When it was saved (ISO time, supplied by the platform: the engine has no clock). */
  savedAt: z.string(),
  /** Shown in save lists, e.g. "Ninth Circle Films, Nov 1987". */
  label: z.string(),
  packs: z.array(z.object({ id: z.string(), version: z.string() })),
  play: PlaySaveSchema,
});

export type SaveFile = z.infer<typeof SaveFileSchema>;

/** version n → n+1. Each takes the raw object of version n and returns version n+1. */
const MIGRATIONS: Record<number, (raw: Record<string, unknown>) => Record<string, unknown>> = {
  // 1: (raw) => ({ ...raw, version: 2, play: { ...raw.play, newField: default } }),
};

export class SaveError extends Error {}

export function packList(packs: readonly LoadedPack[]): SaveFile['packs'] {
  return packs.filter((p) => p.status === 'loaded').sort((a, b) => a.order - b.order).map((p) => ({ id: p.manifest.id, version: p.manifest.version }));
}

export function toSaveFile(play: PlaySave, packs: readonly LoadedPack[], savedAt: string, label: string): SaveFile {
  return { format: SAVE_FORMAT, version: SAVE_VERSION, savedAt, label, packs: packList(packs), play: JSON.parse(JSON.stringify(play)) as PlaySave };
}

export interface LoadedSave {
  save: SaveFile;
  /** Things the player should know, e.g. a pack missing or at a different version. Not fatal. */
  warnings: string[];
}

/** Read a save (already parsed from JSON), migrating it to the current version. Throws SaveError if it can't be used. */
export function readSaveFile(raw: unknown, loadedPacks: readonly LoadedPack[]): LoadedSave {
  if (!raw || typeof raw !== 'object' || (raw as { format?: unknown }).format !== SAVE_FORMAT) throw new SaveError('Not a STUDIO HEAD save.');
  let obj = raw as Record<string, unknown>;
  let v = typeof obj.version === 'number' ? obj.version : 0;
  if (v > SAVE_VERSION) throw new SaveError(`This save is from a newer version of the game (save format ${v}, this game reads up to ${SAVE_VERSION}).`);
  while (v < SAVE_VERSION) {
    const step = MIGRATIONS[v];
    if (!step) throw new SaveError(`No way to update a save from format ${v}.`);
    obj = step(obj);
    v++;
  }
  const parsed = SaveFileSchema.safeParse(obj);
  if (!parsed.success) throw new SaveError(`The save is damaged: ${parsed.error.issues[0]?.path.join('.')} ${parsed.error.issues[0]?.message}`);

  const warnings: string[] = [];
  const now = new Map(packList(loadedPacks).map((p) => [p.id, p.version]));
  for (const p of parsed.data.packs) {
    const cur = now.get(p.id);
    if (cur === undefined) warnings.push(`Made with the pack "${p.id}", which isn't loaded. Things from it will be missing.`);
    else if (cur !== p.version) warnings.push(`Made with "${p.id}" ${p.version}; you have ${cur}. Some details may differ.`);
  }
  for (const id of now.keys()) if (!parsed.data.packs.some((p) => p.id === id)) warnings.push(`The pack "${id}" wasn't part of this save; its content joins the world now.`);
  return { save: parsed.data as SaveFile, warnings };
}

/** Where saves live. The browser build uses IndexedDB; the desktop build will use files. */
export interface SaveStore {
  list(): Promise<{ slot: string; label: string; savedAt: string }[]>;
  read(slot: string): Promise<unknown | undefined>;
  write(slot: string, save: SaveFile): Promise<void>;
  remove(slot: string): Promise<void>;
}

export const AUTOSAVE_SLOT = 'autosave';
