import { z } from 'zod';
import { Ext, Id, Year } from './common';
import { TvShow, Actor, Agent, Arc, BoardGoalTemplate, PeopleRecord, PlannedFilm, Scenario, Character, CharacterType, Critic, Director, Executive, Film, Franchise, Genre, GossipSource, Network, AwardBody, PastAward, Festival, Property, RatingRule, RightsHolder, RightsGrant, StoryBeat, StoryKind, StoryCombo, Studio, Universe } from './entities';
import { EraSkin } from './skin';

export const PACK_FORMAT_VERSION = 1;

/** How far star fame, directors' skills and actors' fees come down in a game with scarce stars. */
export const ScarceStars = z.object({ above: z.number().min(0).max(100), keep: z.number().min(0).max(1), fees: z.number().positive() });
export type ScarceStars = z.infer<typeof ScarceStars>;

/**
 * Makes a pack a universe of its own: it replaces the base pack's people, studios and films instead of adding to
 * them, and brings its own history and first year of play. See docs/content-packs.md, "Replacement universes".
 */
export const UniverseRules = z.object({
  /** The first year a game can start. The pack's films cover the years before it; nothing is simulated up to it. */
  startYear: Year,
  /** The week a game opens in. Default 10 (early March), as in the base game; 1 is the first week of January. */
  startWeek: z.number().int().min(1).max(52).optional(),
  /** The latest start year offered (years after startYear are played out first). Default 2025. */
  lastStartYear: Year.optional(),
  /** Invent newcomers each year to top up the pack's own debuts. */
  inventNewcomers: z.boolean().default(false),
  /**
   * How the game writes about people. "neutral" (default) uses the `neutral.` lines of the base pack's headlines.json, which never
   * invent misbehaviour, injuries or quotes: right for real people. "full" keeps the base game's voice, for invented ones.
   */
  tone: z.enum(['neutral', 'full']).optional(),
  /**
   * How films earn. "opening_led": as in the 2000s, runs are front-loaded, films made on a big scale open bigger, and stars and
   * quality move the gross less (balance.json, boxOffice.openingLed). Left out: the base game's rules.
   */
  boxOffice: z.enum(['opening_led']).optional(),
  /** Hidden traits left at 50 are rolled for each save. */
  rollHidden: z.boolean().default(false),
  /** Systems of the base game this universe wants (balance.json, universes.systems). They are off here otherwise: they were measured with the base game's people. */
  systems: z.array(z.string()).optional(),
  /** What "Stars: scarce" does here: draw and directors' skills above `above` keep `keep` of the rest, actors' fees times `fees`. Left out: balance.json, difficulty.scarceStars, where it applies. */
  scarceStars: ScarceStars.optional(),
});
export type UniverseRules = z.infer<typeof UniverseRules>;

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
  /** Set for a replacement universe. */
  universe: UniverseRules.optional(),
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
  executives: { idType: 'executive', schema: Executive },
  studios: { idType: 'studio', schema: Studio },
  networks: { idType: 'network', schema: Network },
  festivals: { idType: 'festival', schema: Festival },
  awards: { idType: 'award', schema: AwardBody },
  past_awards: { idType: 'honour', schema: PastAward },
  shows: { idType: 'show', schema: TvShow },
  genres: { idType: 'genre', schema: Genre },
  franchises: { idType: 'franchise', schema: Franchise },
  characters: { idType: 'character', schema: Character },
  character_types: { idType: 'chartype', schema: CharacterType },
  rights_holders: { idType: 'holder', schema: RightsHolder },
  properties: { idType: 'property', schema: Property },
  rights: { idType: 'right', schema: RightsGrant },
  arcs: { idType: 'arc', schema: Arc },
  universes: { idType: 'universe', schema: Universe },
  films: { idType: 'film', schema: Film },
  planned_films: { idType: 'film', schema: PlannedFilm },
  /** Films that nearly happened, or might: never on a calendar until a decision makes them. */
  film_ideas: { idType: 'film', schema: PlannedFilm },
  scenarios: { idType: 'scenario', schema: Scenario },
  critics: { idType: 'critic', schema: Critic },
  gossip_sources: { idType: 'source', schema: GossipSource },
  agents: { idType: 'agent', schema: Agent },
  board_goals: { idType: 'goal', schema: BoardGoalTemplate },
  people_records: { idType: 'record', schema: PeopleRecord },
  story_beats: { idType: 'beat', schema: StoryBeat },
  story_kinds: { idType: 'kind', schema: StoryKind },
  story_combos: { idType: 'combo', schema: StoryCombo },
  rating_rules: { idType: 'rating', schema: RatingRule },
  eras: { idType: 'era', schema: EraSkin },
} as const;

