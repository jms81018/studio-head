/**
 * Save files. A save never copies pack content: it records which packs (and versions) it was
 * made with, plus only what changed during play. Every save carries a format version; older
 * saves are migrated forward step by step when loaded, so updates never strand a save.
 *
 * Where saves are stored is the platform's job (IndexedDB in the browser, files in the desktop
 * build), behind the SaveStore interface below.
 */
import { tidyPossessive } from '../play/text';
import { z } from 'zod';
import type { LoadedPack } from '../content/loader';
import { Rating } from '../model/common';
import { Actor, Character, CHARACTER_STATUS, CreditRole, Director, Film, PlannedFilm } from '../model/entities';
import type { Chronicle, FilmRecord, GameDate as GameDateT, HistoryBook } from '../model/world';
import type { PlaySave } from '../play/state';
import type { SimContext } from '../sim/quality';
import { addFilms, seedHistoryFromPacks } from '../world/history';
import { withTalent } from '../world/talent';
import { whatIfContext } from '../world/whatif';

export const SAVE_FORMAT = 'studio-head-save';
/** Bump when the save shape changes, and add a migration from the previous version. */
export const SAVE_VERSION = 4;

const GameDate = z.object({ year: z.number().int(), week: z.number().int().min(1).max(52) });
const Range = z.object({ lo: z.number(), hi: z.number() });

const PitchSchema = z.object({
  script: z.object({ id: z.string(), title: z.string(), genre: z.string(), logline: z.string(), quality: z.number(), scope: z.number(), planId: z.string().optional(), world: z.string().optional(), needShare: z.number().positive().optional(), written: z.number().positive().optional(),
    length: z.object({ minutes: z.number(), usual: z.number() }).optional() }),
  coverage: z.string(),
});
const SubjectFields = z.object({ kind: z.enum(['solo', 'sequel', 'reboot', 'team_up', 'crossover']), characters: z.array(z.string()) });
const OfferSchema = z.object({ pitch: PitchSchema, price: z.number(), budgetNeeded: z.number() });
/** A film's results while it plays. The parts the game reads are checked; the rest is kept as is. */
const ResultSchema = z.looseObject({
  title: z.string(), criticScore: z.number(), audienceScore: z.number(), worldwide: z.number(), profit: z.number(), roi: z.number(),
  verdict: z.string(), legacy: z.number(), finalQuality: z.number(),
  boxOffice: z.looseObject({ openingWeekend: z.number(), weekly: z.array(z.number()), domestic: z.number(), international: z.number() }),
  costs: z.looseObject({ total: z.number() }),
  revenueSplit: z.object({ theatrical: z.number(), ancillary: z.number() }),
  reviews: z.array(z.looseObject({ score: z.number() })),
  record: z.lazy(() => FilmRecordSchema),
});
const ToldSchema = z.object({
  moments: z.array(z.object({ segment: z.enum(['opening', 'middle', 'setpiece', 'climax', 'ending', 'credits']), text: z.string(), points: z.number().optional(), why: z.string().optional() })),
  total: z.number().optional(), advice: z.string().optional(), talk: z.string().optional(),
  combos: z.array(z.object({ id: z.string(), name: z.string(), line: z.string(), good: z.boolean(), found: z.boolean() })),
  voices: z.array(z.object({ criticId: z.string(), good: z.boolean(), text: z.string() })),
});
const FanPicks = z.array(z.object({ personId: z.string(), kind: z.enum(['last', 'star', 'fit', 'long']), share: z.number() }));
const FanCastFields = { characterId: z.string(), picks: FanPicks, castId: z.string(), answer: z.enum(['front', 'listed', 'shrug', 'busy', 'angry']) };
const ProductionSchema = z.object({
  fanCast: z.object(FanCastFields).optional(),
  dealFees: z.record(z.string(), z.number()).optional(), replaceCost: z.number().optional(), prepCost: z.number().optional(), partner: z.object({ studioId: z.string(), share: z.number(), paid: z.number(), co: z.literal(true).optional() }).optional(), cut: z.enum(['director', 'studio']).optional(), trimmed: z.literal(true).optional(), prep: z.object({ where: z.literal('location').optional(), effects: z.enum(['real', 'digital']).optional(), rehearse: z.literal(true).optional() }).optional(), homework: z.enum(['alone', 'better', 'essential']).optional(), linked: z.number().optional(), known: z.number().optional(), version: z.object({ open: z.number(), audience: z.number() }).optional(), official: z.number().optional(), rightsCut: z.number().optional(),
  fans: z.object({ characterId: z.string(), personId: z.string(), score: z.number(), mood: z.enum(['love', 'warm', 'split', 'backlash']), instead: z.string().optional(), why: z.string(), points: z.number() }).optional(),
  told: ToldSchema.optional(),
  id: z.string(), pitch: PitchSchema, directorId: z.string(),
  cast: z.array(z.object({ personId: z.string(), role: z.enum(['lead', 'co_lead', 'supporting', 'ensemble', 'cameo', 'voice']), characterId: z.string().optional(), partId: z.string().optional(), as: z.string().optional() })),
  budget: z.number(), beatIds: z.array(z.string()), marketing: z.number(), greenlit: GameDate, release: GameDate,
  story: z.array(z.object({ segment: z.enum(['opening', 'middle', 'setpiece', 'climax', 'ending', 'credits']), beatId: z.string().nullable(), who: z.record(z.string(), z.string()), way: z.number().int() })).optional(),
  content: z.object({ violence: z.number().int(), language: z.number().int(), sex: z.number().int(), drugs: z.number().int() }).partial().optional(),
  schedule: z.object({ shootStart: z.number().int(), wrap: z.number().int(), ready: z.number().int() }),
  costs: z.object({ script: z.number(), production: z.number(), fees: z.number(), marketing: z.number() }),
  incidents: z.array(z.object({
    id: z.string(), kind: z.enum(['clash', 'injury', 'walkout', 'overage', 'dailies', 'overrun', 'postdelay', 'screening', 'late', 'conflict']), week: z.number().int(), people: z.array(z.string()),
    amount: z.number().optional(), defaultChoice: z.string(), choice: z.string().optional(), decidedWeek: z.number().int().optional(),
    byDefault: z.boolean().optional(), quality: z.number().optional(), cost: z.number().optional(), outcome: z.string().optional(),
    weeks: z.number().optional(), reading: z.number().optional(), gap: z.number().optional(), waste: z.number().optional(), rush: z.number().optional(),
  })).optional(),
  contingency: z.object({ held: z.number(), used: z.number(), refunded: z.number().optional() }).optional(),
  marketingWaste: z.number().optional(),
  pattern: z.enum(['platform', 'limited']).optional(),
  platform: z.object({ criticScore: z.number(), audienceScore: z.number(), reviews: ResultSchema.shape.reviews, choice: z.enum(['wide', 'small', 'stop']).optional() }).optional(),
  festival: z.object({ id: z.string(), week: z.number().int(), paid: z.number(), state: z.enum(['entered', 'picked', 'passed']), prize: z.boolean().optional() }).optional(),
  overseas: z.literal('later').optional(), holding: z.boolean().optional(), held: z.number().int().optional(), heldCost: z.number().optional(),
  notices: z.object({ criticScore: z.number(), audienceScore: z.number(), reviews: ResultSchema.shape.reviews }).optional(),
  campaign: z.object({
    trailer: z.enum(['early', 'standard', 'late']), trailerRan: z.number().int().optional(), tour: z.array(z.string()), tourRan: z.number().int().optional(),
    tourSpent: z.number(), swing: z.number(), history: z.array(z.number()),
    lines: z.array(z.object({ week: z.number().int(), kind: z.enum(['casting', 'leak', 'trailer', 'tour', 'festival']), text: z.string(), points: z.number(), counts: z.boolean().optional() })),
  }).optional(),
  log: z.array(z.object({ week: z.number().int(), text: z.string(), people: z.array(z.string()), known: z.enum(['studio', 'press']) })).optional(),
  result: ResultSchema.optional(),
});

