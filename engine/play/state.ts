import type { FilmPartner, Stake } from './cofinance';
import type { Prep } from '../model/production';
import type { StoryCard } from '../sim/story';
import type { StoryReport } from './storyplay';
import type { PlayerCharacter } from './player';
import type { Deal, RivalDeal, Talks } from './contracts';
import type { Homework } from './links';
import type { UniversesState } from './shared';
import type { Auction, RightsOffer, RivalGrant, RivalUse } from './rightsMarket';
import type { BoughtGrant, HolderView, RightsTalks } from './rightsDeals';
import type { TvState } from './tv';
import type { Canon } from './canon';
import type { FanTake, Verdict } from './portrayal';
import type { FanCall, FanCast, FanPick } from './fanCasting';
import type { CharactersState } from './characters';
import type { BigWeekend } from '../world/peopleRecords';
import type { CashNote } from './books';
import type { Campaign } from './campaign';
import type { PlatformRun, ReleasePattern } from './pattern';
import type { FestivalEntry, Notices } from './festivals';
import type { AwardSeason } from './awards';
import type { ContentChoice } from '../sim/ratings';
import type { Difficulty } from './difficulty';
import type { FinanceState } from '../sim/finance';
import type { BoardState } from '../sim/board';
import type { AgentsState } from './agents';
import type { GossipState } from './gossip';
import type { Schedule } from './schedule';
import type { Incident } from './incidents';
/**
 * The play section of a save: everything about the player's studio that changes week to week.
 * Pack content is never copied in; people and films are referred to by id.
 */
import type { CreditRole } from '../model/entities';
import type { CastSlot } from '../model/production';
import type { DiscoveredStats, GameDate, StatChange } from '../model/world';
import type { FilmResult } from '../sim/film';
import type { Pitch } from '../sim/pitch';

/** One finished film, as the studio's own record of it. */
export interface MadeFilm {
  /** The production it came from (weekly game only). */
  id?: string;
  title: string;
  genre: string;
  /** The moments in it, once a booked story counts (sim/storyscore.ts): audiences tire of them. */
  moments?: string[];
  /** How its story went down. */
  told?: StoryReport;
  /** Its rating (step 8b; absent on films made before ratings). */
  rating?: string;
  /** Its running time in minutes, when it is known. */
  minutes?: number;
  release: GameDate;
  leadIds: string[];
  directorId: string;
  criticScore: number;
  audienceScore: number;
  openingWeekend: number;
  worldwide: number;
  cost: number;
  profit: number;
  roi: number;
  verdict: string;
  legacy: number;
  /** Weekly game only: the run and where the money came from, for the results screen. */
  weekly?: number[];
  domestic?: number;
  international?: number;
  theatrical?: number;
  ancillary?: number;
  /** Why it did what it did, in plain words (from explainResult). */
  why?: { text: string; tone: 'good' | 'bad' }[];
  /** Cost lines, legs, the critics' reviews and what happened behind the scenes (weekly game only). */
  costs?: { script: number; production: number; fees: number; marketing: number };
  legs?: number;
  /** How front-loaded runs were that year, if they were (legs are that much shorter). */
  front?: number;
  /** The releasing studio's cut, already taken from the income. */
  cut?: number;
  /** The studio that shared the film with us, its share and what it paid in. */
  partner?: FilmPartner;
  /** What partners in the rights took of the rest. */
  rightsCut?: number;
  /** The festival whose top prize it won. */
  prize?: string;
  reviews?: { criticId: string; score: number; quote: string }[];
  notes?: { text: string; tone: 'good' | 'bad' | 'learn' | 'plain' }[];
  /** Live production: the production log, kept as plain lines. */
  shoot?: string[];
}

/** A script offered to the studio: the pitch, what the writer asks, what it needs to shoot. */
export interface PitchOffer {
  pitch: Pitch;
  price: number;
  budgetNeeded: number;
}

/** One of the studio's own planned films, ready to greenlight as it stands or to change (engine/play/own.ts). */
export interface StudioProject extends PitchOffer {
  planId: string;
  /** The date it was planned for. */
  release: GameDate;
  directorId?: string;
  /** The people attached, in billing order; the smaller parts may still be open. */
  cast: CastSlot[];
  partners: string[];
  arrived: GameDate;
  /** Won from another studio at a price already paid (price is what we paid). */
  paid?: true;
}

/** A planned film that has changed hands: a rival makes it, for this date. */
export interface MovedFilm { planId: string; studioId: string; year: number; week: number }
export type BidLevel = 'low' | 'ask' | 'high';
/** Our offer for a rival's film; the answer comes next week. */
export interface Bid { planId: string; level: BidLevel; price: number; week: number }

