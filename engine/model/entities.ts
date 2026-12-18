import { z } from 'zod';
import {
  Bonus, CareerCurve, Ext, Gender, GenreBonusMap, HexColor, Id, Money, Rating, Score, Stat, Week, Year,
} from './common';

// ─── People ──────────────────────────────────────────────────────────────────

export const ACTOR_STATS = ['range', 'charisma', 'draw', 'action', 'comedy', 'drama'] as const;
export const ACTOR_HIDDEN = ['consistency', 'ego', 'leakRisk', 'professionalism'] as const;
export type ActorStatKey = (typeof ACTOR_STATS)[number];
export type ActorHiddenKey = (typeof ACTOR_HIDDEN)[number];

export const DIRECTOR_STATS = ['vision', 'craft', 'actorDirection', 'commercial'] as const;
export const DIRECTOR_HIDDEN = ['consistency', 'ego', 'budgetDiscipline', 'professionalism'] as const;
export type DirectorStatKey = (typeof DIRECTOR_STATS)[number];
export type DirectorHiddenKey = (typeof DIRECTOR_HIDDEN)[number];

const statBlock = <K extends string>(keys: readonly K[]) =>
  z.object(Object.fromEntries(keys.map((k) => [k, Stat])) as Record<K, typeof Stat>);

const PersonName = z.object({
  first: z.string().min(1),
  last: z.string().min(1),
  /** Optional billing name, e.g. a mononym. Overrides first + last on posters. */
  billing: z.string().optional(),
});

/**
 * Career shape. `curve` picks a preset from config/balance.json → aging.curves.
 * `peakAge` optionally overrides the preset's peak age for this person.
 * Injuries, scandals and comebacks are NOT stored here. They are permanent
 * stat changes recorded in the save (see engine/model/world.ts → StatChange).
 */
const Career = z.object({
  curve: CareerCurve,
  peakAge: z.number().int().min(10).max(90).optional(),
});

const personBase = {
  id: Id,
  name: PersonName,
  gender: Gender,
  birthYear: Year,
  /** First professional credit. Before this the person is not hireable. */
  debutYear: Year,
  nationality: z.string().min(2).max(3).default('US'),
  /** Path relative to the pack folder, e.g. images/actors/dana_whitlock.png. Missing → placeholder. */
  portrait: z.string().optional(),
  bio: z.string().default(''),
  career: Career,
  /** Asking fee per film at peak, in the pack's currencyYear dollars. */
  salary: z.object({ base: Money }),
  /** Genre comfort zones: genre id → bonus. */
  genres: GenreBonusMap.default({}),
  /** Persona/typecasting tags (wholesome, edgy, glamour, action_hero, tabloid...). Brand fit reads these. */
  tags: z.array(z.string()).default([]),
  ext: Ext,
};

export const Actor = z.object({
  ...personBase,
  stats: statBlock(ACTOR_STATS),
  /** True values. What the player knows is tracked separately in the save. */
  hidden: statBlock(ACTOR_HIDDEN),
});
export type Actor = z.infer<typeof Actor>;

export const Director = z.object({
  ...personBase,
  stats: statBlock(DIRECTOR_STATS),
  hidden: statBlock(DIRECTOR_HIDDEN),
});
export type Director = z.infer<typeof Director>;

// ─── Studios ─────────────────────────────────────────────────────────────────

export const BRAND_AXES = ['familyFriendly', 'prestige', 'edgy', 'blockbuster'] as const;
export type BrandAxis = (typeof BRAND_AXES)[number];

export const Studio = z.object({
  id: Id,
  name: z.string().min(1),
  shortName: z.string().min(1),
  founded: Year,
  tier: z.enum(['major', 'mini_major', 'indie']),
  playable: z.boolean().default(true),
  colors: z.object({ primary: HexColor, secondary: HexColor }),
  logo: z.string().optional(),
  bio: z.string().default(''),
  /** Starting cash in the pack's currencyYear dollars (scaled to the chosen start year). */
  cash: Money,
  prestige: Score,
  distribution: z.object({ domestic: Score, international: Score }),
  /** Brand reputation axes, 0–100 each. */
  brand: z.object(Object.fromEntries(BRAND_AXES.map((k) => [k, Score])) as Record<BrandAxis, typeof Score>),
  genreSpecialties: GenreBonusMap.default({}),
  ext: Ext,
});
export type Studio = z.infer<typeof Studio>;

// ─── Genres ──────────────────────────────────────────────────────────────────

/** Weights over actor stats used to judge how well a cast fits a genre. Should sum to ~1. */
const CastWeights = z.object({
  action: z.number().min(0).max(1).default(0),
  comedy: z.number().min(0).max(1).default(0),
  drama: z.number().min(0).max(1).default(0),
  charisma: z.number().min(0).max(1).default(0),
  range: z.number().min(0).max(1).default(0),
});

export const Genre = z.object({
  id: Id,
  name: z.string().min(1),
  /** Poster/brand color and the default poster font family name. */
  color: HexColor,
  posterFont: z.string().default('serif'),
  /** Relative domestic audience size (1.0 = average). */
  audienceSize: z.number().min(0.1).max(3),
  /** Relative overseas appeal (1.0 = average). */
  internationalAppeal: z.number().min(0.1).max(3),
  /** How much the genre suits families, 0–100. Interacts with ratings and studio brand. */
  familyAppeal: Score,
  /** Critics' baseline lean toward the genre, added to critic scores. */
  criticBias: Bonus,
  /** Box office staying power (1.0 = average multiple of opening). */
  legs: z.number().min(0.3).max(3),
  /** Typical budget in the pack's currencyYear dollars. */
  typicalBudget: Money,
  /** How much the genre lives on money on screen, 0–1. Scales budget effects on quality. */
  spectacle: z.number().min(0).max(1).default(0.3),
  /** How wild box office luck is (1.0 = average). Spectacle is volatile; small dramas are steady. */
  volatility: z.number().min(0.2).max(3).default(1),
  /**
   * How strongly audience reaction multiplies the gross, both ways (0 = normal). Positive: a loved
   * film becomes a phenomenon, a disliked one collapses. Negative: results squeeze toward the middle.
   */
  breakout: z.number().min(-1).max(2).default(0),
  castWeights: CastWeights,
  ext: Ext,
});
export type Genre = z.infer<typeof Genre>;

