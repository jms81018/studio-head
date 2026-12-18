import { z } from 'zod';
import { Ext, Id, Year } from './common';
import { Actor, Character, Director, Film, Franchise, Genre, Studio } from './entities';

export const PACK_FORMAT_VERSION = 1;

export const PackManifest = z.object({
  /** Folder-independent pack id. Must match the prefix used in this pack's record ids. */
  id: z.string().regex(/^[a-z0-9_-]+$/, 'pack id: lowercase letters, digits, _ and -'),
  name: z.string().min(1),
  version: z.string().regex(/^\d+\.\d+\.\d+/, 'expected semver like 1.0.0'),
  formatVersion: z.literal(PACK_FORMAT_VERSION),
  author: z.string().default('unknown'),
  description: z.string().default(''),
  /** Packs that must be present and load before this one. */
  dependencies: z.array(z.string()).default([]),
  /** Packs that should load before this one if present (soft ordering). */
  loadAfter: z.array(z.string()).default([]),
  /** Which year's dollars this pack's salaries, cash and typical budgets are written in. */
  currencyYear: Year.default(1985),
  /** Last year covered by this pack's hand-built history (films.json). */
  historyThroughYear: Year.optional(),
  ext: Ext,
});
export type PackManifest = z.infer<typeof PackManifest>;

/**
 * patches.json: change single fields of records from any pack (including base)
 * without copying the whole record.
 *   { "target": "base:actor.dana_whitlock", "set": { "hidden.ego": 80 } }
 *   { "target": "base:actor.cole_brannigan", "remove": true }
 */
export const Patch = z
  .object({
    target: Id,
    set: z.record(z.string(), z.unknown()).optional(),
    remove: z.boolean().optional(),
    note: z.string().optional(),
  })
  .refine((p) => p.set !== undefined || p.remove === true, 'patch needs "set" or "remove": true');
export type Patch = z.infer<typeof Patch>;

/**
 * Registry of content collections. To add a new content type:
 *  1. write its schema in entities.ts
 *  2. add it here (file name → id type prefix + schema)
 * The loader, validator and mod list pick it up automatically.
 */
export const COLLECTIONS = {
  actors: { idType: 'actor', schema: Actor },
  directors: { idType: 'director', schema: Director },
  studios: { idType: 'studio', schema: Studio },
  genres: { idType: 'genre', schema: Genre },
  franchises: { idType: 'franchise', schema: Franchise },
  characters: { idType: 'character', schema: Character },
  films: { idType: 'film', schema: Film },
} as const;

export type CollectionName = keyof typeof COLLECTIONS;
export const COLLECTION_NAMES = Object.keys(COLLECTIONS) as CollectionName[];

/** Files the loader understands but that are not record collections yet (later steps). */
export const RESERVED_FILES = [
  'critics', 'story_beats', 'content_tags', 'rating_rules', 'events', 'headlines', 'names', 'titles', 'awards',
] as const;

export interface Database {
  actors: Record<string, Actor>;
  directors: Record<string, Director>;
  studios: Record<string, Studio>;
  genres: Record<string, Genre>;
  franchises: Record<string, Franchise>;
  characters: Record<string, Character>;
  films: Record<string, Film>;
}

export type RecordOf<C extends CollectionName> = Database[C][string];

export function emptyDatabase(): Database {
  return { actors: {}, directors: {}, studios: {}, genres: {}, franchises: {}, characters: {}, films: {} };
}