/** A person committed to a film for a span of weeks (absolute weeks, from inclusive, to exclusive). */
export interface Booking {
  personId: string;
  from: number;
  to: number;
  filmId: string;
  title: string;
  studioId: string;
  role: CreditRole;
  /** A rival's part beyond the principal cast (casting.rivalCasts): doesn't use up the rivals' hiring share. */
  extra?: boolean;
  /** Not a film: a date someone under a deal keeps open for us (play/contracts.ts). */
  hold?: true;
}

/** Money that moves on a later week: marketing goes out before release, rentals come in after. */
export interface CashFlow {
  week: number;
  amount: number;
  kind: 'marketing' | 'theatrical' | 'ancillary';
  filmId: string;
  /** For a film that isn't ours: one we hold a share of. */
  title?: string;
}

export type InboxKind = 'welcome' | 'scripts' | 'production' | 'campaign' | 'opening' | 'results' | 'money' | 'board' | 'agent' | 'rights' | 'story' | 'deal' | 'tv' | 'awards';

export interface InboxItem {
  id: number;
  date: GameDate;
  kind: InboxKind;
  title: string;
  body: string;
  filmId?: string;
  /** A shoot problem waiting for a decision (live production): its id on the film. */
  incidentId?: string;
  /** Stops "sim until something needs me". */
  attention: boolean;
  /** A letter from an agent: who wrote, and the offer it carries. */
  agentId?: string;
  /** Memos about a person's deal. */
  personId?: string;
  offerId?: string;
  /** The board's yearly proposals, waiting for you to strike one. */
  boardStrike?: boolean;
}

/** One line of a film's production log: what happened on set, who was involved, and whether the press heard. */
export interface LogLine {
  week: number;
  text: string;
  people: string[];
  known: 'studio' | 'press';
}

/** A film's results as kept while it plays in theaters (the full result minus the competitor list). */
export type StoredResult = Omit<FilmResult, 'competitors'>;

/** A greenlit film, from pre-production to the end of its theatrical run. */
export interface Production {
  id: string;
  pitch: Pitch;
  directorId: string;
  cast: CastSlot[];
  budget: number;
  beatIds: string[];
  /** The story as booked, when the script's own draft was changed (sim/story.ts). */
  story?: StoryCard;
  /** Content levels chosen at greenlight (step 8b); omitted = the genre's usual content. */
  content?: ContentChoice;
  marketing: number;
  greenlit: GameDate;
  release: GameDate;
  /** Shoot, wrap and end of post, in absolute weeks (engine/play/schedule.ts). */
  schedule: Schedule;
  costs: { script: number; production: number; fees: number; marketing: number };
  /** Live production (step 2, when production.incidents.enabled): the shoot's problems, rolled at greenlight. */
  incidents?: Incident[];
  /** Held inside the production budget; `used` grows with every overrun or paid fix. Refunded at the wrap. */
  contingency?: { held: number; used: number; refunded?: number };
  /** Step 3: marketing spent on a campaign for a date the film then missed. Counts as a cost, buys nothing. */
  marketingWaste?: number;
  /** Step 8c: hype, trailer and press tours. Absent on films greenlit before it: a normal campaign. */
  campaign?: Campaign;
  /** How it opens, when not wide everywhere (play/pattern.ts), and how its first cities went. */
  pattern?: ReleasePattern;
  platform?: PlatformRun;
  /** The festival it was entered in (play/festivals.ts), and the reviews once it has premiered there. */
  festival?: FestivalEntry;
  notices?: Notices;
  /** Overseas opens some weeks after home (play/run.ts). Absent: the same day. */
  overseas?: 'later';
  /** Paying to hold its screens each week, the weeks held so far and what they cost. */
  holding?: boolean;
  held?: number;
  heldCost?: number;
  /** What happened on set, for the results screen and (later) the gossip column. */
  log?: LogLine[];
  /** Choices before the shoot and what they added to the cost (sim/prep.ts). */
  prep?: Prep;
  prepCost?: number;
  /** Another studio's share of it (play/cofinance.ts). */
  partner?: FilmPartner;
  /** The edit (play/edit.ts): whose cut opens, and whether scenes were cut for a milder rating. */
  cut?: 'director' | 'studio';
  trimmed?: true;
  /** Settlements and scenes shot again after replacing people (play/replace.ts). */
  replaceCost?: number;
  /** personId → the lead fee agreed in a deal, for people hired under one. */
  dealFees?: Record<string, number>;
  /** How much it leans on the title before it (play/links.ts). Absent: better if you've seen it. */
  homework?: Homework;
  /** Hype points from that title, brought up to date weekly. Absent while links are off. */
  linked?: number;
  /** What its known characters pull, 0–100 (play/rightsDeals.ts). */
  known?: number;
  /** What being a version of a public work does to it, and what we paid to sell ours as the official one. */
  version?: { open: number; audience: number };
  official?: number;
  /** The part of its earnings that goes to whoever shares or releases its characters. */
  rightsCut?: number;
  /** What fans made of a pool character's casting, on the day. */
  fans?: FanTake;
  /** The names fans pushed for its best-loved character, and what they make of who got the part. */
  fanCast?: FanCast;
  /** How its story went down, from release week. */
  told?: StoryReport;
  /** Set on release week. */
  result?: StoredResult;
}

