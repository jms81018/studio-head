import { z } from 'zod';
import rawBalance from '../config/balance.json';
import { ScarceStars } from './model/pack';

/** What one choice before the shoot does (sim/prep.ts). */
const PrepPart = z.partialRecord(z.enum(['cost', 'feeCost', 'pre', 'shoot', 'quality', 'critics', 'audience', 'legacy', 'late', 'over', 'steadier', 'gamble']), z.number());

const CurvePreset = z.object({
  peakAge: z.number().min(10).max(90),
  plateauYears: z.number().min(0).max(40),
  riseStart: z.number().min(0.1).max(1),
  declineMultiplier: z.number().min(0).max(5),
});

const StatClass = z.enum(['physical', 'persona', 'fame', 'craft']);
export type StatClass = z.infer<typeof StatClass>;

const PriceIndex = z.object({
  keyframes: z.record(z.string().regex(/^\d{4}$/), z.number().positive()),
  tailRate: z.number().min(0).max(0.5),
});

const BotSkillConfig = z.object({
  pitchesSeen: z.number().int().min(1), maxShareOfCash: z.number().min(0.05).max(1), passBelowGrade: z.string(), budget: z.number().positive(), marketing: z.number().min(0),
  beats: z.number().int().min(0), releaseChoices: z.number().int().min(1), drawWeight: z.number(), costWeight: z.number(),
  greenlightFlexWeeks: z.number().int().min(0).max(26).default(0),
});

