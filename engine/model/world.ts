/**
 * Save-side state: things that change during play. Pack content is never copied
 * into the save; the save stores pack ids + versions and only what has changed.
 *
 * Step 2 defines the pieces later steps build on: permanent stat changes,
 * discovered hidden stats, the history book and compactable weekly logs.
 */
import type { Rating } from './common';
import type { CreditRole } from './entities';

/** A point in game time. Weeks run 1–52. */
export interface GameDate {
  year: number;
  week: number;
}

export function dateKey(d: GameDate): number {
  return d.year * 100 + d.week;
}

/**
 * A permanent change to one stat of one person, effective from `date` onward.
 * This is how injuries, scandals, comebacks, training and fame from hits/flops
 * bend a career away from its curve. Applied on top of the aging curve.
 */
export interface StatChange {
  personId: string;
  date: GameDate;
  /** Any visible or hidden stat key of the person (e.g. "action", "draw", "ego"). */
  stat: string;
  delta: number;
  kind: 'injury' | 'scandal' | 'comeback' | 'training' | 'fame' | 'event' | 'other';
  /** Short human-readable cause, shown in the actor's career timeline. */
  reason: string;
  /** Film or event that caused it, if any. */
  sourceId?: string;
}

/** What the player knows about one hidden stat: a range that narrows as results come in. */
export interface KnownRange {
  lo: number;
  hi: number;
}

/** personId → hidden stat key → known range. Missing = the configured initial range. */
export type DiscoveredStats = Record<string, Record<string, KnownRange>>;

// ─── History book (never compacted) ──────────────────────────────────────────

export interface FilmCredit {
  personId: string;
  role: CreditRole;
  characterId?: string;
  /** The character's name. */
  as?: string;
  /** What they were paid, in that year's dollars. Known for films made in the game; the history files don't say. */
  fee?: number;
}

/**
 * Compact, permanent record of a released film. Every film ever released
 * (pack history, player films, background releases) ends up here and stays
 * forever: the all-time records, filmographies and franchise histories read it.
 * Money is in the film's own release-year dollars.
 */
export interface FilmRecord {
  id: string;
  title: string;
  year: number;
  week: number;
  studioId: string;
  genre: string;
  rating: Rating;
  budget: number;
  opening: number;
  domestic: number;
  international: number;
  criticScore: number;
  audienceScore: number;
  legacy: number;
  /** Running time, when it is known. */
  minutes?: number;
  franchiseId?: string;
  credits: FilmCredit[];
  source: 'pack' | 'player' | 'background';
  /** The planned film this was, when the player made it (rivals' keep the plan's own id). */
  planId?: string;
}

/** A nomination or a win (play/awards.ts). `year` is the year of the films, not of the ceremony. */
export interface AwardRecord {
  awardId: string;
  category: string;
  year: number;
  filmId?: string;
  personId?: string;
  /** Names, for a film or a person the pack doesn't have. */
  film?: string;
  person?: string;
  won: boolean;
}

export interface HistoryBook {
  films: FilmRecord[];
  awards: AwardRecord[];
}

// ─── Weekly logs (compacted after config.history.keepWeeklyYears) ────────────

export interface WeeklyLogEntry {
  date: GameDate;
  kind: 'headline' | 'inbox' | 'hype' | 'event';
  text: string;
  refs?: string[];
}

/** What remains of a year's weekly logs after compaction. */
export interface YearSummary {
  year: number;
  entryCounts: Record<string, number>;
  /** A handful of the most notable headlines, kept for flavor in year-in-review screens. */
  highlights: string[];
}

export interface Chronicle {
  weekly: WeeklyLogEntry[];
  years: YearSummary[];
}