/** A script the studio bought and is holding in development (paid for; greenlit later or never). */
export interface HeldScript extends PitchOffer {
  bought: GameDate;
  /** Out with a reader or a writer until an absolute week (play/drafts.ts), whether this draft has been read closely, and rewrites so far. */
  work?: { kind: 'notes' | 'rewrite'; due: number };
  read?: boolean;
  drafts?: number;
  /** Written to order rather than bought off the desk. */
  commissioned?: boolean;
  /** What it was ordered to be about. */
  about?: Subject;
  /** Developed with this director: their fee was locked when the script was ordered. */
  director?: { id: string; fee: number };
  /** Fan casting: the week we said who the film is about, who plays in it, and the names fans push for each character. */
  announced?: number;
  characters?: Record<string, string>;
  fans?: Record<string, FanPick[]>;
}

export type Submissions = 'on' | 'focus' | 'off';
/** How often agents write in this game. */
export type AgentLetters = 'often' | 'normal' | 'off';

export interface GameOver {
  reason: 'fired' | 'bankrupt';
  date: GameDate;
  text: string;
}
export type SubjectKind = 'solo' | 'sequel' | 'reboot' | 'team_up' | 'crossover';
/** Known characters a script is written for, the lead first. */
export interface Subject { kind: SubjectKind; characters: string[] }
export type CommissionScope = 'small' | 'standard' | 'big';

/** A script being written to order. It holds a development slot until it arrives. */
export interface Commission {
  id: string;
  genre: string;
  scope: CommissionScope;
  director?: { id: string; fee: number };
  fee: number;
  ordered: GameDate;
  /** Absolute week the script arrives. */
  due: number;
  /** The title we asked for. Left out: the writers pick one. */
  title?: string;
  about?: Subject;
  rush?: 'paid' | 'fast';
}

/** Money by calendar year, as it actually moved. */
export interface LedgerYear {
  year: number;
  /** Scripts, production budgets and fees, paid at greenlight. */
  spent: number;
  marketing: number;
  overhead: number;
  theatrical: number;
  ancillary: number;
  /** Interest paid on the credit line (step 8a). */
  interest?: number;
  /** Television: what networks and reruns paid, and what the shows cost. */
  tvIn?: number;
  tvOut?: number;
  /** For the board only (board.rerunsWhenSold): reruns sold this year and still to be paid, less money that came in for reruns it counted before. */
  rerunsAhead?: number;
}

/** How closely rivals keep to the universe's planned films. */
export type WorldHistory = 'historical' | 'realistic' | 'chaos';

export interface Decision {
  /** Absolute week it was decided. */
  week: number;
  by: 'you' | 'rival' | 'scenario';
  do: 'cast' | 'crew' | 'cancel' | 'pass' | 'move' | 'studio' | 'make' | 'show' | 'universe' | 'owner';
  filmId: string;
  title: string;
  /** People, studios or dates, as words. */
  was?: string;
  now?: string;
  /** The scenario's id. */
  scenario?: string;
}