const PlaySaveSchema = z.object({
  playbook: z.array(z.string()).optional(),
  player: z.object({
    personId: z.string().optional(), name: z.string().min(1).max(60), birthYear: z.number().int().optional(), gender: z.string().optional(), background: z.string().max(80).optional(),
    photo: z.string().max(400_000).regex(/^data:image\/(jpeg|png|webp);base64,/).optional(), since: GameDate, succeeded: z.string().optional(),
  }).optional(),
  shortlist: z.array(z.string()).optional(),
  bigWeekends: z.array(z.object({ record: z.string(), id: z.string(), week: z.number().int(), value: z.number(), films: z.array(z.string()) })).optional(),
  saveSeed: z.string().min(1),
  studioId: z.string().min(1),
  startYear: z.number().int(),
  rivalRenewals: z.number().int().optional(),
  date: GameDate,
  cash: z.number(),
  statChanges: z.array(z.object({
    personId: z.string(), date: GameDate, stat: z.string(), delta: z.number(), kind: z.enum(['injury','scandal','comeback','training','fame','event','other']), reason: z.string(), sourceId: z.string().optional(),
  })),
  discovered: z.record(z.string(), z.record(z.string(), Range)),
  films: z.array(z.object({
    id: z.string().optional(),
    moments: z.array(z.string()).optional(), told: ToldSchema.optional(),
    title: z.string(), genre: z.string(), rating: z.string().optional(), minutes: z.number().optional(), release: GameDate, leadIds: z.array(z.string()), directorId: z.string(),
    criticScore: z.number(), audienceScore: z.number(), openingWeekend: z.number(), worldwide: z.number(),
    cost: z.number(), profit: z.number(), roi: z.number(), verdict: z.string(), legacy: z.number(),
    weekly: z.array(z.number()).optional(), domestic: z.number().optional(), international: z.number().optional(),
    theatrical: z.number().optional(), ancillary: z.number().optional(),
    why: z.array(z.object({ text: z.string(), tone: z.enum(['good', 'bad']) })).optional(),
    costs: z.object({ script: z.number(), production: z.number(), fees: z.number(), marketing: z.number() }).optional(),
    legs: z.number().optional(), front: z.number().optional(), cut: z.number().optional(), rightsCut: z.number().optional(), partner: z.object({ studioId: z.string(), share: z.number(), paid: z.number(), co: z.literal(true).optional() }).optional(), prize: z.string().optional(),
    reviews: z.array(z.object({ criticId: z.string(), score: z.number(), quote: z.string() })).optional(),
    notes: z.array(z.object({ text: z.string(), tone: z.enum(['good', 'bad', 'learn', 'plain']) })).optional(),
    shoot: z.array(z.string()).optional(),
  })),
  pitchCounter: z.number().int().min(0),
  slate: z.array(z.lazy(() => ProductionSchema)),
  stakes: z.array(z.object({ filmId: z.string(), title: z.string(), studioId: z.string(), share: z.number(), paid: z.number(), week: z.number().int(), income: z.number().optional(), back: z.literal(true).optional() })).optional(),
  sour: z.record(z.string(), z.number().int()).optional(),
  bookings: z.array(z.object({
    personId: z.string(), from: z.number().int(), to: z.number().int(), filmId: z.string(), title: z.string(), studioId: z.string(), role: CreditRole, extra: z.boolean().optional(), hold: z.literal(true).optional(),
  })),
  awardWins: z.record(z.string(), z.number()).optional(),
  awards: z.array(z.object({
    awardId: z.string(), year: z.number().int(), done: z.literal(true).optional(),
    categories: z.array(z.object({ id: z.string(), nominees: z.array(z.object({ filmId: z.string(), personId: z.string().optional(), score: z.number(), film: z.string().optional(), person: z.string().optional(), won: z.literal(true).optional() })) })),
  })).optional(),
  flows: z.array(z.object({ week: z.number().int(), amount: z.number(), kind: z.enum(['marketing', 'theatrical', 'ancillary']), filmId: z.string(), title: z.string().optional() })),
  inbox: z.array(z.object({
    id: z.number().int(), date: GameDate, kind: z.enum(['welcome', 'scripts', 'production', 'campaign', 'opening', 'results', 'money', 'board', 'agent', 'rights', 'story', 'deal', 'tv', 'awards']),
    title: z.string(), body: z.string(), filmId: z.string().optional(), incidentId: z.string().optional(), attention: z.boolean(), boardStrike: z.boolean().optional(),
    agentId: z.string().optional(), offerId: z.string().optional(), personId: z.string().optional(),
  })),
  desk: z.object({ offers: z.array(z.lazy(() => OfferSchema)), arrived: GameDate }),
  development: z.array(z.lazy(() => OfferSchema.extend({
    work: z.object({ kind: z.enum(['notes', 'rewrite']), due: z.number().int() }).optional(), read: z.boolean().optional(), drafts: z.number().int().optional(),
    announced: z.number().int().optional(), characters: z.record(z.string(), z.string()).optional(), fans: z.record(z.string(), z.lazy(() => FanPicks)).optional(),
    bought: GameDate, commissioned: z.boolean().optional(), about: z.lazy(() => SubjectFields).optional(), director: z.object({ id: z.string(), fee: z.number() }).optional(),
  }))),
  characters: z.object({
    made: z.array(z.object({
      id: z.string(), name: z.string(), archetype: Character.shape.archetype, gender: z.enum(['male', 'female']).optional(), playingAge: z.object({ min: z.number().int(), max: z.number().int() }).optional(),
      traits: z.array(z.string()), description: z.string(), since: z.number().int(), from: z.object({ filmId: z.string(), as: z.string() }).optional(),
    })),
    events: z.array(z.object({ characterId: z.string(), status: z.enum(CHARACTER_STATUS), week: z.number().int(), filmId: z.string(), title: z.string() })),
    next: z.number().int(),
  }).optional(),
  planned: z.boolean().optional(),
  projects: z.array(z.lazy(() => OfferSchema.extend({
    planId: z.string(), release: GameDate, directorId: z.string().optional(), partners: z.array(z.string()), arrived: GameDate, paid: z.literal(true).optional(),
    cast: z.array(z.object({ personId: z.string(), role: z.enum(['lead', 'co_lead', 'supporting', 'ensemble', 'cameo', 'voice']), characterId: z.string().optional(), partId: z.string().optional(), as: z.string().optional() })),
  }))).optional(),
  moved: z.array(z.object({ planId: z.string(), studioId: z.string(), year: z.number().int(), week: z.number().int() })).optional(),
  taken: z.array(z.string()).optional(),
  decisions: z.array(z.object({
    week: z.number().int(), by: z.enum(['you', 'rival', 'scenario']), do: z.enum(['cast', 'crew', 'cancel', 'pass', 'move', 'studio', 'make', 'show', 'universe', 'owner']), filmId: z.string(), title: z.string(),
    was: z.string().optional(), now: z.string().optional(), scenario: z.string().optional(),
  })).optional(),
  bids: z.array(z.object({ planId: z.string(), level: z.enum(['low', 'ask', 'high']), price: z.number(), week: z.number().int() })).optional(),
  settings: z.object({
    submissions: z.enum(['on', 'focus', 'off']).optional(),
    agents: z.enum(['often', 'normal', 'off']).optional(),
    history: z.enum(['historical', 'realistic', 'chaos']).optional(),
    characterRights: z.enum(['on', 'off']).optional(),
    publicDomain: z.enum(['follow', 'freeze']).optional(),
    difficulty: z.object({
      preset: z.enum(['easy', 'normal', 'hard', 'custom']), cash: z.number().positive(), rivals: z.enum(['low', 'normal', 'high']), events: z.number().min(0),
      scandals: z.enum(['off', 'normal', 'high']), patience: z.enum(['patient', 'normal', 'impatient']), hiddenStats: z.enum(['wide', 'normal', 'narrow', 'shown']),
      net: z.enum(['none', 'standard', 'big']), firing: z.enum(['never', 'warned', 'zero']), freePlay: z.boolean(), jobSecurity: z.boolean(), stars: z.enum(['usual', 'scarce']).optional(),
    }).optional(),
  }).optional(),
  finance: z.object({ debt: z.number(), bailoutUsed: z.boolean(), weeksBelow: z.number().int(), full: z.boolean().optional() }).optional(),
  over: z.object({ reason: z.enum(['fired', 'bankrupt']), date: GameDate, text: z.string() }).optional(),
  focusLearned: z.record(z.string(), z.number()).optional(),
  commissions: z.array(z.object({
    id: z.string(), genre: z.string(), scope: z.enum(['small', 'standard', 'big']), director: z.object({ id: z.string(), fee: z.number() }).optional(),
    fee: z.number(), ordered: GameDate, title: z.string().optional(), due: z.number().int(), about: z.lazy(() => SubjectFields).optional(), rush: z.enum(['paid', 'fast']).optional(),
  })).optional(),
  verdicts: z.array(z.object({ characterId: z.string(), personId: z.string(), value: z.number(), week: z.number().int(), title: z.string() })).optional(),
  screenTests: z.array(z.string()).optional(),
  fanCalls: z.array(z.lazy(() => z.object({ ...FanCastFields, filmId: z.string(), title: z.string(), week: z.number().int(), right: z.boolean().optional(), away: z.literal(true).optional() }))).optional(),
  deals: z.array(z.object({
    id: z.string(), personId: z.string(), films: z.number().int(), years: z.number().int(), fee: z.number(), step: z.number(), characterId: z.string().optional(), used: z.number().int(),
    signed: z.number().int(), until: z.number().int(), advance: z.number(), state: z.enum(['open', 'done', 'ended', 'bought_out', 'lapsed']), paidOut: z.number().optional(),
    offer: z.object({ studioId: z.string(), fee: z.number(), by: z.number().int() }).optional(), goes: z.string().optional(), request: z.object({ fee: z.number(), by: z.number().int() }).optional(), asked: z.literal(true).optional(),
  })).optional(),
  rivalDeals: z.array(z.object({ personId: z.string(), studioId: z.string(), until: z.number().int() })).optional(),
  grudges: z.array(z.string()).optional(),
  tv: z.object({
    next: z.number().int(), known: z.array(z.string()), flows: z.array(z.object({ week: z.number().int(), amount: z.number(), showId: z.string(), ahead: z.literal(true).optional() })),
    shows: z.array(z.object({
      id: z.string(), planId: z.string().optional(), title: z.string(), genre: z.string(), minutes: z.union([z.literal(30), z.literal(60)]), premise: z.string(), networkId: z.string(), runnerId: z.string().optional(), regulars: z.array(z.string()), characters: z.record(z.string(), z.string()).optional(), scale: z.number(),
      state: z.enum(['pilot', 'passed', 'ordered', 'air', 'waiting', 'over']), answer: z.number().int().optional(), price: z.number(), ending: z.literal(true).optional(), revived: z.literal(true).optional(), shift: z.number().optional(), film: z.literal(true).optional(), moved: z.literal(true).optional(),
      why: z.enum(['passed', 'cancelled', 'pulled', 'ended']).optional(), sold: z.number().int(), made: z.number().int(), ask: z.number().int().optional(), trying: z.object({ networkId: z.string(), week: z.number().int() }).optional(), farewell: z.object({ order: z.number().int(), week: z.number().int() }).optional(), sure: z.literal(true).optional(),
      seasons: z.array(z.object({ n: z.number().int(), order: z.number().int(), start: z.number().int(), quality: z.number(), level: z.array(z.number()), viewers: z.number().optional(), cost: z.number(), income: z.number(), pulled: z.literal(true).optional(), asked: z.number().int().optional(), extra: z.number().optional(), full: z.number().int().optional(), settled: z.literal(true).optional(), who: z.array(z.string()).optional(),
        moments: z.array(z.object({ kind: z.enum(['guest', 'crossover', 'death', 'cliffhanger', 'leads_into']), ep: z.number().int(), who: z.string().optional(), with: z.string().optional(), personId: z.string().optional(), fee: z.number().optional(), done: z.literal(true).optional() })).optional() })),
    })),
  }).optional(),
  talks: z.array(z.object({ personId: z.string(), rounds: z.number().int(), week: z.number().int(), coolUntil: z.number().int().optional() })).optional(),
  universes: z.object({ next: z.number().int(), apart: z.array(z.string()), own: z.array(z.object({ id: z.string(), name: z.string(), worlds: z.array(z.string()),
    phases: z.array(z.object({ name: z.string(), entries: z.array(z.object({ title: z.string(), year: z.number().int(), madeAs: z.string().optional() })) })) })) }).optional(),
  canon: z.object({
    bonds: z.array(z.object({ a: z.string(), b: z.string(), kind: z.string(), week: z.number().int(), title: z.string() })),
    promises: z.array(z.object({
      id: z.string(), filmId: z.string(), title: z.string(), text: z.string(), characters: z.array(z.string()), made: z.number().int(), due: z.number().int(),
      state: z.enum(['open', 'kept', 'broken']), by: z.string().optional(), week: z.number().int().optional(), forgiven: z.literal(true).optional(),
    })),
  }).optional(),
  rightsUsed: z.record(z.string(), z.number().int()).optional(),
  rivalUses: z.array(z.object({ filmId: z.string(), propertyId: z.string(), characterId: z.string(), as: z.string(), title: z.string(), rushed: z.literal(true).optional() })).optional(),
  grants: z.array(z.object({ key: z.string(), propertyId: z.string(), kind: z.enum(['license', 'owned', 'loan', 'shared', 'coproduction']), media: z.literal('television').optional(), characters: z.array(z.string()).optional(), share: z.number().optional(), with: z.string().optional(), from: z.number().int(), until: z.number().int().optional(), films: z.number().int().optional(), made: z.array(z.string()), paid: z.number() })).optional(),
  holders: z.record(z.string(), z.object({ score: z.number(), notes: z.array(z.object({ week: z.number().int(), by: z.number(), text: z.string() })) })).optional(),
  owners: z.record(z.string(), z.string()).optional(),
  rivalGrants: z.array(z.object({ key: z.string(), propertyId: z.string(), studioId: z.string(), kind: z.literal('license'), from: z.number().int(), until: z.number().int(), films: z.number().int(), made: z.array(z.string()) })).optional(),
  auctions: z.array(z.object({ propertyId: z.string(), kind: z.enum(['license', 'owned']), films: z.number().int(), years: z.number().int(), fee: z.number(), ask: z.number(), closes: z.number().int(), rivals: z.array(z.string()) })).optional(),
  rightsOffers: z.array(z.object({ id: z.string(), propertyId: z.string(), studioId: z.string(), fee: z.number(), by: z.number().int(), buy: z.boolean().optional() })).optional(),
  rightsTalks: z.array(z.object({ propertyId: z.string(), rounds: z.number().int(), week: z.number().int(), coolUntil: z.number().int().optional() })).optional(),
  commissionCounter: z.number().int().min(0).optional(),
  ledger: z.array(z.object({ year: z.number().int(), spent: z.number(), marketing: z.number(), overhead: z.number(), theatrical: z.number(), ancillary: z.number(), interest: z.number().optional(), tvIn: z.number().optional(), tvOut: z.number().optional(), rerunsAhead: z.number().optional() })),
  cashLog: z.array(z.object({ week: z.number().int(), cash: z.number(), totals: z.array(z.number()) })).optional(),
  nextId: z.number().int().min(1),
  agents: z.object({
    offers: z.array(z.object({
      id: z.string(), agentId: z.string(), kind: z.enum(['client', 'part', 'newcomer', 'package', 'script']), week: z.number().int(), until: z.number().int(),
      people: z.array(z.string()), genre: z.string(), scriptId: z.string().optional(), script: z.lazy(() => OfferSchema).optional(),
      answer: z.enum(['interested', 'taken', 'passed', 'ignored', 'dropped', 'lost']).optional(), answered: z.number().int().optional(), lostTo: z.string().optional(),
    })),
    claims: z.array(z.object({ agentId: z.string(), personId: z.string(), trait: z.enum(['professionalism', 'consistency', 'ego', 'leakRisk']), week: z.number().int() })),
    record: z.record(z.string(), z.object({ taken: z.number(), passed: z.number(), ignored: z.number(), dropped: z.number(), right: z.number(), wrong: z.number() })),
    next: z.number().int().min(1),
  }).optional(),
  gossip: z.object({
    reliability: z.record(z.string(), z.number()),
    record: z.record(z.string(), z.array(z.object({ year: z.number().int(), called: z.number().int(), missed: z.number().int() }))),
    rumors: z.array(z.object({
      id: z.string(), week: z.number().int(), sourceId: z.string(), kind: z.enum(['set', 'rival', 'casting', 'behaviour', 'date', 'award']),
      claim: z.string(), subject: z.string(), about: z.string().optional(), what: z.string(), text: z.string(), settleBy: z.number().int(),
      settled: z.enum(['called', 'missed']).optional(), settledWeek: z.number().int().optional(), leak: z.boolean().optional(), truth: z.boolean().optional(),
    })),
    next: z.number().int().min(1),
  }).optional(),
  board: z.object({
    confidence: z.number(), ratchet: z.number(), year: z.number().int(),
    opened: z.number().int().optional(), proposed: z.array(z.object({ id: z.string(), kind: z.enum(['profit', 'cash', 'slate', 'hit', 'prestige', 'genre_profit', 'genre_hit', 'rival', 'award']), group: z.enum(['money', 'output', 'brand']), weight: z.number(), target: z.number(), genres: z.array(z.string()), rival: z.string().optional(), text: z.string() })), goals: z.array(z.object({ id: z.string(), kind: z.enum(['profit', 'cash', 'slate', 'hit', 'prestige', 'genre_profit', 'genre_hit', 'rival', 'award']), group: z.enum(['money', 'output', 'brand']), weight: z.number(), target: z.number(), genres: z.array(z.string()), rival: z.string().optional(), text: z.string() })), struck: z.string().optional(), cashLow: z.number(),
    history: z.array(z.object({
      year: z.number().int(), confidence: z.number(), struck: z.string().optional(), profit: z.number().optional(),
      goals: z.array(z.object({ id: z.string(), kind: z.string(), target: z.number(), met: z.boolean(), actual: z.number() })),
    })),
    thinIce: z.boolean().optional(),
    cushion: z.object({ cash: z.number(), year: z.number().int() }).optional(),
  }).optional(),
});

