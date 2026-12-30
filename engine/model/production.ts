import type { CreditRole } from './entities';
import type { GameDate } from './world';

/**
 * A script in development. `quality` is hidden from the player: they judge
 * scripts by coverage notes, the writer's track record and gut feel.
 */
export interface Script {
  id: string;
  title: string;
  genre: string;
  logline: string;
  /** The planned film this is (planned_films.json), when the studio is making one of its own. */
  planId?: string;
  /** Hidden, 1–100. The ceiling a good production can reach (directors can lift it a little). */
  quality: number;
  /** Production scale: 1.0 = typical for the genre, 0.5 = small, 2.0+ = epic. Sets the budget it needs. */
  scope: number;
  /** Share of the money its size would usually need for production. Only a planned film has it: its reported budget pays the people too. */
  needShare?: number;
  /** Its length in minutes, when it is known: a planned film's own. */
  written?: number;
  /** The property it is about: its smaller parts go to people from that world. */
  world?: string;
  /** The running time chosen, when it isn't the usual one (sim/length.ts). */
  length?: FilmLength;
}

export interface FilmLength { minutes: number; usual: number }

export interface CastSlot {
  personId: string;
  role: Exclude<CreditRole, 'director'>;
  characterId?: string;
  /** Which of the script's parts this is (sim/parts.ts). */
  partId?: string;
  /** The character's name, kept for the credits. */
  as?: string;
}

/** Everything the player decided for a film, as the engine sees it. */
/** Choices before the shoot (sim/prep.ts). Anything absent is the usual way. */
export interface Prep { where?: 'location'; effects?: 'real' | 'digital'; rehearse?: true }

export interface FilmPlan {
  script: Script;
  studioId: string;
  directorId: string;
  cast: CastSlot[];
  /** Production budget in the shooting year's dollars (marketing is separate). */
  budget: number;
  /** When shooting happens; stats are read as of this date. */
  shootDate: GameDate;
  /** Choices before the shoot. Absent: the usual way. */
  prep?: Prep;
  /** Hidden match of each person with their part, in quality points (play/portrayal.ts). Absent while the rule is off. */
  match?: Record<string, number>;
}