// ─── Franchises and characters ───────────────────────────────────────────────

export const Franchise = z.object({
  id: Id,
  name: z.string().min(1),
  ownerStudioId: Id,
  genre: Id,
  foundedYear: Year,
  /** Size and devotion of the fan base, 0–100. */
  fanbase: Score,
  description: z.string().default(''),
  ext: Ext,
});
export type Franchise = z.infer<typeof Franchise>;

export const Character = z.object({
  id: Id,
  name: z.string().min(1),
  franchiseId: Id.optional(),
  archetype: z.enum(['hero', 'villain', 'antihero', 'sidekick', 'mentor', 'love_interest', 'comic_relief', 'other']),
  popularity: Score,
  description: z.string().default(''),
  ext: Ext,
});
export type Character = z.infer<typeof Character>;

// ─── Historical films (pre-start-year history) ───────────────────────────────

export const CreditRole = z.enum(['lead', 'supporting', 'cameo', 'voice', 'director']);
export type CreditRole = z.infer<typeof CreditRole>;

export const Credit = z.object({
  personId: Id,
  role: CreditRole,
  characterId: Id.optional(),
});
export type Credit = z.infer<typeof Credit>;

export const Film = z.object({
  id: Id,
  title: z.string().min(1),
  year: Year,
  week: Week.optional(),
  studioId: Id,
  genre: Id,
  rating: Rating,
  /** All money in the film's own release-year dollars. */
  budget: Money,
  opening: Money.optional(),
  gross: z.object({ domestic: Money, international: Money }),
  criticScore: Score,
  audienceScore: Score,
  franchiseId: Id.optional(),
  credits: z.array(Credit).default([]),
  tagline: z.string().optional(),
  ext: Ext,
});
export type Film = z.infer<typeof Film>;

// ─── Critics ─────────────────────────────────────────────────────────────────

const QuoteTiers = z.object({
  rave: z.array(z.string()).default([]),
  positive: z.array(z.string()).default([]),
  mixed: z.array(z.string()).default([]),
  pan: z.array(z.string()).default([]),
});

/**
 * A named critic. Their score for a film starts from its quality and bends with
 * their biases. Quote templates may use {title}, {lead}, {director}, {genre}.
 */
export const Critic = z.object({
  id: Id,
  name: z.string().min(1),
  outlet: z.string().min(1),
  bio: z.string().default(''),
  activeFrom: Year,
  activeUntil: Year.optional(),
  /** Added to every score: negative = harsh, positive = generous. */
  harshness: Bonus,
  /** Weight of this critic in the aggregate critic score. */
  influence: z.number().min(0.1).max(3).default(1),
  genreBias: GenreBonusMap.default({}),
  /**
   * Tastes, in points at full strength:
   *  auteur: director vision above 70 · spectacle: money on screen in spectacle genres ·
   *  starVehicle: lead draw above 70 · boldCasting: inspired against-type turns (half as much against failed ones) ·
   *  family: the genre's family appeal.
   */
  tastes: z.object({
    auteur: Bonus.default(0),
    spectacle: Bonus.default(0),
    starVehicle: Bonus.default(0),
    boldCasting: Bonus.default(0),
    family: Bonus.default(0),
  }).prefault({}),
  /** Personal random swing per review. */
  volatility: z.number().min(0).max(30).default(7),
  /** Signature lines, used before the shared pool in quotes.json. */
  quotes: QuoteTiers.prefault({}),
  ext: Ext,
});
export type Critic = z.infer<typeof Critic>;

// ─── Story beats ─────────────────────────────────────────────────────────────

/**
 * A key story moment the player can book (twist, death, cameo...).
 * Quality effect = quality.base + quality.skill × (director execution − 60) / 40, ± quality.sd:
 * a twist lands with a good director and falls flat with a weak one.
 */
export const StoryBeat = z.object({
  id: Id,
  name: z.string().min(1),
  category: z.enum(['twist', 'death', 'cameo', 'villain', 'post_credits', 'sequel_setup', 'romance', 'ending', 'other']),
  description: z.string().default(''),
  quality: z.object({ base: z.number(), skill: z.number(), sd: z.number().min(0) }),
  /** Percent change to opening-weekend interest. */
  hype: z.number().default(0),
  /** Audience score points. */
  audience: z.number().default(0),
  /** Percent change to opening interest from franchise fans (sequels only). */
  fanReaction: z.number().default(0),
  /** Value for a future sequel (franchise system, later). */
  sequelSetup: z.number().default(0),
  requiresFranchise: z.boolean().default(false),
  /** Allowed genres; omit for all. */
  genres: z.array(Id).optional(),
  /** Content tags this beat adds (violence, language, sex, drugs), used by ratings in step 8. */
  tags: z.record(z.string(), z.number()).default({}),
  ext: Ext,
});
export type StoryBeat = z.infer<typeof StoryBeat>;