const FilmRecordSchema = z.object({
  id: z.string(), title: z.string(), year: z.number().int(), week: z.number().int(), studioId: z.string(), genre: z.string(),
  rating: Rating, budget: z.number(), opening: z.number(), domestic: z.number(), international: z.number(),
  criticScore: z.number(), audienceScore: z.number(), legacy: z.number(), minutes: z.number().optional(), franchiseId: z.string().optional(),
  credits: z.array(z.object({ personId: z.string(), role: CreditRole, characterId: z.string().optional(), as: z.string().optional(), fee: z.number().optional() })),
  source: z.enum(['player', 'background']), planId: z.string().optional(),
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
    awardId: z.string(), category: z.string(), year: z.number().int(), filmId: z.string().optional(), personId: z.string().optional(), film: z.string().optional(), person: z.string().optional(), won: z.boolean(),
  })),
  chronicle: z.object({
    weekly: z.array(z.object({ date: GameDate, kind: z.enum(['headline', 'inbox', 'hype', 'event']), text: z.string(), refs: z.array(z.string()).optional() })),
    years: z.array(z.object({ year: z.number().int(), entryCounts: z.record(z.string(), z.number()), highlights: z.array(z.string()) })),
  }),
  whatIf: z.object({
    scenarios: z.array(z.object({ id: z.string(), name: z.string() })),
    /** Planned films as they now stand; null = it won't be made. */
    planned: z.record(z.string(), PlannedFilm.nullable()),
    /** Finished films as they turned out here; null = it was never made. */
    films: z.record(z.string(), Film.nullable()),
  }).optional(),
});
export type SaveWorld = z.infer<typeof WorldSchema>;
/** What scenarios (and, later, rivals) decided differently. Whole records, so a save still loads when the mod is gone. */
export type WhatIf = NonNullable<SaveWorld['whatIf']>;