/** How much a holder minds the fans and the money. */
const Cares = z.object({ fans: z.number(), money: z.number() });
const Rush = z.object({ weeks: z.number().positive().max(1), fee: z.number().min(1), quality: z.number().max(0) });
export const BalanceConfig = z.object({
  aging: z.object({
    curves: z.object({ early_bloomer: CurvePreset, steady: CurvePreset, late_bloomer: CurvePreset }),
    statClass: z.record(z.string(), StatClass),
    declinePerYear: z.record(StatClass, z.number().min(0).max(1)),
    declineStartAge: z.record(StatClass, z.number().min(0).max(100)),
    declineAcceleration: z.number().min(0).max(0.1),
    physicalPeakAgeCap: z.number().min(10).max(90),
    floor: z.number().min(0).max(1),
    fameRise: z.object({ start: z.number().min(0).max(1).nullable(), years: z.number().min(1).max(20), fromDebutYear: z.number().int().optional() }).optional(),
    newcomerRoll: z.object({ enabled: z.boolean(), luck: z.number().min(0).max(5), years: z.number().int().min(1) }).optional(),
    fameLife: z.object({
      enabled: z.boolean(), supportingShare: z.number(), charismaPerSpark: z.number(), sparkWeight: z.number(), star: z.number(), starShare: z.number(), crowding: z.number(), fallen: z.number(),
      comeback: z.number(), breakout: z.number(), breakoutUntil: z.number(), breakoutCeiling: z.number(),
      cool: z.number(), coolFrom: z.number(), coolAge: z.number(), coolPerYear: z.number(), coldSpell: z.number(), coldMin: z.number(), coldMax: z.number(),
      leadsAYear: z.number(), overexposed: z.number(),
    }).optional(),
  }),
  economy: z.object({
    baseYear: z.number().int(),
    ticketPrice: PriceIndex,
    productionCost: PriceIndex,
  }),
  quality: z.object({
    director: z.object({
      weights: z.object({ craft: z.number(), vision: z.number(), actorDirection: z.number() }),
      genreAffinityPoints: z.number(),
      liftShare: z.number().min(0).max(1),
      dragShare: z.number().min(0).max(1),
      inconsistencySd: z.number().min(0),
    }),
    cast: z.object({
      groupWeights: z.object({ lead: z.number(), co_lead: z.number(), voice: z.number(), supporting: z.number(), ensemble: z.number(), cameo: z.number() }),
      genreAffinityPoints: z.number(),
      directorInfluence: z.number().min(0).max(1),
      neutral: z.number().min(0).max(100),
      impactAbove: z.number().min(0),
      impactBelow: z.number().min(0),
      storyGate: z.number().min(1).max(100),
      inconsistencySd: z.number().min(0),
      maxPenalty: z.number().min(0),
      againstType: z.object({
        fitBelow: z.number().min(0).max(100),
        penalty: z.number(),
        sd: z.number().min(0),
        baseChance: z.number().min(0).max(1),
        rangeBonus: z.number(),
        maxChance: z.number().min(0).max(1),
        inspiredLift: z.number(),
      }),
    }),
    budget: z.object({
      underfundPenalty: z.number().min(0),
      spectacleBase: z.number().min(0),
      overfundBonus: z.number().min(0),
      overfundCap: z.number().min(1),
    }),
    noiseSd: z.number().min(0),
    events: z.object({
      magicChance: z.number().min(0).max(1),
      magicBonus: z.number(),
      troubledBaseChance: z.number().min(0).max(1),
      troubledRiskChance: z.number().min(0).max(1),
      troubledPenalty: z.number(),
    }),
  }),
  salary: z.object({
    minFee: z.number().min(0), maxFee: z.number().min(0), drawExponent: z.number().min(0.5), egoPremium: z.number(),
    clampMin: z.number().min(0), clampMax: z.number().min(1),
    skillWeight: z.number().min(0).max(1),
    experienceYears: z.number().min(0), directorExperienceYears: z.number().min(0), unprovenReputation: z.number().min(0).max(100),
    roleShare: z.object({ lead: z.number(), co_lead: z.number(), voice: z.number(), supporting: z.number(), ensemble: z.number(), cameo: z.number() }),
    directorMinFee: z.number().min(0), directorMaxFee: z.number().min(0), directorExponent: z.number().min(0.5),
  }),
  pitch: z.object({
    qualityMean: z.number(), qualitySd: z.number().min(0), qualityMin: z.number(), qualityMax: z.number(),
    scopeSigma: z.number().min(0), scopeMin: z.number().min(0.1), scopeMax: z.number(),
    coverageSd: z.number().min(0),
    grades: z.array(z.tuple([z.number(), z.string()])).min(1),
    priceShare: z.record(z.string(), z.number().min(0)),
    desk: z.object({
      size: z.number().int().min(1).default(4), decentQuality: z.number().default(60),
      decentChance: z.number().min(0).max(1).default(0.85), prestigeShift: z.number().default(4),
    }).prefault({}),
  }),
  beats: z.object({ free: z.number().int().min(0), crowdingPenalty: z.number().min(0) }),
  critics: z.object({
    auteurThreshold: z.number(), starThreshold: z.number(), inspiredBonus: z.number(),
    tiers: z.object({ rave: z.number(), positive: z.number(), mixed: z.number() }),
  }),
  audience: z.object({
    base: z.number(), qualityWeight: z.number(), entertainmentWeight: z.number(),
    entertainmentMix: z.object({ charisma: z.number(), commercial: z.number(), spectacle: z.number() }),
    starWeight: z.number(), inspiredBonus: z.number(), noiseSd: z.number().min(0),
  }),
  boxOffice: z.object({
    marketSize: z.record(z.string().regex(/^\d{4}$/), z.number().positive()),
    baseOpening: z.number().positive(),
    /** Only for universes that ask for it (`"boxOffice": "opening_led"`). Every curve is by year. */
    openingLed: z.object({
      /** The first weekend is this many times bigger, out of the same total; by genre, an exponent on that; and never shorter a run than minLegs openings. */
      frontLoad: z.record(z.string().regex(/^\d{4}$/), z.number().min(0)), genreFront: z.record(z.string(), z.number().min(0)), minLegs: z.number().min(1),
      /** Films above their genre's usual size reach more people: exponent on the size (up to maxSize), less for genres without spectacle. */
      bigFilm: z.record(z.string().regex(/^\d{4}$/), z.number().min(0)), bigFilmFloor: z.number().min(0).max(1), maxSize: z.number().min(1),
      /** How much of our own cast's and director's fees count toward the film's size, as they do in a real film's budget. */
      countFees: z.number().min(0).max(1), usualFees: z.number().min(0),
      /** How much of the usual pull stars and quality keep. */
      starPull: z.record(z.string().regex(/^\d{4}$/), z.number().min(0)), qualityPull: z.record(z.string().regex(/^\d{4}$/), z.number().min(0)),
      /** Genres that grew or shrank. */
      genreTaste: z.record(z.string(), z.record(z.string().regex(/^\d{4}$/), z.number().min(0))),
    }),
    /** What a producing company pays the studio that releases its films, as a share of everything the film earns it. */
    distributorCut: z.number().min(0).max(1),
    season: z.record(z.string().regex(/^\d+$/), z.number().positive()),
    starWeight: z.number(), franchiseWeight: z.number(),
    criticsOpeningWeight: z.number(), criticsLegsWeight: z.number(),
    marketingTypicalShare: z.number().positive(), marketingCurve: z.number().positive(), marketingFloor: z.number().min(0),
    spectacleWeight: z.number(), distributionReference: z.number(), distributionWeight: z.number(), inspiredBuzz: z.number(),
    competitionWeight: z.number().min(0), releasesPerWeek: z.number().positive(), overlap: z.array(z.number().min(0)).min(1),
    luckSigma: z.number().min(0), breakoutWeight: z.number().min(0), breakoutCenter: z.number(),
    legsBase: z.number().positive(), legsAudienceWeight: z.number(), legsSigma: z.number().min(0), legsMin: z.number().positive(), legsMax: z.number().positive(),
    openingWeekendShareOfWeek: z.number().min(0.1).max(1),
    internationalRatio: z.record(z.string().regex(/^\d{4}$/), z.number().min(0)),
    internationalDistributionWeight: z.number(), internationalStarWeight: z.number(), internationalSigma: z.number().min(0),
    studioShareDomestic: z.number().min(0).max(1), studioShareInternational: z.number().min(0).max(1),
    ancillaryShare: z.record(z.string().regex(/^\d{4}$/), z.number().min(0)),
    ancillaryInternationalWeight: z.record(z.string().regex(/^\d{4}$/), z.number().min(0)).optional(),
    backgroundQualityMean: z.number(), backgroundQualitySd: z.number().min(0), backgroundDrawMean: z.number(), backgroundDrawSd: z.number().min(0),
    backgroundCriticMax: z.number().min(1).max(100).default(100),
    /** Rivals release the universe's own planned films (planned_films.json) in the years it covers. New games only. */
    plannedFilms: z.object({
      enabled: z.boolean(),
      /** A lead who isn't in the pack's people files is at most this famous. */
      unknownLeadMax: z.number().min(1).max(100),
      /** Your own studio's planned films (engine/play/own.ts). */
      own: z.object({
        /** Films opening within this many weeks of the start are already made; later ones arrive as projects this far ahead. */
        inheritWeeks: z.number().int().min(0), arriveWeeks: z.number().int().min(1),
        /** Weeks after its own date that an untouched project is dropped. */
        lapseWeeks: z.number().int().min(1),
        /** Made films are taken on until their full cost reaches this share of the starting cash. */
        maxShareOfCash: z.number().min(0).max(1),
        /** Of a made film's cost, the share still to pay from your cash; the rest was paid before you took over. */
        madeShare: z.number().min(0).max(1),
        /** Of a reported budget, at least this much is production rather than fees. */
        minOnScreen: z.number().min(0).max(1),
        /** Weeks a made film sat finished before its opening. */
        slackWeeks: z.number().int().min(0),
        /** Added to the usual script quality, so these films turn out as good on average as when a rival makes them. */
        scriptShift: z.number(),
        /** Films at once: this share of the studio's planned films a year, never below its size's usual limit. */
        capShare: z.number().min(0), capMax: z.number().int().min(1),
      }),
      /** Rivals deciding differently from the plan (engine/play/drift.ts). */
      drift: z.object({
        enabled: z.boolean(),
        moveWeeks: z.tuple([z.number().int().min(1), z.number().int().min(1)]), ageSpread: z.number().positive(),
        levels: z.record(z.enum(['historical', 'realistic', 'chaos']), z.object({
          rate: z.number().min(0).max(1), rolls: z.number().int().min(1), ideas: z.number().min(0).max(1),
          what: z.object({ cast: z.number().min(0), crew: z.number().min(0), move: z.number().min(0), cancel: z.number().min(0), studio: z.number().min(0) }),
        })),
      }),
      /** Films changing hands (engine/play/market.ts). */
      market: z.object({
        /** Chance another studio picks up a film you pass on, let lapse or cancel before its shoot, and how much later it opens. */
        pickUpChance: z.number().min(0).max(1), delayWeeks: z.tuple([z.number().int().min(0), z.number().int().min(0)]),
        /** Rival films open to bids: how many a month, how far ahead of their date, and for how long. */
        perMonth: z.number().min(0), aheadWeeks: z.tuple([z.number().int().min(1), z.number().int().min(1)]), openWeeks: z.number().int().min(1),
        /** What the owner asks, as a multiple of the script's price; each offer as a multiple of that, and its chance. */
        askMultiple: z.number().positive(), maxBids: z.number().int().min(1),
        offers: z.object({ low: z.object({ price: z.number().positive(), chance: z.number().min(0).max(1) }), ask: z.object({ price: z.number().positive(), chance: z.number().min(0).max(1) }), high: z.object({ price: z.number().positive(), chance: z.number().min(0).max(1) }) }),
      }),
    }).optional(),
    /** A few rival films a year that critics love (reviews only). */
    rivalPrestige: z.object({ enabled: z.boolean(), chance: z.number().min(0).max(1), critic: z.number().min(0).max(100), people: z.boolean(), sd: z.number().min(0) }),
    rivalStudios: z.object({
      enabled: z.boolean(),
      tierWeight: z.object({ major: z.number().min(0), mini_major: z.number().min(0), indie: z.number().min(0) }),
      offGenre: z.number().min(0),
      producersAsBefore: z.boolean().optional(),
    }).optional(),
  }),
  results: z.object({
    verdicts: z.array(z.tuple([z.number(), z.string()])).min(1),
    flopBelow: z.number(), flopMin: z.number(), flopMax: z.number(),
    hitFrom: z.number(), hitMin: z.number(), hitMax: z.number(),
    supportingShare: z.number(), inspiredDraw: z.number(),
    legacyCritic: z.number(), legacyAudience: z.number(), legacyBoxOffice: z.number(), eraTypicalOpenings: z.number().positive(),
    legacyInspired: z.number(), legacyMagic: z.number(),
    revealConsistency: z.number().min(0).max(1), revealProfessionalism: z.number().min(0).max(1), revealTroubled: z.number().min(0).max(1),
    rivalCareers: z.object({ enabled: z.boolean(), roiPerGross: z.number().positive(), strength: z.number().min(0).max(1).default(1) }).optional(),
  }),
  discovery: z.object({ initialRangeWidth: z.number().min(0).max(100) }),
  retirement: z.object({
    actorMeanAge: z.number(), actorSd: z.number().min(0), actorMinAge: z.number(), actorMaxAge: z.number(),
    starDraw: z.number(), starExtraYears: z.number(), exemptProfiled: z.boolean(), directorMaxAge: z.number(),
    lowDraw: z.number().nullable().optional(), lowMeanAge: z.number().optional(), lowFromDebutYear: z.number().int().optional(),
  }),
  history: z.object({ keepWeeklyYears: z.number().int().min(0).max(50) }),
  talent: z.object({
    archetypes: z.object({ action: z.number().min(0), comedy: z.number().min(0), drama: z.number().min(0), allround: z.number().min(0) }),
    statMean: z.number(), statSd: z.number().min(0), primaryBoost: z.number(), charismaMean: z.number(), charismaSd: z.number().min(0),
    drawMean: z.number(), drawSd: z.number().min(0), starChance: z.number().min(0).max(1), starDrawMean: z.number(), starDrawSd: z.number().min(0),
    egoFromDraw: z.number(),
    curves: z.object({ early_bloomer: z.number().min(0), steady: z.number().min(0), late_bloomer: z.number().min(0) }),
    debutAgeMin: z.number().int().min(5), debutAgeMax: z.number().int().max(80), salarySigma: z.number().min(0),
    directorArchetypes: z.object({ auteur: z.number().min(0), craftsman: z.number().min(0), commercial: z.number().min(0) }),
    directorStatMean: z.number(), directorStatSd: z.number().min(0), directorBoost: z.number(),
    directorSpread: z.object({
      enabled: z.boolean(), strengthsMax: z.number().int().min(1), weaknesses: z.number().int().min(0),
      strength: z.tuple([z.number().int(), z.number().int()]), weakness: z.tuple([z.number().int(), z.number().int()]), other: z.tuple([z.number().int(), z.number().int()]),
    }),
  }),
  studioSim: z.object({
    filmsPerYear: z.object({ major: z.number().int().min(0), mini_major: z.number().int().min(0), indie: z.number().int().min(0) }),
    leadTimeWeeks: z.number().int().min(1), marketingWeeksBefore: z.number().int().min(0),
    theatricalPayoutWeeks: z.number().int().min(0), ancillaryPayoutWeeks: z.number().int().min(0), personBusyWeeks: z.number().int().min(1),
    overheadPerYear: z.object({ major: z.number().min(0), mini_major: z.number().min(0), indie: z.number().min(0) }),
  }),
  production: z.object({
    /** Deeper production (docs/proposals/production.md). */
    depth: z.object({
      scripts: z.object({
        enabled: z.boolean(),
        notes: z.object({ weeks: z.number().int().min(1), cost: z.number().min(0), sd: z.number().min(0) }),
        rewrite: z.object({ weeks: z.number().int().min(1), priceShare: z.number(), least: z.number(), par: z.number(), pull: z.number(), sd: z.number(), fade: z.number(), most: z.number().int() }),
      }),
      prep: z.object({
        enabled: z.boolean(), effectsFrom: z.number(), lateWeeks: z.number().int().min(1), overShare: z.number().min(0),
        location: PrepPart, real: PrepPart, digital: PrepPart, rehearsal: PrepPart,
      }),
      edit: z.object({
        enabled: z.boolean(), lockWeeks: z.number().int().min(0), trimQuality: z.number(),
        director: z.object({ par: z.number(), perVision: z.number(), most: z.number(), audience: z.number() }),
        studio: z.object({ critics: z.number(), audience: z.number(), sourWeeks: z.number().int() }),
      }),
    }),
    shootWeeks: z.record(z.string(), z.number().min(1).max(52)), postWeeks: z.record(z.string(), z.number().min(1).max(60)),
    scopeExponent: z.number().min(0).max(2),
    shootMin: z.number().int().min(1), shootMax: z.number().int().min(1), postMin: z.number().int().min(1), postMax: z.number().int().min(1),
    maxInProgress: z.object({ major: z.number().int().min(1), mini_major: z.number().int().min(1), indie: z.number().int().min(1) }),
    maxInDevelopment: z.object({ major: z.number().int().min(0), mini_major: z.number().int().min(0), indie: z.number().int().min(0) }),
    incidents: z.object({
      enabled: z.boolean(),
      contingencyShare: z.number().min(0).max(0.5),
      troubleWeights: z.object({ clash: z.number().min(0), injury: z.number().min(0), walkout: z.number().min(0) }),
      overage: z.object({
        slots: z.number().int().min(0).max(10), chance: z.number().min(0).max(1), sizeMean: z.number().min(0).max(1), sizeSigma: z.number().min(0).max(2),
        disciplineMid: z.number(), disciplineScale: z.number().min(0), factorMin: z.number().min(0), factorMax: z.number().min(0),
        leanShare: z.number().min(0).max(1), leanQualityPerBudget: z.number().min(0), cutQualityPerBudget: z.number().min(0),
      }),
      choices: z.object({
        clash: z.object({ director: z.number().min(0), star: z.number().min(0), mediator: z.number().min(0), mediatorCost: z.number().min(0) }),
        injury: z.object({ rewrite: z.number().min(0), stunt: z.number().min(0), stuntCost: z.number().min(0) }),
        walkout: z.object({ demands: z.number().min(0), demandsFeeShare: z.number().min(0), talkSuccess: z.number().min(0) }),
      }),
      leakScale: z.number().min(0).max(1),
      botPointValue: z.object({ competent: z.number().min(0), expert: z.number().min(0) }),
    }),
    post: z.object({
      enabled: z.boolean(),
      overrun: z.object({ base: z.number().min(0).max(1), professionalismScale: z.number().min(0).max(1), weeksMin: z.number().int().min(0), weeksMax: z.number().int().min(0) }),
      postDelay: z.object({ base: z.number().min(0).max(1), spectacleScale: z.number().min(0).max(1), weeksMin: z.number().int().min(0), weeksMax: z.number().int().min(0) }),
      screening: z.object({
        weeksBeforeReady: z.number().int().min(1), readingSd: z.number().min(0), baseGap: z.number().min(0),
        pickups: z.object({ recover: z.number().min(0).max(1), cost: z.number().min(0), weeks: z.number().int().min(0) }),
        reshoot: z.object({ recover: z.number().min(0).max(1), cost: z.number().min(0), weeks: z.number().int().min(0) }),
      }),
      late: z.object({ campaignLostShare: z.number().min(0).max(1), rushQualityPerWeek: z.number().min(0), rushSpectacle: z.number().min(0), overtimeShare: z.number().min(0) }),
      conflict: z.object({ leadQuality: z.number().min(0), supportingQuality: z.number().min(0), buyoutFeeShare: z.number().min(0) }),
    }),
  }),
  gossip: z.object({
    enabled: z.boolean(), perWeekMin: z.number().int().min(0), perWeekMax: z.number().int().min(0), leanTilt: z.number().min(0).max(1),
    driftSd: z.number().min(0), minReliability: z.number().min(0).max(100), maxReliability: z.number().min(0).max(100),
    keepSettledWeeks: z.number().int().min(1), rivalBadMax: z.number(), rivalGoodMin: z.number(), splitScore: z.number(),
    rivalLookaheadWeeks: z.tuple([z.number().int(), z.number().int()]), castingLookaheadWeeks: z.tuple([z.number().int(), z.number().int()]),
    behaviourHorizonWeeks: z.number().int().min(1), confirmNarrowing: z.boolean(), confirmNarrowShare: z.number().min(0).max(0.5),
  }),
  agents: z.object({
    enabled: z.boolean(), perMonth: z.number().min(0), oftenFactor: z.number().min(1), maxOpen: z.number().int().min(1),
    openWeeks: z.tuple([z.number().int().min(1), z.number().int().min(1)]), castWithinWeeks: z.number().int().min(0), samePersonWeeks: z.number().int().min(0),
    keepWeeks: z.number().int().min(1), claimWeeks: z.number().int().min(1), claimLean: z.number().min(0.5).max(1), minFit: z.number(), maxFeeShare: z.number().positive(),
    newcomerYears: z.number().int().min(0), newcomerDraw: z.number(), packageDraw: z.number(),
    mix: z.object({ client: z.number().min(0), part: z.number().min(0), newcomer: z.number().min(0), package: z.number().min(0), script: z.number().min(0) }),
  }),
  board: z.object({
    enabled: z.boolean(), startConfidence: z.number().min(0).max(100), strikeCost: z.number().min(0),
    allMetBonus: z.number().min(0), noneMetPenalty: z.number().min(0), strikeWeeks: z.number().int().min(1),
    ratchetStep: z.number().min(0), ratchetMin: z.number().positive(), ratchetMax: z.number().positive(),
    lossScale: z.number().min(0).default(1), firing: z.enum(['never', 'warned', 'zero']).default('warned'),
    cashShield: z.boolean().default(false),
    rerunsWhenSold: z.boolean().default(false),
    eraScale: z.array(z.tuple([z.number().int(), z.number().positive()])).default([]),
  }),
  difficulty: z.object({
    presets: z.record(z.enum(['easy', 'normal', 'hard']), z.object({
      cash: z.number().positive(), rivals: z.enum(['low', 'normal', 'high']), events: z.number().min(0),
      scandals: z.enum(['off', 'normal', 'high']), patience: z.enum(['patient', 'normal', 'impatient']),
      hiddenStats: z.enum(['wide', 'normal', 'narrow', 'shown']), net: z.enum(['none', 'standard', 'big']), firing: z.enum(['never', 'warned', 'zero']), stars: z.enum(['usual', 'scarce']).optional(),
    })),
    rivals: z.object({ low: z.number(), normal: z.number(), high: z.number() }),
    scandals: z.object({ off: z.number(), normal: z.number(), high: z.number() }),
    patience: z.object({ patient: z.number(), normal: z.number(), impatient: z.number() }),
    hiddenStats: z.object({ wide: z.number(), normal: z.number(), narrow: z.number(), shown: z.number() }),
    thinIce: z.number().min(0).max(100),
    credit: z.object({ indie: z.number().min(0), mini_major: z.number().min(0), major: z.number().min(0) }),
    net: z.record(z.enum(['none', 'standard', 'big']), z.object({ creditScale: z.number().min(0), interest: z.number().min(0), bailout: z.boolean() })),
    repayShare: z.number().min(0).max(1), bailoutConfidence: z.number().min(0), bankruptWeeks: z.number().int().min(1),
    scarceStars: ScarceStars.extend({ startYears: z.array(z.number().int()) }),
  }),
  /** Which balance switches belong to a system that stays off in packs with a universe of their own. */
  universes: z.object({ systems: z.record(z.string(), z.array(z.string())), extra: z.record(z.string(), z.array(z.string())).default({}) }),
  ratings: z.object({
    /** Effects on (the rating is always recorded). Everything is relative to the genre's usual rating. */
    enabled: z.boolean(),
    /** Under-17 share of a genre's audience = youthBase + youthFamilyScale × familyAppeal / 100. */
    youthBase: z.number().min(0).max(1),
    youthFamilyScale: z.number().min(0).max(1),
    /** Audience score points per level a film falls short of what genre fans expect. */
    fanPenalty: z.number().min(0),
    /** Opening % per unit of brand fit (brand axis −50…+50 scaled to −1…1, times the rating's family/edge shift). */
    brandWeight: z.number().min(0),
    /** Level names per content tag, 0–3. */
    levels: z.record(z.string(), z.array(z.string()).length(4)),
  }),
  hype: z.object({
    enabled: z.boolean(),
    /** Opening multiplier = exp(openingWeight × campaign points / 50). 0 points (a normal campaign) is exactly 1. */
    openingWeight: z.number().min(0), maxPoints: z.number().min(0),
    moveMinWeeks: z.number().int().min(1),
    trailer: z.object({
      weeksBefore: z.object({ early: z.number().int().min(1), standard: z.number().int().min(1), late: z.number().int().min(1) }),
      par: z.number(), base: z.number(), swing: z.number().min(0), readingSd: z.number().min(0),
    }),
    tour: z.object({
      weeksBefore: z.number().int().min(1), costShare: z.number().min(0), supportingShare: z.number().min(0).max(1),
      base: z.number(), charisma: z.number(), leakChance: z.number().min(0).max(1), leakHelps: z.number().min(0).max(1), leakPoints: z.number(),
      egoChance: z.number().min(0).max(1), egoPoints: z.number(),
    }),
    meter: z.object({ start: z.number().min(0).max(1), fade: z.number().min(0).max(1), casting: z.number(), castingFitMid: z.number(), leak: z.number() }),
  }),
  scriptSupply: z.object({
    focusEnabled: z.boolean(), focusShare: z.number().min(0).max(1), maxLearnedShare: z.number().min(0.1).max(0.95), learnStep: z.number().min(0), learnMax: z.number().min(0),
    commission: z.object({
      weeks: z.tuple([z.number().int().min(1), z.number().int().min(1)]), bigExtraWeeks: z.number().int().min(0), directorExtraWeeks: z.number().int().min(0),
      feeGrade: z.string(), scopes: z.object({ small: z.number().positive(), standard: z.number().positive(), big: z.number().positive() }),
      /** In a hurry: what each way does to the weeks, the fee and the script's hidden quality. */
      rush: z.object({ paid: Rush, fast: Rush }),
      /** A commissioned draft below this quality is usually written again, and the better one delivered. */
      secondDraft: z.object({ enabled: z.boolean(), below: z.number(), chance: z.number().min(0).max(1) }),
    }),
  }),
  pipeline: z.object({
    preProductionWeeks: z.number().int().min(1).max(30), maxRunWeeks: z.number().int().min(4).max(60), peopleRecords: z.boolean().default(true),
    pitchDeskEveryWeeks: z.number().int().min(1).max(26), chartSize: z.number().int().min(5).max(20),
    fridayShare: z.number().min(0.1).max(0.8).default(0.36), fridayFog: z.number().min(0).max(0.5).default(0.07),
    inboxKeep: z.number().int().min(10).max(500), simUntilMaxWeeks: z.number().int().min(1).max(260),
    newActorsPerYear: z.number().int().min(0).max(200), newDirectorsPerYear: z.number().int().min(0).max(50),
    heatScale: z.number().min(1).max(60), crowdScale: z.number().min(1).max(60),
    outlook: z.object({ samples: z.number().int().min(50).max(5000), critic: z.number(), perGrade: z.number(), criticSd: z.number().min(0), audience: z.number(), link: z.number(), audienceSd: z.number().min(0) }),
  }),
  characters: z.object({
    /** Fans push names before a known character is cast (play/fanCasting.ts). Popularity from which there is a list, news, and news for longer. */
    fanCasting: z.object({ enabled: z.boolean(), from: z.number(), news: z.number(), loud: z.number(), /** Draw of a big name, and of a near unknown. */ star: z.number(), unknown: z.number(), longChance: z.number().min(0).max(1), noise: z.number().min(0), /** How clear the film's verdict must be to settle it. */ settles: z.number().min(0), awayWeeks: z.number().int(), awayAudience: z.number() }),
    /** Fans on a character's casting (play/portrayal.ts). points: hype points at full love and full agreement. */
    fans: z.object({ enabled: z.boolean(), points: z.number().min(0), fitMid: z.number(), perFit: z.number(), perYear: z.number(), type: z.number(), attachment: z.number().min(0) }),
    /** What known characters add to the opening: strength at 100, each part's share, and others' from the same or another world. */
    pull: z.object({ enabled: z.boolean(), strength: z.number().min(0), others: z.number(), crossover: z.number(), /** How much each film of the last years with them takes off. */ tired: z.number().min(0), tiredYears: z.number().positive(), parts: z.record(z.string(), z.number()) }),
    popularity: z.object({ likedAt: z.number(), perPoint: z.number().min(0), /** Points a liked film adds by its size alone, for whoever carries it: this times how near it came to the year's biggest. */ hit: z.number().min(0).default(0), cameoShare: z.number().min(0).max(1), fadePerYear: z.number().min(0), fadeFloor: z.number().min(0).max(100) }),
  }),
  /** Television (docs/proposals/television.md). Levels are shares of what a network expects from a show, 1 = as hoped. Money in 1985 dollars. */
  tv: z.object({
    enabled: z.boolean(), maxShows: z.record(z.string(), z.number().int()), concepts: z.number().int(), regulars: z.number().int(), regularShare: z.number(), raise: z.number(), /** Known faces ask more: extra per point of draw above `from`. */ star: z.object({ from: z.number(), perPoint: z.number() }),
    episode: z.object({ half: z.number(), hour: z.number() }), pilot: z.object({ cost: z.number(), weeks: z.number().int() }),
    may: z.number().int(), fall: z.number().int(), shootAhead: z.number().int(),
    /** order: episodes a season; cost and pays: of the usual episode; par: homes expected to watch, percent by year; may: decides in May; wait: weeks from order to air; secret: keeps the figures and the reruns. */
    kinds: z.record(z.string(), z.object({ order: z.number().int(), cost: z.number(), pays: z.number(), par: z.record(z.string(), z.number()), may: z.boolean(), wait: z.number().int(), secret: z.boolean() })),
    homes: z.record(z.string(), z.number()), runner: z.object({ mean: z.number(), sd: z.number(), none: z.number() }),
    quality: z.object({ concept: z.number(), runner: z.number(), cast: z.number(), budget: z.number(), sd: z.number(), seasonSd: z.number(), tiresAfter: z.number().int(), tires: z.number() }),
    pick: z.object({ need: z.number(), sd: z.number(), taste: z.number(), draw: z.number() }),
    viewers: z.object({ par: z.number(), perPoint: z.number(), taste: z.number(), slotSd: z.number(), draw: z.number(), settle: z.number(), weekSd: z.number() }),
    pull: z.object({ after: z.number().int(), below: z.number(), chance: z.number() }), renew: z.object({ need: z.number(), patience: z.number(), perCut: z.number(), steep: z.number() }),
    abroad: z.number(), reruns: z.object({ from: z.number().int(), perEpisode: z.number(), quarters: z.number().int(), finale: z.number() }), fame: z.object({ perLevel: z.number(), max: z.number() }),
    /** W6. A new showrunner costs this share of an episode; a revival this many episodes, within so many years, and each regular who doesn't come back costs quality. */
    change: z.object({ runner: z.number(), revive: z.number(), years: z.number(), perMissing: z.number() }),
    /** L2 (docs/proposals/lengths.md): asking for a number of episodes. yes, yesLoved: how far from its usual a network goes at once; pilot, renewal: points or level above what it needs to be keen, and to love it; cost: exponent; quality: points for half as many. */
    asks: z.object({ enabled: z.boolean(), min: z.number().int().min(1), max: z.number().int(), yes: z.number().int(), yesLoved: z.number().int(), pilot: z.tuple([z.number(), z.number()]), renewal: z.tuple([z.number(), z.number()]), cost: z.number(), quality: z.number(), /** Points lost for twice as many. */ stretch: z.number(), weeks: z.number().int().min(1) }),
    /** L3. A new show on a network that decides in May starts with `first` episodes; after so many it gets the rest or not, judged like a renewal but this much easier. */
    backNine: z.object({ enabled: z.boolean(), first: z.number().int().min(1), after: z.number().int().min(1), easier: z.number() }),
    /** A cancelled show with so many seasons behind it may be offered a short last one: chance, share of the usual order, and weeks to answer. */
    farewell: z.object({ enabled: z.boolean(), seasons: z.number().int(), chance: z.number(), share: z.number(), min: z.number().int(), max: z.number().int(), weeks: z.number().int() }),
    /** Two seasons at once, for hits: from which season, how far over what the network needs, chance. */
    twoSeasons: z.object({ enabled: z.boolean(), from: z.number().int(), over: z.number(), chance: z.number() }),
    /** Big moments: how many a season, a guest's fee against a regular's, and what each adds to that week's viewers. */
    moments: z.object({ max: z.number().int(), guestFee: z.number(), lift: z.record(z.string(), z.number()) }),
    /** T3, other studios' shows (information only): how many each kind of network runs, how good they are, years of history at the start, the most seasons one lasts, and the biggest name who leads one. */
    rivals: z.object({ enabled: z.boolean(), /** They live by backNine, farewell and twoSeasons too. */ renewals: z.boolean(), slots: z.record(z.string(), z.number().int()), quality: z.object({ mean: z.number(), sd: z.number() }), historyYears: z.number().int().min(1), mostSeasons: z.number().int().min(1), leadDraw: z.number(), /** For a pack's own shows: how far over its slots a network goes for them, and how much better than usual those still running at the start are. */ room: z.number().min(1), survivor: z.number() }),
    /** T2, between titles: most hype points either way, most of a premiere, the share that counts between joined worlds with nobody in common, weeks until it's forgotten, a setup paid off or broken, and how much a story leans on the last one. */
    links: z.object({ enabled: z.boolean(), universe: z.number(), points: z.number(), premiere: z.number(), fadeWeeks: z.number(), setup: z.number(), broken: z.number(), homework: z.record(z.string(), z.object({ gain: z.number(), newcomers: z.number() })) }),
  }),
  /** After the opening (play/run.ts): overseas later than home, and paying to hold screens. */
  /** Sharing films (play/cofinance.ts). */
  cofinance: z.object({
    enabled: z.boolean(),
    sell: z.object({ shares: z.array(z.number()), offers: z.number().int(), interest: z.number(), base: z.number(), perReturn: z.number(), min: z.number(), max: z.number(), readingSd: z.number(), taste: z.number(), refuseBelow: z.number(), reach: z.object({ indie: z.number(), mini_major: z.number(), major: z.number() }) }),
    buy: z.object({ shares: z.array(z.number()), chance: z.number(), from: z.number().int(), to: z.number().int(), base: z.number(), perReturn: z.number(), min: z.number(), max: z.number(), readingSd: z.number() }),
  }),
  run: z.object({
    enabled: z.boolean(),
    overseas: z.object({ weeks: z.number().int().min(1), opening: z.number(), audience: z.number(), par: z.number(), best: z.number(), worst: z.number() }),
    hold: z.object({ from: z.number().int().min(1), cost: z.number(), base: z.number(), slope: z.number(), par: z.number(), min: z.number(), max: z.number(), fade: z.number() }),
  }),
  /** Festivals (play/festivals.ts): entry fee in base-year dollars, and hype points from the reviews at a premiere. */
  festivals: z.object({
    enabled: z.boolean(), fee: z.number().min(0), enterWeeks: z.number().int().min(1), prestige: z.number(), sd: z.number().min(0), field: z.number(),
    par: z.number(), hype: z.number(), prizeHype: z.number(), maxHype: z.number(), prizeLegacy: z.number(),
  }),
  /** Awards season (play/awards.ts): information only. How each body votes is in the packs (awards.json). */
  awards: z.object({
    enabled: z.boolean(), performance: z.number().min(0).max(1), /** The same share for directors. */ directing: z.number().min(0).max(1), prestige: z.object({ director: z.number(), cast: z.number(), studio: z.number(), budget: z.number(), typical: z.number(), unknown: z.number() }), popularScale: z.number(), newcomerYears: z.number().int().min(0),
    personLuck: z.number().min(0), perFilm: z.number().int().min(1), goals: z.boolean(), rumorChance: z.number().min(0).max(1), recentYears: z.number().int().min(0), owedYears: z.number().int().min(0),
  }),
  /** How films open (play/pattern.ts, docs/proposals/release.md). */
  patterns: z.object({
    enabled: z.boolean(), weeks: z.number().int().min(1), upfront: z.number().min(0).max(1), neutral: z.number(), word: z.number(), wordRange: z.tuple([z.number(), z.number()]), star: z.number(), spectacle: z.number(),
    small: z.object({ open: z.number(), run: z.number() }), stop: z.object({ open: z.number(), run: z.number() }), limited: z.object({ open: z.number(), run: z.number(), marketing: z.number() }), auto: z.object({ wide: z.number(), small: z.number() }),
  }),
  contracts: z.object({
    enabled: z.boolean(), films: z.tuple([z.number().int(), z.number().int()]), years: z.tuple([z.number().int(), z.number().int()]),
    /** Most films a star will promise; most years per film anyone accepts. */ starFilms: z.number().int(), yearsPerFilm: z.number().positive(), stepMax: z.number().min(0),
    advanceShare: z.number().min(0).max(1), payoutShare: z.number().min(0).max(1), buyoutCut: z.number().min(0).max(1),
    /** Rounds of talks (one fewer from egoWalks up), the share of the asking price that insults, weeks before they talk again. */ rounds: z.number().int().min(1), egoWalks: z.number(), insult: z.number(), coolWeeks: z.number().int(),
    holdWeeks: z.number().int(), renewWeeks: z.number().int(), warnWeeks: z.array(z.number().int()),
    /** How much of where they're heading the price contains, the discount someone fading gives, the spread of their mood. */
    /** Step 2: people signed to rivals. perTier: how many each keeps; loan: what borrowing one adds to their fee; ownPull: how much likelier their own studio casts them. */
    rivals: z.object({ enabled: z.boolean(), perTier: z.record(z.string(), z.number().int()), minFilms: z.number().int(), years: z.tuple([z.number().int(), z.number().int()]), renew: z.number(), loan: z.number(), ownPull: z.number(),
      /** A rival's offer in our deal's last weeks: how many weeks, the chance, what it adds to the asking price, weeks to answer. */ poachWeeks: z.number().int(), poachChance: z.number(), poachOver: z.number(), answerWeeks: z.number().int() }),
    /** Step 3, replacing someone before the wrap. redo: share of the budget shot again for each role if the whole shoot was done; weeks: lost on top; settleBefore: share of the old fee kept by them before shooting starts. */
    replace: z.object({ redo: z.record(z.string(), z.number().min(0)), weeks: z.object({ director: z.number().int(), actor: z.number().int() }), settleBefore: z.number().min(0).max(1) }),
    /** After a hit: they ask for more when the market pays this many times their deal; how far toward the market they ask; what a no adds to their next price. */
    raise: z.object({ from: z.number(), share: z.number(), grudge: z.number() }),
    wants: z.object({ foresight: z.number().min(0).max(1), security: z.number(), moodSd: z.number().min(0) }),
  }),
  rights: z.object({
    /** Memos this many weeks before our own rights end, then every week for the last few. */ warnWeeks: z.array(z.number().int().min(1)), lastWeeks: z.number().int().min(0),
    /** Memos this many years before something of ours becomes public domain. */ publicWarnYears: z.array(z.number().int().min(1)),
    /** US rule by calendar year: protected for `years` after publication, free the January after. */
    publicDomain: z.object({ terms: z.array(z.object({ from: z.number().int(), years: z.number().int().min(0) })).min(1) }),
    /** R6. Works anyone can film. curiosity: the first free version's opening, halved for each one after within `window` years. */
    versions: z.object({
      enabled: z.boolean(), curiosity: z.number(), window: z.number(), /** At most this many by rivals in the window. */ most: z.number().int(), /** Audience points lost at popularity 100 when the genre clashes, and won from the new genre's fans. */ anger: z.number(), newFans: z.number(),
      /** The owner's films of the last years: loved ones hurt a free version, stale ones help it. */ ownerYears: z.number(), belovedAt: z.number(), staleAt: z.number(), compared: z.number(),
      /** The official one: at most this on the opening, for this share of the marketing. */ official: z.number(), officialCost: z.number(),
      /** Rivals' free versions: the chance per fitting film at popularity 100, by size, fading with the years since the date. */ rivalChance: z.number(), perTier: z.record(z.string(), z.number()), freshYears: z.number(), shockGenres: z.array(z.string()),
    }),
    /** R5. loan and fee: against a one-film license. share: the partner's part of what we earn. release: the cut of a studio that alone may release a work. */
    sharing: z.object({ enabled: z.boolean(), loan: z.number(), fee: z.number(), share: z.number(), release: z.number() }),
    /** R7. Shows need rights of their own. */ television: z.object({ enabled: z.boolean(), fee: z.number().min(0), years: z.number().int().min(1) }),
    /** R7. One film made with the studio that holds the work. */ coproduction: z.object({ enabled: z.boolean(), fee: z.number().min(0), share: z.number().min(0).max(0.9) }),
    rivals: z.object({
      enabled: z.boolean(), /** Licenses a rival holds at once. */ perTier: z.record(z.string(), z.number()), /** Chance a quarter at popularity 100: for an open work, for one of ours. */ buyChance: z.number(), offerChance: z.number(),
      /** Chance a fitting film uses a work they hold. */ useChance: z.number(), /** Works this popular draw bids. */ bidFrom: z.number(), bidders: z.number().int(), bidWeeks: z.number().int(), bidMean: z.number(), bidSd: z.number(), answerWeeks: z.number().int(), /** Of their offers for our works, the part that wants to own it. */ buyShare: z.number(),
      /** Worldwide gross over budget. */ hitAt: z.number(), flopAt: z.number(), hitYears: z.number(), idleYears: z.number(), /** Price of a studio's own work: busy with it, or idle or after a flop. */ markup: z.number(), eager: z.number(),
    }),
    deals: z.object({
      enabled: z.boolean(), /** Moves every price together. */ scale: z.number().min(0), /** One film's license as a share of a normal budget, unknown to adored. */ share: z.array(z.number()).length(2),
      /** Most films and years in a license; what each further film and spare year adds; owning it, in films. */ films: z.number().int(), years: z.number().int(), extraFilm: z.number(), extraYear: z.number(), ownedFilms: z.number(),
      neverSell: z.array(z.string()), rounds: z.number().int(), insult: z.number(), coolWeeks: z.number().int(),
      attitude: z.object({
        start: z.number(), price: z.number(), refuse: z.number(), drift: z.number(), likedAt: z.number(), dislikedAt: z.number(), liked: z.number(), disliked: z.number(), profit: z.number(), unused: z.number(),
        cares: z.object({ protective: Cares, mercenary: Cares, hands_off: Cares, collaborative: Cares }),
      }),
    }),
  }),
  story: z.object({
    /** Chance a set leak also gives away a moment you booked (words only). */ spoilerShare: z.number().min(0).max(1),
    kindShare: z.number().min(0).max(1),
    sizes: z.array(z.object({
      below: z.number().positive(), opening: z.number().int().min(0), middle: z.number().int().min(0), setpiece: z.number().int().min(0),
      climax: z.number().int().min(0), ending: z.number().int().min(0), credits: z.number().int().min(0),
    })).min(1),
    empty: z.object({ middle: z.number().min(0).max(1), credits: z.number().min(0).max(1) }),
    weights: z.object({ kind: z.number().min(0), home: z.number().min(0), any: z.number().min(0), gamble: z.number().min(0), style: z.number().min(0) }),
    hint: z.object({ right: z.number(), fine: z.number() }),
    promises: z.object({
      /** Weeks the audience waits before a promise is broken, and weeks before that a reminder comes. */ weeks: z.number().int().positive(), remindWeeks: z.number().int().min(0),
      /** Hype points when a film keeps one, or opens with people whose last promise was broken. */ enabled: z.boolean(), kept: z.number(), broken: z.number(),
      /** Each promise broken in the last ten years multiplies what the next one is worth by this. */ trust: z.number().min(0).max(1),
    }),
    score: z.object({
      enabled: z.boolean(), max: z.number().positive(), scale: z.number().positive(),
      fit: z.object({ kind: z.number(), home: z.number(), any: z.number(), gamble: z.number() }), gambleRisk: z.number().min(0),
      director: z.number(), directorMid: z.number(), actor: z.number(), actorMid: z.number(), riskSkill: z.number().min(0), luck: z.number().min(0),
      setup: z.object({ ready: z.number(), missing: z.number() }), death: z.object({ known: z.number(), stranger: z.number(), leadRisk: z.number() }), fight: z.number(),
      fresh: z.object({ years: z.array(z.number().min(0)).min(1), fashionSd: z.number().min(0), perExtra: z.number(), own: z.number(), best: z.number(), worst: z.number() }),
      lean: z.object({ audience: z.number(), critics: z.number() }), taste: z.object({ count: z.number().int().min(0), points: z.number(), max: z.number() }),
    }),
  }),
  /** How long films run (sim/length.ts). */
  length: z.object({
    enabled: z.boolean(), min: z.number().int(), max: z.number().int(), step: z.number().int().min(1), spread: z.number().min(0), /** So many minutes either way play as the usual length; only those beyond count. */ grace: z.number().min(0),
    usual: z.record(z.string(), z.number()), perDouble: z.number(), budget: z.number().min(0), shoot: z.number().min(0),
    turnaround: z.number().min(0), showings: z.number().min(0), catchUp: z.number().min(0).max(1), shortGain: z.number().min(0),
    genres: z.record(z.string(), z.enum(['low', 'middle', 'high'])), patience: z.record(z.enum(['low', 'middle', 'high']), z.object({ per10: z.number().min(0), free: z.number().min(0), reward: z.number().min(0) })),
    forgiven: z.record(z.string(), z.number()), event: z.object({ from: z.number(), over: z.number().positive(), minutes: z.number().positive(), critics: z.number(), audience: z.number() }),
    thin: z.number().min(0), most: z.number().min(0), roomFrom: z.number(),
  }),
  casting: z.object({
    /** Hidden match between actor and part, in quality points; it replaces part of the luck. tests: screen tests a film, testSd: how far off they read. */
    match: z.object({ enabled: z.boolean(), sd: z.number().min(0), testSd: z.number().min(0), tests: z.number().int().min(0) }),
    ensembles: z.boolean(), overlap: z.boolean(), rivalCasts: z.boolean(), scaleFees: z.boolean(), belowLeadPay: z.number().positive(),
    sizes: z.array(z.object({
      below: z.number().positive(),
      coLead: z.tuple([z.number().int().min(0), z.number().int().min(0)]), supporting: z.tuple([z.number().int().min(1), z.number().int().min(1)]),
      ensemble: z.tuple([z.number().int().min(0), z.number().int().min(0)]), cameo: z.tuple([z.number().int().min(0), z.number().int().min(0)]),
    })).min(1),
    starDraw: z.number().min(0).max(100), maxJobs: z.number().int().min(1),
    shortBookingWeeks: z.object({ ensemble: z.number().int().min(1), cameo: z.number().int().min(1) }),
    /** People whose lead fee is a big share of the dearest there is: from `refuse` they turn down ensemble parts; from `from` they never discount and ask `times` the usual for one. */
    bigNames: z.object({ enabled: z.boolean(), from: z.number().min(0), refuse: z.number().min(0), times: z.number().min(1) }),
    coLeadStarShare: z.number().min(0).max(1), coLeadDrawChange: z.number().min(0).max(1),
    characterFit: z.object({ enabled: z.boolean(), agePerYear: z.number().min(0), ageMax: z.number().min(0), typeMatch: z.number().min(0), typeMiss: z.number().min(0), centre: z.number() }),
    fill: z.object({
      starValue: z.number().min(0), costWeight: z.number().min(0),
      aList: z.number(), aListPenalty: z.number().min(0),
      /** Standing (lead fee over the dearest there is) above which someone is too big for the part, and points off per 0.01 over. */
      standing: z.object({ co_lead: z.number(), supporting: z.number(), ensemble: z.number(), cameo: z.number(), penalty: z.number().min(0) }), repeatPenalty: z.number().min(0), known: z.object({ type: z.number(), perYear: z.number(), taken: z.number(), last: z.number() }),
      styles: z.record(z.enum(['stars', 'balanced', 'rising', 'character']), z.object({
        overName: z.number().min(0),
        cost: z.number().positive(), leadDraw: z.number(), coLeadDraw: z.number(), nameDraw: z.number().min(0).max(100),
        youngAge: z.number(), perYear: z.number().min(0), upside: z.number().min(0),
      })),
    }),
  }),
  rivalCasting: z.object({
    actorBusyShare: z.number().min(0).max(0.9), directorBusyShare: z.number().min(0).max(0.9),
    supportingChance: z.number().min(0).max(1), drawSpread: z.number().min(1).max(60), directorGenre: z.boolean().optional(),
  }),
  talentMarket: z.object({ enabled: z.boolean(), reputationFrom: z.number().min(0).max(99), maxBooked: z.number().min(0).max(1) }),
  bots: z.object({
    random: z.object({ budgetMin: z.number().positive(), budgetMax: z.number().positive(), marketingMin: z.number().min(0), marketingMax: z.number().min(0), beatsMax: z.number().int().min(0) }),
    beginner: BotSkillConfig,
    competent: BotSkillConfig,
    expert: BotSkillConfig.extend({ spectacleBudget: z.number().positive(), marketingQualityScale: z.number().min(0) }),
  }),
});
export type BalanceConfig = z.infer<typeof BalanceConfig>;

/** The shipped balance config, validated at import time. Pass a modified copy to engine functions to experiment. */
export const defaultBalance: BalanceConfig = BalanceConfig.parse(rawBalance);
