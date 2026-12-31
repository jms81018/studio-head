import { z } from 'zod';
import {
  Bonus, CareerCurve, Ext, Gender, GenreBonusMap, HexColor, Id, Money, Rating, Score, Stat, Week, Year, OldYear,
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

/** How someone is called on screen: one name for those who use one. */
export const billedAs = (n: { first: string; last: string; billing?: string | undefined }) => n.billing ?? `${n.first} ${n.last}`.trim();

/**
 * Career shape. `curve` picks a preset from config/balance.json → aging.curves.
 * `peakAge` optionally overrides the preset's peak age for this person.
 * Injuries, scandals and comebacks are NOT stored here. They are permanent
 * stat changes recorded in the save (see engine/model/world.ts → StatChange).
 */
const Career = z.object({
  curve: CareerCurve,
  peakAge: z.number().int().min(10).max(90).optional(),
  /** Age at which they stop taking work. Leave it out and the engine picks one (balance.json retirement). */
  retireAge: z.number().int().min(15).max(100).optional(),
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
  /** Set for someone who comes with particular planned films (their ids): they work on those only and can't be hired for others. */
  attachedTo: z.array(Id).optional(),
  /** When they die, for a pack about real people. From that week they can't be hired; a film finished before then still opens. */
  died: z.object({ year: Year, week: z.number().int().min(1).max(52) }).optional(),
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

// ─── Producers and executives ────────────────────────────────────────────────

/** Somebody who makes films happen or runs a studio (often both, in turn). No stats: they are who you can be, and who the news is about. */
export const Executive = z.object({
  id: Id,
  name: PersonName,
  gender: Gender,
  birthYear: Year,
  /** First year in the business. */
  debutYear: Year,
  /** Last year in it. Leave it out for someone who never stops. */
  retireYear: Year.optional(),
  nationality: z.string().min(2).max(3).default('US'),
  portrait: z.string().optional(),
  bio: z.string().default(''),
  roles: z.array(z.enum(['producer', 'executive'])).min(1),
  jobs: z.array(z.object({ studioId: Id, title: z.string().min(1), from: Year, to: Year.optional() })).default([]),
  /** What they are known for: genre id → how much. Words only; nothing is calculated from it. */
  genres: GenreBonusMap.default({}),
  ext: Ext,
});
export type Executive = z.infer<typeof Executive>;

// ─── Networks ────────────────────────────────────────────────────────────────

/** Somebody who buys shows (docs/proposals/television.md). `kind` picks its order size, prices and rules in balance.json tv.kinds. */
export const Network = z.object({
  id: Id,
  name: z.string().min(1),
  shortName: z.string().optional(),
  kind: z.enum(['broadcast', 'cable', 'premium', 'streaming']),
  from: Year,
  to: Year.optional(),
  /** How many homes it reaches, against others of its kind (70 = usual). */
  reach: Score,
  /** Genres it wants, or doesn't. */
  tastes: GenreBonusMap.default({}),
  /** How long it stands by a weak show. */
  patience: Score,
  bio: z.string().default(''),
  ext: Ext,
});
export type Network = z.infer<typeof Network>;

/** A film festival (docs/proposals/release.md): once a year, with a taste of its own. */
export const Festival = z.object({
  id: Id,
  name: z.string().min(1),
  shortName: z.string().optional(),
  /** The week of the year it is held. */
  week: Week,
  from: Year.optional(),
  to: Year.optional(),
  /** Genres it likes, or doesn't. */
  tastes: GenreBonusMap.default({}),
  /** About the reviews a film needs to be picked. */
  standard: Score,
  /** What the top prize is called. */
  prize: z.string().min(1),
  bio: z.string().default(''),
  ext: Ext,
});
export type Festival = z.infer<typeof Festival>;

export const CreditRole = z.enum(['lead', 'co_lead', 'supporting', 'ensemble', 'cameo', 'voice', 'director']);
export type CreditRole = z.infer<typeof CreditRole>;

/** One prize a body gives (docs/proposals/awards.md). `genre` limits it to one genre; `least`: not given with fewer to choose from. */
export const AwardCategory = z.object({
  id: z.string().regex(/^[a-z0-9_]+$/),
  name: z.string().min(1),
  for: z.enum(['picture', 'director', 'lead', 'supporting', 'newcomer', 'script', 'popular']),
  gender: Gender.optional(),
  genre: Id.optional(),
  least: z.number().int().min(1).default(1),
  from: Year.optional(),
  to: Year.optional(),
});
export type AwardCategory = z.infer<typeof AwardCategory>;

/** A body that gives awards once a year for the films of the 52 weeks up to `closes`. */
export const AwardBody = z.object({
  id: Id,
  name: z.string().min(1),
  shortName: z.string().optional(),
  /** What a winner takes home: "the Lantern". */
  trophy: z.string().min(1),
  from: Year.optional(),
  to: Year.optional(),
  /** The last week of the year it votes on. */
  closes: Week.default(52),
  /** The week winners are named: in the same year when it is after `closes`, else the next. */
  week: Week,
  /** The week nominees are named. Left out: no nominees and no ceremony, only winners. */
  nominations: Week.optional(),
  nominees: z.number().int().min(2).max(10).default(5),
  /** Years before a game began are worked out by the voting rule. False leaves them empty. */
  past: z.boolean().default(true),
  tastes: GenreBonusMap.default({}),
  /** How this body votes, in points on the critics' 0 to 100 scale. */
  weights: z.object({
    /** 0 = critics only, 1 = audiences only. */
    audience: z.number().min(0).max(1).default(0.1),
    /** For a film ten times as big as the year's typical one. */
    scale: z.number().min(0).max(20).default(0),
    /** For films from October on. */
    late: z.number().min(0).max(20).default(0),
    /** Per earlier nomination that didn't win, up to owedMax. */
    owed: z.number().min(0).max(10).default(0),
    owedMax: z.number().min(0).max(20).default(0),
    /** Taken from somebody who won lately. */
    recentWin: z.number().min(0).max(20).default(0),
    /** Points off a studio's films for each award it won here lately (last year in full, fading over three years), up to sweptMax. */
    swept: z.number().min(0).max(20).default(0),
    sweptMax: z.number().min(0).max(40).default(0),
    /** Luck in who is noticed at all, and how far the race can swing after that. */
    luck: z.number().min(0).max(20).default(3),
    swing: z.number().min(0).max(20).default(3),
  }).prefault({}),
  categories: z.array(AwardCategory).min(1),
  bio: z.string().default(''),
  ext: Ext,
});
export type AwardBody = z.infer<typeof AwardBody>;

/** One nomination from before the game began, for a pack that knows them (real years in a real universe). They replace the worked-out past. */
export const PastAward = z.object({
  id: Id,
  awardId: Id,
  category: z.string().min(1),
  /** The year of the films, not of the ceremony. */
  year: Year,
  won: z.boolean().default(false),
  filmId: Id.optional(),
  personId: Id.optional(),
  /** Names, for a film or a person the pack doesn't have. */
  film: z.string().optional(),
  person: z.string().optional(),
  ext: Ext,
});
export type PastAward = z.infer<typeof PastAward>;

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
  /** The studio's logo (image path in the pack). */
  logo: z.string().optional(),
  /** Logos by date, for a studio that has changed its look: each is used from its year (and month) until the next. Before the first, `logo` or the first. */
  logos: z.array(z.object({ from: Year, month: z.number().int().min(1).max(12).default(1), image: z.string() })).optional(),
  bio: z.string().default(''),
  /** Starting cash in the pack's currencyYear dollars (scaled to the chosen start year). */
  cash: Money,
  prestige: Score,
  distribution: z.object({ domestic: Score, international: Score }),
  /** Brand reputation axes, 0–100 each. */
  brand: z.object(Object.fromEntries(BRAND_AXES.map((k) => [k, Score])) as Record<BrandAxis, typeof Score>),
  genreSpecialties: GenreBonusMap.default({}),
  /** Which scripts reach this studio: genre weights (default: genreSpecialties) and whether only those arrive. */
  scriptFocus: z.object({ genres: z.record(z.string(), z.number().min(0)).default({}), hard: z.boolean().default(false) }).optional(),
  /** The default submissions setting for a player running this studio (a universe mod might start with 'off'). */
  submissions: z.enum(['on', 'focus', 'off']).optional(),
  /**
   * Set for a company that makes films another studio releases. With `owns`, its films are its own. Without, it is a financing
   * partner: its films stay with the releasing studio, which names it, and it releases nothing itself unless you play it.
   */
  producer: z.object({ releasedBy: Id.optional(), owns: z.boolean().default(false) }).optional(),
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

// ─── Content and ratings (step 8b) ──────────────────────────────────────────

export const CONTENT_TAGS = ['violence', 'language', 'sex', 'drugs'] as const;
export type ContentTag = (typeof CONTENT_TAGS)[number];
const Level = z.number().int().min(0).max(3);
/** Content levels 0–3 per tag (names per level are in balance.json → ratings.levels). */
export const ContentLevels = z.object({
  violence: Level.default(0), language: Level.default(0), sex: Level.default(0), drugs: Level.default(0),
});
export type ContentLevels = z.infer<typeof ContentLevels>;

/**
 * One rating and what it allows (rating_rules.json). A film gets the lowest-order rating available
 * that year whose limits hold all of its content. Effects are always measured against the rating the
 * genre's usual content gets, so the usual rating changes nothing.
 */
export const RatingRule = z.object({
  id: Id,
  rating: Rating,
  /** Lower is milder. Two rules may share an order (an era's version of the same rating). */
  order: z.number().int().min(0),
  from: Year.optional(),
  until: Year.optional(),
  max: ContentLevels,
  /** Share of the under-17 audience that can still buy a ticket. */
  youth: z.number().min(0).max(1),
  /** Share of screens that will play it. */
  screens: z.number().min(0).max(1).default(1),
  /** How family-friendly / edgy the rating reads, for studio brand fit. */
  family: z.number().min(-1).max(1),
  edge: z.number().min(-1).max(2),
  /** Merchandise potential multiplier (stored on results for version 2's merch system). */
  merch: z.number().min(0).max(1),
  text: z.string().optional(),
  ext: Ext,
});
export type RatingRule = z.infer<typeof RatingRule>;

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
  /** The genre's usual content (step 8b). Its rating is the genre's usual rating, the neutral point. */
  content: ContentLevels.prefault({}),
  /** What its films usually run, in minutes, by year. Left out: length.usual in the balance file. */
  minutes: z.record(z.string(), z.number().min(40).max(300)).optional(),
  /** What genre fans expect at least; each level short costs audience score (ratings.fanPenalty). */
  fanContent: z.object({ violence: Level, language: Level, sex: Level, drugs: Level }).partial().default({}),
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
  /** The source material this series is based on (an "original" property for studio-made series). */
  propertyId: Id.optional(),
  universeId: Id.optional(),
  description: z.string().default(''),
  ext: Ext,
});
export type Franchise = z.infer<typeof Franchise>;

export const CHARACTER_STATUS = ['alive', 'dead', 'missing', 'imprisoned', 'unknown'] as const;
export const RELATIONSHIP_KINDS = ['ally', 'enemy', 'romance', 'family', 'mentor', 'rival'] as const;

export const Character = z.object({
  id: Id,
  name: z.string().min(1),
  franchiseId: Id.optional(),
  /** Source material the character comes from. Characters outlive the actors who play them. */
  propertyId: Id.optional(),
  archetype: z.enum(['hero', 'villain', 'antihero', 'sidekick', 'mentor', 'love_interest', 'comic_relief', 'other']),
  popularity: Score,
  gender: z.enum(['male', 'female']).optional(),
  /** Canonical traits fans expect (casting fit, version 1.1): e.g. "brooding", "wisecracking", "action". */
  traits: z.array(z.string()).default([]),
  /** The character's apparent age; actors far outside it fit worse (version 1.1). */
  playingAge: z.object({ min: z.number().int().min(0).max(120), max: z.number().int().min(0).max(120) }).optional(),
  /** Actors fans have long wanted in the part (fan casting). Left out: the game finds them. */
  fanCasts: z.array(Id).optional(),
  firstAppearance: OldYear.optional(),
  /** Who played them in films before the start, for people the pack doesn't have. */
  playedBy: z.array(z.object({ filmId: Id, name: z.string().min(1), role: CreditRole.optional() })).default([]),
  /** What came into the character when: name, look, powers, companions. Each becomes free on its own date. */
  versions: z.array(z.object({ name: z.string().min(1), year: Year, /** The exact year it is free, when the usual rule is wrong. */ publicFrom: Year.optional() })).default([]),
  /** State at the start of the database; play changes it in the save (version 1.1). */
  startState: z.object({
    status: z.enum(CHARACTER_STATUS).default('alive'),
    relationships: z.array(z.object({
      characterId: Id,
      kind: z.enum(RELATIONSHIP_KINDS),
      strength: Score.default(50),
    })).default([]),
  }).prefault({}),
  description: z.string().default(''),
  ext: Ext,
});
export type Character = z.infer<typeof Character>;

// ─── Source material: rights holders, properties, arcs, universes ────────────
// Data groundwork (step 7). No game rule reads these yet; version 1.1 adds rights deals,
// fidelity and character state. Design: docs/proposals/universes.md.

export const RightsHolder = z.object({
  id: Id,
  name: z.string().min(1),
  kind: z.enum(['publisher', 'author', 'estate', 'game_company', 'studio', 'life_rights', 'public_domain']),
  founded: Year.optional(),
  /** protective: cares about fidelity · mercenary: cares about money · hands_off · collaborative: rewards good fidelity records. */
  temperament: z.enum(['protective', 'mercenary', 'hands_off', 'collaborative']).default('mercenary'),
  /** How hard the holder pushes back on changes, 0–100. */
  fidelityDemand: Score.default(50),
  /** The studio that is the same company: its people see these characters as their own, not as licensed. */
  studioId: Id.optional(),
  description: z.string().default(''),
  ext: Ext,
});
export type RightsHolder = z.infer<typeof RightsHolder>;

export const PROPERTY_KINDS = ['comic_series', 'novel', 'novel_series', 'game', 'true_story', 'play', 'film', 'tv_series', 'toy_line', 'original'] as const;

/** One thing fans hold sacred. Changing it in an adaptation costs fan goodwill (version 1.1). */
export const IconicElement = z.object({
  id: z.string().regex(/^[a-z0-9_]+$/, 'lowercase letters, digits and underscores'),
  label: z.string().min(1),
  sacredness: Score,
  /** What kind of change this element invites, for the fidelity menu. */
  kind: z.enum(['origin', 'ending', 'character', 'trait', 'tone', 'setting', 'item', 'other']).default('other'),
});
export type IconicElement = z.infer<typeof IconicElement>;

/** A studio's rights at the start of the database (e.g. a rival's license that lapses in 1987). */
export const StartingRights = z.object({
  studioId: Id,
  kind: z.enum(['option', 'license', 'owned']),
  from: Year,
  /** Last year the rights hold, unless used; omit for permanent ownership. */
  until: Year.optional(),
  /** Rights revert if no film is released for this many years. */
  useItOrLoseItYears: z.number().int().min(1).max(50).optional(),
});

export const Property = z.object({
  id: Id,
  name: z.string().min(1),
  kind: z.enum(PROPERTY_KINDS),
  /** A rights holder, or a studio for its own originals. */
  holderId: Id,
  firstYear: OldYear,
  /** The exact year it becomes public domain, when the usual rule (balance.json, rights.publicDomain) is wrong. */
  publicFrom: Year.optional(),
  /** Popularity over time: year → 0–100, interpolated between years. */
  popularity: z.record(z.string().regex(/^\d{4}$/, 'a four-digit year'), Score).default({}),
  /** Fans: how many (size) and how much they care (intensity). */
  fanbase: z.object({ size: Score, intensity: Score }),
  /** How well the general public knows the name. */
  awareness: Score,
  /** What critics think of the source. */
  prestige: Score.default(50),
  /** How good the underlying story is. Hidden, like script quality. */
  sourceQuality: Score.default(50),
  genres: GenreBonusMap.default({}),
  characters: z.array(Id).default([]),
  /** Others in its world, by name: they fill the smaller parts of a script about it. */
  people: z.array(z.object({ name: z.string().min(1), gender: z.enum(['male', 'female']).optional(), ages: z.object({ min: z.number().int(), max: z.number().int() }).optional(), villain: z.literal(true).optional() })).default([]),
  arcs: z.array(Id).default([]),
  /** Sacred elements, most sacred first is not required: the UI sorts and shows the top few. */
  iconic: z.array(IconicElement).default([]),
  continuityStrictness: Score.default(50),
  /** For remakes: the film being remade. */
  sourceFilmId: Id.optional(),
  startingRights: z.array(StartingRights).default([]),
  description: z.string().default(''),
  ext: Ext,
});
export type Property = z.infer<typeof Property>;

/** Who may use a property, beyond its starting film rights: by medium, for some characters only, or as a distributor (rights.json). */
export const RightsGrant = z.object({
  id: Id,
  propertyId: Id,
  /** Only these characters. Empty: everything in the property. */
  characters: z.array(Id).default([]),
  studioId: Id,
  media: z.array(z.enum(['film', 'television', 'animation', 'games', 'merchandise'])).min(1).default(['film']),
  kind: z.enum(['owned', 'license', 'option', 'shared', 'distribution']).default('license'),
  from: Year,
  /** The last year it holds. Left out: until something ends it. */
  until: Year.optional(),
  /** Goes back to the owner if no film starts shooting for this many years. */
  useItOrLoseItYears: z.number().int().min(1).max(50).optional(),
  /** False: the owner still licenses the work to others. */
  exclusive: z.boolean().default(true),
  /** Where the entry comes from. */
  source: z.string().optional(),
  confidence: z.enum(['sourced', 'unclear']).default('sourced'),
  ext: Ext,
});
export type RightsGrant = z.infer<typeof RightsGrant>;

export const Arc = z.object({
  id: Id,
  name: z.string().min(1),
  propertyId: Id,
  characters: z.array(Id).default([]),
  /** Story beats the arc supplies when adapted. */
  beats: z.array(Id).default([]),
  fanDemand: Score.default(50),
  scale: z.enum(['one_film', 'two_parter', 'event']).default('one_film'),
  description: z.string().default(''),
  ext: Ext,
});
export type Arc = z.infer<typeof Arc>;

/** A fact in a universe's canon: "Kessler · status · dead", established by a film or by the source. */
export const CanonFact = z.object({
  subject: Id,
  property: z.string().min(1),
  value: z.union([z.string(), z.number(), z.boolean()]),
  /** The film that established it (omit for source canon). */
  filmId: Id.optional(),
  continuity: z.string().default('main'),
});
export type CanonFact = z.infer<typeof CanonFact>;

export const Universe = z.object({
  id: Id,
  name: z.string().min(1),
  /** A studio or a rights holder. */
  ownerId: Id,
  properties: z.array(Id).default([]),
  franchises: z.array(Id).default([]),
  continuityStrictness: Score.default(50),
  continuities: z.array(z.object({
    id: z.string().regex(/^[a-z0-9_]+$/),
    name: z.string().min(1),
    startYear: Year.optional(),
  })).default([{ id: 'main', name: 'Main continuity' }]),
  facts: z.array(CanonFact).default([]),
  description: z.string().default(''),
  ext: Ext,
});
export type Universe = z.infer<typeof Universe>;

// ─── Character types (who scripts are about) ────────────────────────────────

/** A kind of character original scripts can have, e.g. "Burned-out detective". Names come from the pattern list. */
export const CharacterType = z.object({
  id: Id,
  name: z.string().min(1),
  /** Genres it belongs to; empty = any. */
  genres: z.array(Id).default([]),
  /** "villain" when they stand against the lead. */
  side: z.enum(['villain']).optional(),
  /** Tiers it can fill (voice leads use "lead"). */
  roles: z.array(z.enum(['lead', 'co_lead', 'supporting', 'ensemble', 'cameo'])).min(1),
  gender: z.enum(['male', 'female', 'any']).default('any'),
  /** Playing age. */
  age: z.object({ min: z.number().int().min(0).max(120), max: z.number().int().min(0).max(120) }).refine((a) => a.min <= a.max, 'age: min must not be above max'),
  traits: z.array(z.string()).default([]),
  /** Actor tags that suit the part ("tough", "clown"); empty = anyone. */
  suits: z.array(z.string()).default([]),
  /** Name patterns: {first} and {last} come from names.json. */
  names: z.array(z.string().min(1)).default(['{first} {last}']),
  ext: Ext,
});
export type CharacterType = z.infer<typeof CharacterType>;

// ─── Historical films (pre-start-year history) ───────────────────────────────


export const Credit = z.object({
  personId: Id,
  role: CreditRole,
  characterId: Id.optional(),
  /** The character's name, when it isn't one from the characters file. */
  as: z.string().optional(),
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
  /** Running time in minutes. Left out: the genre's usual, for show; nothing in a replacement universe. */
  minutes: z.number().int().min(20).max(600).optional(),
  franchiseId: Id.optional(),
  credits: z.array(Credit).default([]),
  /** Who produced it (executives.json ids). */
  producers: z.array(Id).optional(),
  tagline: z.string().optional(),
  // Universe node data (step 7 groundwork; read from version 1.1).
  /** film now; series seasons and specials arrive with TV (version 3). */
  kind: z.enum(['film', 'series_season', 'special', 'short']).default('film'),
  propertyId: Id.optional(),
  universeId: Id.optional(),
  continuity: z.string().optional(),
  /** In-universe time: a year or a label such as "before the war". */
  timeline: z.union([z.number(), z.string()]).optional(),
  arcIds: z.array(Id).default([]),
  links: z.array(z.object({
    kind: z.enum(['sequel_of', 'prequel_of', 'spinoff_of', 'remake_of', 'reboot_of', 'crossover_of']),
    filmId: Id,
  })).default([]),
  setups: z.array(z.object({
    id: z.string().regex(/^[a-z0-9_]+$/),
    kind: z.enum(['post_credits', 'sequel_setup', 'cameo', 'villain_tease', 'mystery']),
    /** What it points to: a character, arc, property or franchise. */
    target: Id.optional(),
    strength: Score.default(50),
    note: z.string().default(''),
  })).default([]),
  /** Setups this film pays off, as "<film id>#<setup id>". */
  paysOff: z.array(z.string().regex(/^.+#[a-z0-9_]+$/)).default([]),
  facts: z.array(CanonFact.omit({ filmId: true })).default([]),
  /** Set by the loader from an art pack. */
  poster: z.string().optional(),
  ext: Ext,
});
export type Film = z.infer<typeof Film>;

// ─── Planned films (a universe's own upcoming releases) ──────────────────────

/** Somebody on a planned film. People who aren't in the pack's people files are named here and belong to this film only. */
export const PlannedCredit = z.object({
  personId: Id.optional(), name: z.string().min(1), role: CreditRole,
  /** For someone who isn't in the people files, when known. */
  gender: Gender.optional(), birthYear: Year.optional(),
  /** Who they play, from the characters file. */
  characterId: Id.optional(),
});
export type PlannedCredit = z.infer<typeof PlannedCredit>;

/**
 * A film a studio is due to release after the game opens. It says what is planned, never how it turns out:
 * quality, reviews and grosses are rolled in every save.
 */
export const PlannedFilm = z.object({
  id: Id,
  title: z.string().min(1),
  studioId: Id,
  year: Year,
  week: Week,
  genre: Id,
  /** Left out: the genre's usual rating that year. */
  rating: Rating.optional(),
  /** In the film's own release-year dollars. Left out: rolled as for an invented film. */
  budget: Money.optional(),
  /** Running time in minutes. Left out: the genre's usual. */
  minutes: z.number().int().min(20).max(600).optional(),
  series: z.string().optional(),
  /** The work it is made from (properties.json). Whoever else gets the film rights stops it, if it hasn't started shooting. */
  propertyId: Id.optional(),
  /** Companies that made it with the releasing studio: studio ids, or names of companies that aren't in the game. */
  partners: z.array(z.string()).default([]),
  /** Billing order, director included. */
  credits: z.array(PlannedCredit).default([]),
  /** Set by the loader from an art pack. */
  poster: z.string().optional(),
  ext: Ext,
});
export type PlannedFilm = z.infer<typeof PlannedFilm>;

/**
 * A television show (shows.json): on the air when the game opens, or due to start later. Like a planned film it never says
 * how it turns out: quality, viewers and renewals are rolled in every save.
 */
export const TvShow = z.object({
  id: Id,
  title: z.string().min(1),
  networkId: Id,
  /** Who makes it. Left out: a company outside the studios list. */
  studioId: Id.optional(),
  genre: Id,
  minutes: z.union([z.literal(30), z.literal(60)]).default(60),
  premise: z.string().default(''),
  /** Its first episode. */
  year: Year,
  week: Week.default(38),
  /** Seasons finished or running before the game opens. Left out: one a year since it began. */
  seasons: z.number().int().min(0).optional(),
  /** Millions watching just before the game opens. Left out: rolled. */
  viewers: z.number().positive().optional(),
  /** The leads, first one first. */
  cast: z.array(z.object({ personId: Id.optional(), name: z.string().min(1) })).default([]),
  ext: Ext,
});
export type TvShow = z.infer<typeof TvShow>;

// ─── What If (docs/proposals/what-if.md) ─────────────────────────────────────

/** One decision that goes differently. Used by scenarios, rivals and the log alike. */
export const WhatIfChange = z.discriminatedUnion('do', [
  /** Someone else plays the part: the first credit with that role, or the one held by `replaces` (a person id or a name). */
  z.object({ do: z.literal('cast'), film: Id, part: CreditRole.exclude(['director']).default('lead'), replaces: z.string().optional(), person: Id }).strict(),
  /** Someone else directs. */
  z.object({ do: z.literal('crew'), film: Id, job: z.literal('director').default('director'), person: Id }).strict(),
  /** Cancel it, move it (year, week), hand it to another studio, or make a film that was only an idea (film_ideas.json). */
  z.object({ do: z.literal('project'), film: Id, to: z.enum(['cancel', 'move', 'studio', 'make']), year: Year.optional(), week: Week.optional(), studio: Id.optional() }).strict(),
  /** A property belongs to someone else: a studio or a rights holder. Licenses others have run on. */
  z.object({ do: z.literal('owner'), property: Id, to: Id }).strict(),
]);
export type WhatIfChange = z.infer<typeof WhatIfChange>;

/** A different starting point, picked at New Game. Several can be combined unless they clash. */
export const Scenario = z.object({
  id: Id,
  name: z.string().min(1),
  about: z.string().default(''),
  /** The start year it is written for. Left out: the universe's first. */
  startYear: Year.optional(),
  changes: z.array(WhatIfChange).min(1),
  ext: Ext,
});
export type Scenario = z.infer<typeof Scenario>;

// ─── Critics ─────────────────────────────────────────────────────────────────

const QuoteTiers = z.object({
  rave: z.array(z.string()).default([]),
  positive: z.array(z.string()).default([]),
  mixed: z.array(z.string()).default([]),
  pan: z.array(z.string()).default([]),
});

/**
 * A gossip source for the trade paper's column. Reliability is the chance a rumor they run is true;
 * the player never sees it, only the source's track record. It drifts slowly unless `fixed`.
 * Leanings tilt rumors about a studio's films: +1 talks them up, -1 runs them down.
 */
/** A goal the board can set for a year (board goals). Targets by studio tier; money in 1985 dollars. */
export const BoardGoalTemplate = z.object({
  id: Id,
  kind: z.enum(['profit', 'cash', 'slate', 'hit', 'prestige', 'genre_profit', 'genre_hit', 'rival', 'award']),
  /** money (profit, cash), output (slate, hit, prestige) or brand (genre goals, rival). One of each is proposed first. */
  group: z.enum(['money', 'output', 'brand']),
  weight: z.number().min(0).max(30),
  target: z.object({ indie: z.number(), mini_major: z.number(), major: z.number() }),
  /** Only proposed to studios whose brand scores at least 60 on this axis. */
  brand: z.enum(['familyFriendly', 'prestige', 'edgy', 'blockbuster']).optional(),
  /** Genre goals: which genres count. */
  genres: z.array(z.string()).default([]),
  /** The board's words. {target} is filled in; {rival} for rival goals; {genres} for genre goals. */
  text: z.string().min(1),
  ext: Ext,
});
export type BoardGoalTemplate = z.infer<typeof BoardGoalTemplate>;

/**
 * A record people or studios can hold (people_records.json). The measures are fixed; which ones a universe
 * keeps, what they are called and which credits count are data, so packs can add their own.
 */
export const PeopleRecord = z.object({
  id: Id,
  label: z.string().min(1),
  /** How the papers put it: "weekend record", "one-film pay record". */
  short: z.string().min(1),
  /** Who can hold it. */
  holder: z.enum(['actor', 'director', 'producer', 'studio']),
  /**
   * weekend: all their films' grosses in one weekend, at home. career / year: worldwide gross of finished runs, for good
   * or by release year. fee / fee_year: what they were paid for one film, or for a year's films. films_year: films
   * released in a year. streak: hits in a row.
   */
  measure: z.enum(['weekend', 'career', 'year', 'fee', 'fee_year', 'films_year', 'streak']),
  /** Which credits count (actors only). */
  roles: z.array(CreditRole).default(['lead', 'co_lead', 'voice', 'supporting']),
  /** streak: a hit grosses at least this many times its budget worldwide. */
  hitAt: z.number().positive().default(2.5),
  /** Being this close to the record (a share of it) is worth a line in the paper. */
  nearShare: z.number().min(0.5).max(0.999).default(0.93),
  order: z.number().default(100),
  ext: Ext,
});
export type PeopleRecord = z.infer<typeof PeopleRecord>;

export const GossipSource = z.object({
  id: Id,
  name: z.string().min(1),
  outlet: z.string().min(1),
  bio: z.string().default(''),
  activeFrom: Year,
  activeUntil: Year.optional(),
  reliability: Score,
  fixed: z.boolean().default(false),
  beats: z.array(z.enum(['sets', 'rivals', 'casting', 'behaviour', 'dates'])).min(1),
  leanings: z.record(z.string(), z.number().int().min(-1).max(1)).default({}),
  /** How they open an item, in their voice ("Lindqvist hears that"). One is picked per rumor. */
  intros: z.array(z.string()).default([]),
  ext: Ext,
});
export type GossipSource = z.infer<typeof GossipSource>;

/**
 * A talent agent, who writes in with clients (agents.json). Clients are shared out among the agents working that
 * year; `clients` pins people to this one.
 */
export const Agent = z.object({
  id: Id,
  name: z.string().min(1),
  agency: z.string().min(1),
  bio: z.string().default(''),
  activeFrom: Year,
  activeUntil: Year.optional(),
  /** How often what they say about a client's temperament is true, in percent. */
  honesty: Score,
  /** The kind of letter they like to send: twice as likely as from anyone else. */
  pushes: z.enum(['client', 'part', 'newcomer', 'package', 'script']).optional(),
  clients: z.array(Id).default([]),
  /** How they open a letter, in their voice. One is picked per letter. */
  intros: z.array(z.string()).default([]),
  ext: Ext,
});
export type Agent = z.infer<typeof Agent>;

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
  /** Story moments this critic has a weakness for, or is sick of. Left out: a handful of each, by temperament. */
  loves: z.array(Id).optional(),
  hates: z.array(Id).optional(),
  /** Personal random swing per review. */
  volatility: z.number().min(0).max(30).default(7),
  /** Signature lines, used before the shared pool in quotes.json. */
  quotes: QuoteTiers.prefault({}),
  /** Score points by rating (step 8b); applied relative to the genre's usual rating. */
  ratingBias: z.partialRecord(Rating, z.number()).default({}),
  ext: Ext,
});
export type Critic = z.infer<typeof Critic>;

// ─── Story beats ─────────────────────────────────────────────────────────────

/** The six parts of a film, in order. */
export const StorySegment = z.enum(['opening', 'middle', 'setpiece', 'climax', 'ending', 'credits']);
export type StorySegment = z.infer<typeof StorySegment>;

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
  quality: z.object({ base: z.number(), skill: z.number(), sd: z.number().min(0) }).default({ base: 0, skill: 0, sd: 0 }),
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
  // ── Story booking (docs/proposals/story.md) ──
  /** Heading it is listed under on the Story step. */
  group: z.string().default('Any genre'),
  /** Parts of the film it can fill. */
  segments: z.array(StorySegment).min(1).default(['middle']),
  /** Genres it is at home in; empty = any. Elsewhere it is allowed, and a gamble. */
  home: z.array(Id).default([]),
  /** Kinds of story it is at home in, whatever the genre ("heist"). */
  kinds: z.array(z.string()).default([]),
  /** The people it needs: one letter each, used in `ways`. */
  roles: z.array(z.object({
    key: z.string().regex(/^[a-z]$/, 'role key must be one letter'),
    want: z.enum(['hero', 'villain', 'other', 'support', 'cameo']).optional(),
    /** Grown-up characters only. Every romance uses it. */
    adult: z.boolean().default(false),
  })).default([]),
  /** How it can go, as sentences: "{a} dies saving {b}". A way needs only the people it names. */
  ways: z.array(z.string().min(1)).default([]),
  /** Roles who are dead afterwards, and roles who may be dead already (they come back). */
  dies: z.array(z.string()).default([]),
  returns: z.array(z.string()).default([]),
  /** What it leaves between two of its people, for the films that follow. */
  leaves: z.object({ kind: z.enum([...RELATIONSHIP_KINDS, 'parted']), of: z.tuple([z.string(), z.string()]) }).optional(),
  /** Tells the audience there is more to come: they expect it. */
  promise: z.boolean().default(false),
  /** Never drawn by a script, a quick fill or a director: only chosen by hand. */
  byHand: z.boolean().default(false),
  /** Moments that don't belong in the same film. Allowed, but no draft or quick fill mixes them. */
  fights: z.array(Id).default([]),
  /** Moments that set it up: it lands better with one of them earlier, worse with none. */
  needs: z.array(Id).default([]),
  /** 1 = safe hands can do it; 2 or 3 = swings harder both ways, and asks more of the director. */
  risk: z.number().min(0.5).max(3).default(1),
  /** What it asks of its first person. */
  skill: z.enum(['range', 'charisma', 'action', 'comedy', 'drama']).optional(),
  /** Quick-fill styles that favour it. */
  styles: z.array(z.enum(['crowd', 'critics', 'shock', 'series'])).default([]),
  /** Told, but worth nothing yet: it never counts as one of the film's scored beats. */
  storyOnly: z.boolean().default(false),
  ext: Ext,
});
export type StoryBeat = z.infer<typeof StoryBeat>;

/** Moments that make (or spoil) each other. Learned by trying them, unless `known`. */
export const StoryCombo = z.object({
  id: Id,
  name: z.string().min(1),
  beats: z.array(Id).min(2).max(4),
  /** Quality points when all of them are in the film; negative for a clash. */
  points: z.number().min(-6).max(6),
  known: z.boolean().default(false),
  /** What people said, for the results and the reviews. */
  line: z.string().default(''),
  ext: Ext,
});
export type StoryCombo = z.infer<typeof StoryCombo>;

/** A kind of story a script can be, across genres: "Heist". A script whose title or logline has one of its words is that kind. */
export const StoryKind = z.object({
  id: Id,
  name: z.string().min(1),
  /** What story_beats.json calls it in `kinds`. */
  key: z.string().min(1),
  genres: z.array(Id).min(1),
  words: z.array(z.string()).default([]),
  ext: Ext,
});
export type StoryKind = z.infer<typeof StoryKind>;