export const emptyWorld = (): SaveWorld => ({ people: { actors: [], directors: [] }, films: [], awards: [], chronicle: { weekly: [], years: [] } });

/**
 * What a save list needs to show, without opening the save: written beside each save by the
 * platform's save store. Optional, so older saves still load (they're listed by reading them once).
 */
const SummarySchema = z.object({
  /** One id per game (its save seed): a game's autosaves and named saves share it. */
  gameId: z.string(),
  studioId: z.string(),
  studioName: z.string(),
  year: z.number().int(),
  week: z.number().int(),
  cash: z.number(),
  films: z.number().int(),
  headline: z.string().optional(),
  /** The newest opening, for the main menu: its star's id finds the photo. */
  opening: z.object({ title: z.string(), weekend: z.number(), year: z.number().int(), critics: z.number(), audience: z.number(), starId: z.string().optional() }).optional(),
  /** Films between greenlight and release. */
  making: z.number().int().optional(),
  confidence: z.number().optional(),
  /** The universe's name, when it isn't the base pack's. */
  universe: z.string().optional(),
  kind: z.enum(['auto', 'named', 'imported']),
  /** The player's name for a named save. */
  name: z.string().optional(),
});
export type SaveSummary = z.infer<typeof SummarySchema>;

const SaveFileSchema = z.object({
  format: z.literal(SAVE_FORMAT),
  version: z.number().int().min(1),
  /** When it was saved (ISO time, supplied by the platform: the engine has no clock). */
  savedAt: z.string(),
  /** Shown in save lists, e.g. "Ninth Circle Films, Nov 1987". */
  label: z.string(),
  packs: z.array(z.object({ id: z.string(), version: z.string() })),
  /** The universe the game is played in (a pack id). Absent = the base pack. */
  universe: z.string().optional(),
  summary: SummarySchema.optional(),
  play: PlaySaveSchema,
  world: WorldSchema,
});