export interface PlaySave {
  saveSeed: string;
  studioId: string;
  startYear: number;
  /** The current week. */
  date: GameDate;
  cash: number;
  statChanges: StatChange[];
  discovered: DiscoveredStats;
  films: MadeFilm[];
  /** Counts pitch desks offered, so every offer is new but reproducible from the seed. */
  pitchCounter: number;
  /** Rivals release the universe's planned films. Set when the game begins, so games already in play keep their calendar. */
  planned?: boolean;
  /** Rivals' shows follow the renewal rules from this season year on. Set when the game begins, or a year ahead in a game already in play. */
  rivalRenewals?: number;
  /** The studio's own planned films waiting for a decision. */
  projects?: StudioProject[];
  /** Planned films rivals now make, planned films we won from rivals, and our offers waiting for an answer. */
  moved?: MovedFilm[];
  taken?: string[];
  bids?: Bid[];
  /** Where this world differs from what was planned: one line each (docs/proposals/what-if.md). */
  decisions?: Decision[];
  // ─── Weekly game (save format 3) ───
  slate: Production[];
  bookings: Booking[];
  /** Our shares of rivals' films (play/cofinance.ts). */
  stakes?: Stake[];
  /** Directors who won't work with us until an absolute week (play/edit.ts). */
  sour?: Record<string, number>;
  flows: CashFlow[];
  inbox: InboxItem[];
  /** Awards our films won at the ceremonies held in each year. */
  awardWins?: Record<string, number> | undefined;
  /** Each award body's newest season: nominees while the race is on, and the last one held (play/awards.ts). */
  awards?: AwardSeason[];
  desk: { offers: PitchOffer[]; arrived: GameDate };
  /** Scripts bought and held (save format 4). */
  /** Universes the player has joined or split (play/shared.ts). */
  universes?: UniversesState;
  development: HeldScript[];
  ledger: LedgerYear[];
  /** Cash and running totals at the end of each week, for the Finances page. Absent in older saves until their next week. */
  cashLog?: CashNote[];
  /** Next id for productions and inbox items. */
  nextId: number;
  /** The gossip column: sources' standing and recent rumors. Absent in older saves until their first week. */
  gossip?: GossipState;
  /** Board goals and confidence. Absent in older saves until their first week. */
  board?: BoardState;
  /** Game settings that belong to this save. Absent = defaults. */
  settings?: { submissions?: Submissions; difficulty?: Difficulty; agents?: AgentLetters; history?: WorldHistory; characterRights?: 'on' | 'off'; publicDomain?: 'follow' | 'freeze' };
  /** Agents' offers and how each agent's word has held up. Absent in older saves until their next week. */
  agents?: AgentsState;
  /** The safety net: debt, the one bailout, weeks below zero. Absent until money first runs short. */
  finance?: FinanceState;
  /** Combined weekends that beat a people's record (world/peopleRecords.ts). */
  /** Who the player is. Absent: a studio head without a name. */
  player?: PlayerCharacter;
  bigWeekends?: BigWeekend[];
  /** Characters made in this game, and what films did to anyone in the pool (play/characters.ts). */
  characters?: CharactersState;
  /** The last year the studio used each of its grants that can lapse (play/rights.ts). */
  rightsUsed?: Record<string, number>;
  /** Rivals' films made about a character they hold, settled when they start shooting (play/rightsMarket.ts). */
  rivalUses?: RivalUse[];
  /** Rights bought in this game, what each holder thinks of us, and talks under way (play/rightsDeals.ts). */
  grants?: BoughtGrant[];
  holders?: Record<string, HolderView>;
  rightsTalks?: RightsTalks[];
  /** Works that belong to someone other than the pack says, by property id (play/owners.ts). */
  owners?: Record<string, string>;
  /** Rivals' licenses, sealed bids under way, and rivals asking for ours (play/rightsMarket.ts). */
  rivalGrants?: RivalGrant[];
  auctions?: Auction[];
  rightsOffers?: RightsOffer[];
  /** Relationships and promises the studio's booked stories left behind (play/canon.ts). */
  canon?: Canon;
  /** What fans made of each portrayal of a pool character, and the screen tests held (play/portrayal.ts). */
  verdicts?: Verdict[];
  /** Arguments with fans about casting that a film has settled, or tried to. */
  fanCalls?: FanCall[];
  screenTests?: string[];
  /** Deals for several films, past and present, and talks under way (play/contracts.ts). */
  deals?: Deal[];
  talks?: Talks[];
  /** People signed to other studios, and those we refused a raise. */
  rivalDeals?: RivalDeal[];
  grudges?: string[];
  /** The studio's shows (play/tv.ts). */
  tv?: TvState;
  /** Story combinations this studio has found (story_combos.json ids). */
  playbook?: string[];
  /** People the player is keeping an eye on (the Talent page). */
  shortlist?: string[];
  /** The game is over: the board fired you or the studio went bankrupt. */
  over?: GameOver;
  /** Genre weights the studio's focus has picked up from what the player greenlights. */
  focusLearned?: Record<string, number>;
  /** Scripts being written to order, and how many have ever been ordered (for their ids). */
  commissions?: Commission[];
  commissionCounter?: number;
}
