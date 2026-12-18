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
import { Rating } from '../model/common';
import { Actor, CreditRole, Director } from '../model/entities';
import type { Chronicle, FilmRecord, HistoryBook } from '../model/world';
import type { PlaySave } from '../play/desk';
import type { SimContext } from '../sim/quality';
import { addFilms, seedHistoryFromPacks } from '../world/history';
import { withTalent } from '../world/talent';

export const SAVE_FORMAT = 'studio-head-save';
/** Bump when the save shape changes, and add a migration from the previous version. */
export const SAVE_VERSION = 2;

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

const FilmRecordSchema = z.object({
  id: z.string(), title: z.string(), year: z.number().int(), week: z.number().int(), studioId: z.string(), genre: z.string(),
  rating: Rating, budget: z.number(), opening: z.number(), domestic: z.number(), international: z.number(),
  criticScore: z.number(), audienceScore: z.number(), legacy: z.number(), franchiseId: z.string().optional(),
  credits: z.array(z.object({ personId: z.string(), role: CreditRole, characterId: z.string().optional() })),
  source: z.enum(['player', 'background']),
});

/**
 * The world as it has changed since the start: people who didn't exist in any pack (generated
 * newcomers), every film released since the start (pack history is re-read from the packs), and
 * the compacted news chronicle. The history book is never trimmed.
 */
const WorldSchema = z.object({
  people: z.object({ actors: z.array(Actor), directors: z.array(Director) }),
  films: z.array(FilmRecordSchema),
  awards: z.array(z.object({
    awardId: z.string(), category: z.string(), year: z.number().int(), filmId: z.string().optional(), personId: z.string().optional(), won: z.boolean(),
  })),
  chronicle: z.object({
    weekly: z.array(z.object({ date: GameDate, kind: z.enum(['headline', 'inbox', 'hype', 'event']), text: z.string(), refs: z.array(z.string()).optional() })),
    years: z.array(z.object({ year: z.number().int(), entryCounts: z.record(z.string(), z.number()), highlights: z.array(z.string()) })),
  }),
});
export type SaveWorld = z.infer<typeof WorldSchema>;

export const emptyWorld = (): SaveWorld => ({ people: { actors: [], directors: [] }, films: [], awards: [], chronicle: { weekly: [], years: [] } });

const SaveFileSchema = z.object({
  format: z.literal(SAVE_FORMAT),
  version: z.number().int().min(1),
  /** When it was saved (ISO time, supplied by the platform: the engine has no clock). */
  savedAt: z.string(),
  /** Shown in save lists, e.g. "Ninth Circle Films, Nov 1987". */
  label: z.string(),
  packs: z.array(z.object({ id: z.string(), version: z.string() })),
  play: PlaySaveSchema,
  world: WorldSchema,
});

export type SaveFile = z.infer<typeof SaveFileSchema>;

/** version n → n+1. Each takes the raw object of version n and returns version n+1. */
const MIGRATIONS: Record<number, (raw: Record<string, unknown>) => Record<string, unknown>> = {
  // Format 1 (browser autosave, step 5) had no world section.
  1: (raw) => ({ ...raw, version: 2, world: emptyWorld() }),
};

export class SaveError extends Error {}

export function packList(packs: readonly LoadedPack[]): SaveFile['packs'] {
  return packs.filter((p) => p.status === 'loaded').sort((a, b) => a.order - b.order).map((p) => ({ id: p.manifest.id, version: p.manifest.version }));
}

export function toSaveFile(
  play: PlaySave, packs: readonly LoadedPack[], savedAt: string, label: string, world: SaveWorld = emptyWorld(),
): SaveFile {
  // A deep copy, so later play can't change a save that is waiting to be written.
  const copy = JSON.parse(JSON.stringify({ play, world })) as { play: PlaySave; world: SaveWorld };
  return { format: SAVE_FORMAT, version: SAVE_VERSION, savedAt, label, packs: packList(packs), ...copy };
}

/** Save text: compact JSON. Files and exports are this text, gzipped where the platform can. */
export const saveToText = (save: SaveFile) => JSON.stringify(save);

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

export interface RestoredSave {
  /** The engine context for this save: pack content plus the people generated during play. */
  base: SimContext;
  play: PlaySave;
  /** Every film ever released: pack history before the start year, then everything since. */
  history: HistoryBook;
  chronicle: Chronicle;
}

/** Turn a read save back into a running game. */
export function restoreSave(packBase: SimContext, file: SaveFile): RestoredSave {
  const { world, play } = file;
  const base = world.people.actors.length || world.people.directors.length
    ? withTalent(packBase, { actors: world.people.actors as Actor[], directors: world.people.directors as Director[] })
    : packBase;
  const history = seedHistoryFromPacks(packBase.db, play.startYear);
  addFilms(history, world.films as FilmRecord[]);
  history.awards.push(...world.awards);
  return { base, play, history, chronicle: world.chronicle as Chronicle };
}