/** A save file. The schema checks it; the play section is typed as the engine's own PlaySave. */
export type SaveFile = Omit<z.infer<typeof SaveFileSchema>, 'play'> & { play: PlaySave };

/** version n → n+1. Each takes the raw object of version n and returns version n+1. */
const MIGRATIONS: Record<number, (raw: Record<string, unknown>) => Record<string, unknown>> = {
  // Format 1 (browser autosave, step 5) had no world section.
  1: (raw) => ({ ...raw, version: 2, world: emptyWorld() }),
  // Format 2 (step 5 desk) had no weekly game: nothing in production, nothing owed, an empty desk.
  2: (raw) => {
    const play = raw.play as Record<string, unknown>;
    return {
      ...raw, version: 3,
      play: { ...play, slate: [], bookings: [], flows: [], inbox: [], desk: { offers: [], arrived: play.date }, ledger: [], nextId: 1 },
    };
  },
  // Format 3 (step 6) had one timing for every film: pre-production 6 weeks, shooting to week 20,
  // post until 4 weeks before release. Films under way keep that timing; nothing is in development.
  3: (raw) => {
    const absWeek = (d: GameDateT) => d.year * 52 + (d.week - 1);
    const play = raw.play as Record<string, unknown> & { slate?: { greenlit: GameDateT; release: GameDateT }[] };
    const slate = (play.slate ?? []).map((p) => {
      const g = absWeek(p.greenlit);
      const wrap = g + 20;
      return { ...p, schedule: { shootStart: g + 6, wrap, ready: Math.max(wrap, absWeek(p.release) - 4) } };
    });
    return { ...raw, version: 4, play: { ...play, slate, development: [] } };
  },
};