export type CollectionName = keyof typeof COLLECTIONS;

/** What belongs to a universe. A replacement universe drops these from the base pack and keeps the rest. */
export const UNIVERSE_COLLECTIONS: readonly CollectionName[] = [
  'actors', 'directors', 'executives', 'studios', 'networks', 'festivals', 'awards', 'past_awards', 'shows', 'films', 'planned_films', 'film_ideas', 'scenarios', 'franchises', 'characters', 'rights_holders', 'properties', 'rights', 'arcs', 'universes',
];
export const COLLECTION_NAMES = Object.keys(COLLECTIONS) as CollectionName[];

/**
 * Word-list files: a JSON object of string arrays, e.g. titles.json
 *   { "adjective": ["Silent", "Burning"], "noun": ["Harbor", "Signal"] }
 * Lists from every pack are MERGED (concatenated, duplicates dropped), never replaced,
 * so packs can add words without fighting. Read as db.lists["titles.adjective"].
 */
export const LIST_FILES = ['titles', 'loglines', 'quotes', 'names', 'headlines', 'backgrounds'] as const;
export const ListFile = z.record(z.string(), z.array(z.string()));

/** Files the loader understands but that are not read yet (later steps). */
export const RESERVED_FILES = ['content_tags', 'events'] as const;

/**
 * reality.json: how a universe's planned films turned out in real life, by film id. Never part of the Database, so no rule of
 * the game can read it: only the timeline screen gets it.
 */
export const Reality = z.record(z.string(), z.object({ opening: z.number().min(0).optional(), gross: z.number().min(0).optional() }));
export type Reality = z.infer<typeof Reality>;

export interface Database {
  actors: Record<string, Actor>;
  directors: Record<string, Director>;
  executives: Record<string, Executive>;
  studios: Record<string, Studio>;
  networks: Record<string, Network>;
  festivals: Record<string, Festival>;
  awards: Record<string, AwardBody>;
  past_awards: Record<string, PastAward>;
  shows: Record<string, TvShow>;
  genres: Record<string, Genre>;
  franchises: Record<string, Franchise>;
  characters: Record<string, Character>;
  character_types: Record<string, CharacterType>;
  rights_holders: Record<string, RightsHolder>;
  properties: Record<string, Property>;
  rights: Record<string, RightsGrant>;
  arcs: Record<string, Arc>;
  universes: Record<string, Universe>;
  films: Record<string, Film>;
  planned_films: Record<string, PlannedFilm>;
  film_ideas: Record<string, PlannedFilm>;
  scenarios: Record<string, Scenario>;
  critics: Record<string, Critic>;
  gossip_sources: Record<string, GossipSource>;
  agents: Record<string, Agent>;
  board_goals: Record<string, BoardGoalTemplate>;
  people_records: Record<string, PeopleRecord>;
  story_beats: Record<string, StoryBeat>;
  story_kinds: Record<string, StoryKind>;
  story_combos: Record<string, StoryCombo>;
  rating_rules: Record<string, RatingRule>;
  /** Era skins (presentation only). */
  eras: Record<string, EraSkin>;
  /** Merged word lists: "<file>.<key>" → words. */
  lists: Record<string, string[]>;
}

export type RecordOf<C extends CollectionName> = Database[C][string];

/** A word list, or an empty array if no pack provides it. */
export function list(db: Database, key: string): string[] {
  return db.lists[key] ?? [];
}

export function emptyDatabase(): Database {
  return { actors: {}, directors: {}, executives: {}, studios: {}, networks: {}, festivals: {}, awards: {}, past_awards: {}, shows: {}, genres: {}, franchises: {}, characters: {}, character_types: {}, rights_holders: {}, properties: {}, rights: {}, arcs: {}, universes: {}, films: {}, planned_films: {}, film_ideas: {}, scenarios: {}, critics: {}, gossip_sources: {}, agents: {}, board_goals: {}, people_records: {}, story_beats: {}, story_kinds: {}, story_combos: {}, rating_rules: {}, eras: {}, lists: {} };
}