export class SaveError extends Error {}

export function packList(packs: readonly LoadedPack[]): SaveFile['packs'] {
  return packs.filter((p) => p.status === 'loaded').sort((a, b) => a.order - b.order).map((p) => ({ id: p.manifest.id, version: p.manifest.version }));
}

const universeOfPacks = (packs: readonly LoadedPack[]) => {
  const u = packs.find((p) => p.status === 'loaded' && p.manifest.universe)?.manifest.id;
  return u ? { universe: u } : {};
};

/** The universe a raw save needs loaded before it can be read. */
export const saveUniverse = (raw: unknown): string => {
  const u = (raw as { universe?: unknown } | null)?.universe;
  return typeof u === 'string' ? u : 'base';
};

export function toSaveFile(
  play: PlaySave, packs: readonly LoadedPack[], savedAt: string, label: string, world: SaveWorld = emptyWorld(), summary?: SaveSummary,
): SaveFile {
  // A deep copy, so later play can't change a save that is waiting to be written.
  const copy = JSON.parse(JSON.stringify({ play, world })) as { play: PlaySave; world: SaveWorld };
  return { format: SAVE_FORMAT, version: SAVE_VERSION, savedAt, label, packs: packList(packs), ...universeOfPacks(packs), ...(summary ? { summary } : {}), ...copy };
}

/** A summary for a save made from this game state (for saves that were written without one). */
function lastOpening(play: PlaySave): SaveSummary['opening'] {
  const week = (d: GameDateT) => d.year * 52 + d.week;
  const all = [
    ...play.slate.flatMap((p) => (p.result ? [{ at: p.release, title: p.pitch.script.title, weekend: p.result.boxOffice.openingWeekend, critics: p.result.criticScore, audience: p.result.audienceScore, starId: p.cast.find((c) => c.role === 'lead' || c.role === 'voice')?.personId }] : [])),
    ...play.films.map((f) => ({ at: f.release, title: f.title, weekend: f.openingWeekend, critics: f.criticScore, audience: f.audienceScore, starId: f.leadIds[0] })),
  ];
  if (!all.length) return undefined;
  const { at, starId, ...f } = all.reduce((a, b) => (week(b.at) > week(a.at) ? b : a));
  return { ...f, weekend: Math.round(f.weekend), critics: Math.round(f.critics), audience: Math.round(f.audience), year: at.year, ...(starId ? { starId } : {}) };
}

export function summarize(play: PlaySave, world: SaveWorld, studioName: string, kind: SaveSummary['kind'], name?: string): SaveSummary {
  const headline = [...world.chronicle.weekly].reverse().find((e) => e.kind === 'headline')?.text;
  const opening = lastOpening(play);
  return {
    gameId: play.saveSeed, studioId: play.studioId, studioName, year: play.date.year, week: play.date.week, cash: Math.round(play.cash),
    films: play.films.length, ...(headline ? { headline } : {}), ...(opening ? { opening } : {}),
    making: play.slate.filter((p) => !p.result).length, ...(play.board ? { confidence: Math.round(play.board.confidence) } : {}), kind, ...(name ? { name } : {}),
  };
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
  if (!raw || typeof raw !== 'object' || (raw as { format?: unknown }).format !== SAVE_FORMAT) throw new SaveError('Not a save from this game.');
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

  const have = universeOfPacks(loadedPacks).universe ?? 'base';
  if (saveUniverse(parsed.data) !== have) throw new SaveError(`This save is played in the universe "${saveUniverse(parsed.data)}", which isn't loaded.`);
  const warnings: string[] = [];
  const now = new Map(packList(loadedPacks).map((p) => [p.id, p.version]));
  for (const p of parsed.data.packs) {
    const cur = now.get(p.id);
    if (cur === undefined) warnings.push(`Made with the pack "${p.id}", which isn't loaded. Things from it will be missing.`);
    else if (cur !== p.version) warnings.push(`Made with "${p.id}" ${p.version}; you have ${cur}. Some details may differ.`);
  }
  for (const id of now.keys()) if (!parsed.data.packs.some((p) => p.id === id)) warnings.push(`The pack "${id}" wasn't part of this save; its content joins the world now.`);
  const save = parsed.data as unknown as SaveFile;
  // Goals keep the wording they were set with; saves from before the fix say "Pictures's".
  const board = save.play.board;
  for (const g of [...(board?.proposed ?? []), ...(board?.goals ?? [])]) g.text = tidyPossessive(g.text);
  for (const i of save.play.inbox ?? []) if (typeof i.body === 'string') i.body = tidyPossessive(i.body);
  return { save, warnings };
}

/** One row of a save list: what the store keeps beside the save. */
export interface SaveListing {
  slot: string;
  label: string;
  savedAt: string;
  summary?: SaveSummary;
}

/**
 * A listing read from a whole save (one written before listings existed, or dropped into the folder).
 * Builds the summary from the save itself when it has none.
 */
export function listingFromSave(slot: string, raw: unknown): SaveListing {
  const s = (raw ?? {}) as Partial<SaveFile> & { play?: Partial<PlaySave> };
  const label = s.label ?? slot;
  const p = s.play;
  const summary: SaveSummary | undefined = s.summary ?? (p?.date && p.studioId && p.saveSeed ? {
    gameId: p.saveSeed, studioId: p.studioId, studioName: label.split(',')[0]!, year: p.date.year, week: p.date.week,
    cash: Math.round(p.cash ?? 0), films: p.films?.length ?? 0, kind: 'auto',
  } : undefined);
  return { slot, label, savedAt: s.savedAt ?? '', ...(summary ? { summary } : {}) };
}

/** The listing a store writes beside a save (a summary is built from the save if it has none). */
export const listingOf = (slot: string, save: SaveFile): SaveListing =>
  save.summary ? { slot, label: save.label, savedAt: save.savedAt, summary: save.summary } : listingFromSave(slot, save);

/** Where saves live. The browser build uses IndexedDB; the desktop build uses files. */
export interface SaveStore {
  /** Every save, read from the listings stored beside them (older saves without one are read in full). */
  list(): Promise<SaveListing[]>;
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
    ? withTalent(whatIfContext(packBase, world.whatIf), { actors: world.people.actors as Actor[], directors: world.people.directors as Director[] })
    : whatIfContext(packBase, world.whatIf);
  const history = seedHistoryFromPacks(whatIfContext(packBase, world.whatIf).db, play.startYear);
  addFilms(history, world.films as FilmRecord[]);
  history.awards.push(...world.awards);
  return { base, play, history, chronicle: world.chronicle as Chronicle };
}
