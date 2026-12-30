import { untangle, ceremonyNow, createCharacter, promoteCharacter, holdScreenTest, negotiate, buyOut, answerOfferFor, answerRaise, holdDate, type DealTerms, type DealAnswer, type NewCharacter, type PartPicks } from '../../../engine';
import { GAME_TITLE } from '../../../platform/title';
import { create } from 'zustand';
import { slateCovers, holdScreens, submissionsSetting, bidFor, withdrawBid, type BidLevel, actorOptions, directorOptions, draftPlan, isLeadRole, passProject, projectRelease, scriptParts, shelveFilm, replacePerson, bookMoment, answerRightsOffer, sellAsOfficial, offerForRights, type RightsAnswer, type RightsTerms, linkedSlate, changeRunner, dropMoment, filmOfShow, reviveShow, setHomework, type CommissionScope, type Homework, type MomentKind, type MomentOption, makePilot, shopShow, askEpisodes, takeFarewell, tryNetwork, cutPrice, endShow, type NewShow, suggestedMarketing, type HeldScript, type StudioProject, type UniverseInfo, answerAgent, castForOffer, heldScript, scriptForOffer, setAgentLetters, type AgentLetters,
  absWeek, advanceWeek, announceCharacters, buyScript, workOnScript, type ScriptWork, type Prep, editFilm, type Cut, buyStake, type FilmPartner, commissionScript, setSubmissions, type CommissionRequest, type Difficulty, type Reality, type Submissions, type WorldHistory, decideIncident, changeCampaign, type CampaignChange, type TrailerTiming, strikeGoal, defaultBalance, emptyWorld, gameContext, greenlight, offerPitches, playContext, readSaveFile,
  restoreSave, SaveError, createWorldBuilder, firstStartYear, contextFor, saveUniverse, saveToText, simUntil, startGame, studioOf, summarize, toSaveFile,
  type CastSlot, type FilmChoices, type Game, type GameDate, type InboxItem, type LoadedPack, type LoadResult, type PitchOffer,
  type PlaySave, type SaveFile, type SaveListing, type SaveSummary, type SaveWorld, type SimContext,
} from '../../../engine';
import { saveStore } from '../platform/desktop';
import type { BalanceConfig, ContentChoice, PlayerCharacter, StoryCard } from '../../../engine';

/**
 * Development builds only: `?set=production.incidents.enabled=true` (repeatable) changes a balance
 * value for this session, like the balance report's --set. Release builds always use balance.json.
 */
function devBalance(): BalanceConfig {
  if (!import.meta.env.DEV || typeof location === 'undefined') return defaultBalance;
  const sets = new URLSearchParams(location.search).getAll('set');
  if (!sets.length) return defaultBalance;
  const cfg = JSON.parse(JSON.stringify(defaultBalance)) as Record<string, unknown>;
  for (const expr of sets) {
    const [path, raw] = [expr.slice(0, expr.indexOf('=')), expr.slice(expr.indexOf('=') + 1)];
    const keys = path.split('.');
    let o = cfg as Record<string, unknown>;
    for (const k of keys.slice(0, -1)) o = (o[k] ?? {}) as Record<string, unknown>;
    let v: unknown = raw;
    try { v = JSON.parse(raw); } catch { /* keep the string */ }
    o[keys.at(-1)!] = v;
  }
  return cfg as unknown as BalanceConfig;
}
import { dateLabel } from './format';
import { stopSet, useOptions } from './options';

/**
 * UI state. It holds a snapshot of the game (play + world) and the player's draft choices;
 * every rule lives in the engine (engine/play).
 */
/** The greenlight sheet's step. */
export type Phase = 'pitch' | 'director' | 'cast' | 'production' | 'story' | 'release';

/** Which screen the app shows: the main menu and its screens, or the running game. */
export type Screen = 'menu' | 'new' | 'load' | 'editor' | 'pictures' | 'mods' | 'options' | 'credits' | 'game';

/** What the hub is showing. */
export type TvMove = { do: 'pilot'; show: NewShow } | { do: 'ask'; id: string; n?: number } | { do: 'try'; id: string; networkId: string } | { do: 'farewell'; id: string } | { do: 'shop'; id: string; networkId: string } | { do: 'cut'; id: string } | { do: 'end'; id: string; on: boolean }
  | { do: 'runner'; id: string; runnerId?: string } | { do: 'revive'; id: string; networkId: string } | { do: 'film'; id: string; scope: CommissionScope }
  | { do: 'moment'; id: string; moment: Pick<MomentOption, 'kind' | 'who' | 'with'> } | { do: 'drop'; id: string; kind: MomentKind } | { do: 'homework'; filmId: string; homework: Homework };

export type HubView =
  | { kind: 'hub' }
  | { kind: 'greenlight' }
  | { kind: 'commission' }
  | { kind: 'campaign'; productionId: string }
  | { kind: 'event'; productionId: string }
  | { kind: 'results'; filmId: string }
  | { kind: 'records'; tab?: 'ours' | 'people' }
  | { kind: 'projects' }
  | { kind: 'awards'; tab?: 'season' | 'past' | 'most' }
  | { kind: 'ceremony'; awardId: string }
  | { kind: 'talent' }
  | { kind: 'calendar' }
  | { kind: 'finances' }
  | { kind: 'industry' }
  | { kind: 'studio'; studioId: string }
  | { kind: 'news' }
  | { kind: 'board' }
  | { kind: 'person'; personId: string }
  | { kind: 'player' }
  | { kind: 'characters'; characterId?: string }
  | { kind: 'agents'; agentId?: string }
  | { kind: 'deals' }
  | { kind: 'shows' }
  | { kind: 'universe' }
  | { kind: 'database' }
  | { kind: 'mods' };

const sameView = (a: HubView, b: HubView) => JSON.stringify(a) === JSON.stringify(b);
/** Pages remembered for Back. */
const HISTORY = 40;

export interface Draft {
  offer?: PitchOffer;
  directorId?: string;
  cast: (CastSlot | null)[];
  /** Characters from the pool put into parts: part id → character id. */
  characters?: PartPicks;
  /** Parts holding the casting director's suggestions, not yet kept. */
  suggested?: string[];
  /** Production budget as a multiple of what the script needs. */
  budgetRatio: number;
  /** What the script needs at its usual length, once another has been tried. */
  usualNeeded?: number;
  beatIds: string[];
  /** The story as booked; undefined = the script's own draft. */
  story?: StoryCard;
  /** When the trailer runs (step 8c); omitted = standard. */
  trailer?: TrailerTiming;
  /** Another studio takes a share. */
  partner?: FilmPartner;
  /** Choices before the shoot; omitted = the usual way. */
  prep?: Prep;
  /** Content levels (step 8b); omitted tags stay at the genre's usual level. */
  content?: ContentChoice;
  marketing?: number;
  release?: GameDate;
}

/** A fresh draft for a script. One of the studio's own projects brings its director, cast and date with it. */
export function draftFor(ctx: SimContext, save: PlaySave, o: PitchOffer & Partial<HeldScript> & Partial<StudioProject>): Partial<Draft> {
  const project = o.planId ? (o as StudioProject) : undefined;
  if (!project) return { offer: o, directorId: o.director?.id, cast: [], characters: o.characters, suggested: undefined, usualNeeded: undefined, beatIds: [], story: undefined, prep: undefined, partner: undefined, budgetRatio: 1, marketing: undefined, release: undefined };
  const script = o.pitch.script;
  const plan = draftPlan(save, o.pitch, o.budgetNeeded);
  const director = directorOptions(ctx, save, plan).find((d) => d.director.id === project.directorId && !d.busy)?.director.id;
  // Whoever has since been booked elsewhere leaves an open part.
  const people = new Map(actorOptions(ctx, save, plan).map((x) => [x.actor.id, x]));
  const free = (c: CastSlot) => { const x = people.get(c.personId); return !!x && !(isLeadRole(c.role) ? x.busy : c.role === 'supporting' ? x.busySupporting : x.busySmall); };
  const cast = scriptParts(ctx, script).map((p) => project.cast.find((c) => c.partId === p.id && free(c)) ?? null);
  const release = projectRelease(ctx, save, project);
  const marketing = suggestedMarketing(ctx, ctx.db.genres[script.genre]!, script.scope, release.year);
  return { offer: o, directorId: director, cast, characters: undefined, suggested: undefined, usualNeeded: undefined, beatIds: [], story: undefined, budgetRatio: 1, marketing, release };
}

const emptyDraft = (): Draft => ({ cast: [], budgetRatio: 1, beatIds: [] });

/** Autosaves kept per game: the newest replaces the oldest. */
export const AUTOSAVES_PER_GAME = 3;

/** Newest first. */
export const byNewest = (a: SaveListing, b: SaveListing) => b.savedAt.localeCompare(a.savedAt);

/** What happened the last time time moved, for the hub to show. */
export interface LastAdvance { weeks: number; reason?: string; events: InboxItem[] }

interface GameState {
  /** Pack content only. */
  packBase: SimContext | null;
  /** Real results for the timeline screen. Never handed to the engine's rules. */
  reality: Reality;
  /** Pack content plus people who entered the business during this game. */
  base: SimContext | null;
  /** The universe in play or about to be, and every one installed. */
  universe: UniverseInfo | null;
  universes: UniverseInfo[];
  /** Load another universe's packs (set by the app shell, which owns loading). */
  switchUniverse: ((id: string) => Promise<void>) | null;
  packs: LoadedPack[];
  world: SaveWorld;
  /** Every save on this computer, newest first. */
  saves: SaveListing[];
  /** The newest save: what Continue loads. */
  autosave: SaveListing | null;
  saveNotes: string[];
  save: PlaySave | null;
  screen: Screen;
  /** The greenlight sheet's step. */
  phase: Phase;
  /** Scripts on the desk (the save's desk). */
  offers: PitchOffer[];
  draft: Draft;
  view: HubView;
  /** Pages behind and ahead of this one, for Back and Forward. */
  past: HubView[];
  future: HubView[];
  back: () => void;
  forward: () => void;
  /** Add or remove someone from the shortlist (kept in the save). */
  toggleShortlist: (personId: string) => void;
  /** Absolute week of the last autosave, for the "every 4 weeks" option. */
  savedWeek: number;
  /** The game changed since it was last saved. */
  dirty: boolean;
  last: LastAdvance | null;
  init: (res: LoadResult) => void;
  /** Re-read the save list. */
  refreshSaves: () => Promise<void>;
  /** Load the newest save. */
  continueSave: () => Promise<void>;
  loadSlot: (slot: string) => Promise<void>;
  deleteSlot: (slot: string) => Promise<void>;
  /** Save the running game under a name (a named save; the same name replaces). */
  saveAs: (name: string) => Promise<void>;
  /** The running game, or a stored save, as a file to download. */
  exportSave: (slot?: string) => Promise<{ name: string; text: string } | null>;
  /** A save file from disk joins the list as its own save, then loads. */
  importSave: (text: string) => Promise<void>;
  /** Starts a new game. A start after 1985 first plays the years in between (see `building`). */
  startStudio: (studioId: string, startYear: number, opts?: { submissions?: Submissions; difficulty?: Difficulty; scenarios?: readonly string[]; history?: WorldHistory; characterRights?: 'on' | 'off'; publicDomain?: 'follow' | 'freeze'; player?: Omit<PlayerCharacter, 'since' | 'succeeded'> }) => Promise<void>;
  /** Name yourself, or change your picture, in a running game. */
  editPlayer: (patch: Partial<Pick<PlayerCharacter, 'name' | 'photo' | 'background' | 'birthYear'>>) => void;
  /** Set while the world builder plays the years before a later start. */
  building: { year: number; target: number; progress: number } | null;
  /** Add a character to this game; returns its id. Throws when it can't. */
  makeCharacter: (c: NewCharacter) => string;
  /** Keep a part from one of your films as a character. */
  promote: (filmId: string, as: string) => string;
  /** Offer someone a deal for several films; a yes signs it. */
  offerDeal: (personId: string, terms: DealTerms) => DealAnswer;
  /** Pay to end a deal, or hold a start week with someone (no week lets it go). */
  endDeal: (dealId: string) => void;
  holdDate: (personId: string, week?: number) => void;
  /** Answer a rival's offer for someone of ours, or someone asking for a raise. */
  answerDeal: (dealId: string, what: 'match' | 'let_go' | 'raise' | 'refuse') => void;
  /** Hold a screen test for a part of the film being planned. */
  screenTest: (slot: { partId: string; characterId?: string }, personId: string) => void;
  /** Tell the papers who a held script is about, before anyone is cast (fan casting). */
  announce: (scriptId: string, picks: Record<string, string>) => void;
  setPhase: (p: Phase) => void;
  setDraft: (patch: Partial<Draft>) => void;
  newPitches: () => void;
  /** Pass on one of the studio's own projects. */
  pass(planId: string): void;
  /** Offer for a rival's film open to bids; no level takes the offer back. */
  bid(planId: string, level?: BidLevel): void;
  /** Cancel a film that hasn't opened. */
  shelve(filmId: string): void;
  /** Everything you do with shows. */
  tv(move: TvMove): void;
  /** Sell one of our films as the official version of a public work. */
  official(filmId: string): void;
  /** Buy a share of a rival's film. */
  stake(filmId: string): void;
  /** Whose cut opens, and trimming for a milder rating. */
  edit(filmId: string, x: { cut?: Cut; trim?: boolean }): void;
  /** Send a held script to a reader or back to the writers. */
  scriptWork(scriptId: string, kind: ScriptWork): void;
  /** Start or stop paying to hold a film's screens. */
  hold(filmId: string, on: boolean): void;
  /** Say yes or no to a rival who wants a work of ours. */
  answerRights(id: string, yes: boolean): void;
  /** Put an offer to a rights holder. */
  offerRights(propertyId: string, terms: RightsTerms): RightsAnswer;
  /** Join, split or plan a shared universe, or settle a character's fate off screen. */
  canon(change: (ctx: SimContext, play: PlaySave) => PlaySave): void;
  /** Replace someone on a film before it wraps. */
  replace(filmId: string, oldId: string, newId: string): void;
  /** Buy the drafted script and hold it in development. */
  buyDraftScript: () => void;
  /** Choose how to handle a problem on a film in production. */
  decide: (filmId: string, incidentId: string, choiceId: string) => void;
  changeCampaign: (filmId: string, change: CampaignChange) => void;
  strike: (goalId: string) => void;
  /** Order a script written to genre and scope. */
  commission: (req: CommissionRequest) => void;
  /** This game's script submissions setting. */
  setSubmissionsMode: (mode: Submissions) => void;
  /** Say yes or no to an agent's offer; a yes opens the script with their client in it. */
  answerAgent: (offerId: string, yes: boolean) => void;
  /** How often agents write in this game. */
  setAgentLettersMode: (mode: AgentLetters) => void;
  /** The draft as engine choices, if complete. */
  choices: () => FilmChoices | null;
  /** Greenlight the draft into the slate. */
  greenlightDraft: () => void;
  nextWeek: () => void;
  simUntil: () => void;
  setView: (v: HubView) => void;
  setScreen: (s: Screen) => void;
  /** The in-game menu overlay, or Options opened from it. */
  overlay: 'menu' | 'options' | null;
  setOverlay: (o: 'menu' | 'options' | null) => void;
  /** Save now (the in-game menu's Save). */
  saveNow: () => void;
  /** Leave the game for the main menu; the game stays saved. Resolves once the save is written. */
  quit: () => Promise<void>;
}

/** The current engine context for the save (with its stat changes applied). */
export const ctxOf = (s: { base: SimContext | null; save: PlaySave | null }): SimContext | null =>
  s.base && s.save ? playContext(s.base, s.save) : s.base;

/** The running game, if any. */
export const gameOf = (s: { save: PlaySave | null; world: SaveWorld }): Game | null => (s.save ? { play: s.save, world: s.world } : null);

function currentFile(g: GameState, kind: SaveSummary['kind'] = 'auto', name?: string): SaveFile | null {
  const { base, save, packs, world } = g;
  if (!base || !save) return null;
  const studio = studioOf(base, save);
  const n = save.films.length;
  const studioName = studio?.name ?? save.studioId;
  const label = name ?? `${studio?.shortName ?? studioName}, ${dateLabel(save.date)} · ${n} film${n === 1 ? '' : 's'}`;
  return toSaveFile(save, packs, new Date().toISOString(), label, world, { ...summarize(save, world, studioName, kind, name), ...(g.universe?.rules ? { universe: g.universe.name } : {}) });
}

/** Slot names: "<game>-auto-<1..3>" for autosaves, "<game>-n-<stamp>" for named, "<game>-imp-<stamp>" for imports. */
const stamp = () => Date.now().toString(36);
function nextAutoSlot(saves: readonly SaveListing[], gameId: string): string {
  const slots = Array.from({ length: AUTOSAVES_PER_GAME }, (_, i) => `${gameId}-auto-${i + 1}`);
  const have = new Map(saves.map((s) => [s.slot, s.savedAt]));
  return slots.find((s) => !have.has(s)) ?? [...slots].sort((a, b) => have.get(a)!.localeCompare(have.get(b)!))[0]!;
}

function withListing(saves: readonly SaveListing[], l: SaveListing): SaveListing[] {
  return [l, ...saves.filter((s) => s.slot !== l.slot)].sort(byNewest);
}

let saving: Promise<void> = Promise.resolve();
/** Write an autosave (the oldest of the game's three gives way). Failures never interrupt play; they are reported. Writes queue up in order. */
function autosave(get: () => GameState, set: (p: Partial<GameState>) => void) {
  const file = currentFile(get());
  if (!file) return;
  set({ savedWeek: absWeek(file.play.date), dirty: false });
  saving = saving.then(async () => {
    const slot = nextAutoSlot(get().saves, file.play.saveSeed);
    try {
      await saveStore.write(slot, file);
      const saves = withListing(get().saves, { slot, label: file.label, savedAt: file.savedAt, summary: file.summary });
      set({ saves, autosave: saves[0] ?? null });
    } catch (e) {
      set({ saveNotes: [`Autosave failed: ${(e as Error).message}`] });
    }
  });
}

/** Put a game into the store: the engine context follows the game's people. */
function gameState(packBase: SimContext, game: Game): Partial<GameState> {
  return { save: game.play, world: game.world, base: gameContext(packBase, game.world), offers: game.play.desk.offers };
}

/** Load the universe a save was made in, if another one is loaded now. */
async function needUniverse(get: () => GameState, id: string) {
  const { universe, universes, switchUniverse } = get();
  if (id === (universe?.id ?? 'base')) return;
  if (!universes.some((u) => u.id === id)) throw new SaveError(`This save is played in the universe "${id}", which isn't in your mods folder.`);
  await switchUniverse?.(id);
}

/** Put a save (raw, as stored) into play. Throws SaveError if it can't be used. */
function load(get: () => GameState, set: (p: Partial<GameState>) => void, raw: unknown) {
  const { packBase, packs } = get();
  if (!packBase) return;
  const { save: file, warnings } = readSaveFile(raw, packs);
  // Older games put studios' characters into films that have nothing to do with them.
  file.world.films = untangle(packBase.db, file.world.films) as typeof file.world.films;
  if (!packBase.db.studios[file.play.studioId]) throw new SaveError(`The save's studio (${file.play.studioId}) isn't in the loaded packs.`);
  const restored = restoreSave(packBase, file);
  let play = restored.play;
  // Saves from before the weekly game have an empty desk: fill it.
  if (!play.desk.offers.length && submissionsSetting(playContext(restored.base, play), play) !== 'off' && !slateCovers(playContext(restored.base, play), play)) {
    const o = offerPitches(playContext(restored.base, play), play);
    play = { ...o.save, desk: { offers: o.offers, arrived: play.date } };
  }
  set({
    ...gameState(packBase, { play, world: file.world }), phase: 'pitch', view: { kind: 'hub' }, past: [], future: [], last: null,
    draft: emptyDraft(), saveNotes: warnings, screen: 'game', savedWeek: absWeek(play.date), dirty: false,
  });
}

export const useGame = create<GameState>((set, get) => {
  /** Move time with an engine call, then show what needs showing and autosave. */
  const advance = (step: (base: SimContext, game: Game) => { game: Game; events: InboxItem[]; opened: string[]; weeks?: number; reason?: string }) => {
    const { packBase, base, save, world } = get();
    if (!packBase || !base || !save) return;
    const r = step(base, { play: save, world });
    const opened = r.opened.at(-1);
    // A ceremony with a film of ours in it opens by itself, unless a film does. The first, for films from before our time, waits in the in-tray.
    const night = opened || r.game.play.date.year <= r.game.play.startYear ? undefined : ceremonyNow(gameContext(base, r.game.world), r.game.play, r.game.world);
    set({
      ...gameState(packBase, r.game),
      last: { weeks: r.weeks ?? 1, reason: r.reason, events: r.events },
      ...(opened ? { view: { kind: 'event', productionId: opened } as HubView, past: [...get().past, get().view].slice(-HISTORY), future: [] } : {}),
      ...(night ? { view: { kind: 'ceremony', awardId: night } as HubView, past: [...get().past, get().view].slice(-HISTORY), future: [] } : {}),
      dirty: true,
    });
    // Key moments (an opening, final results, a new year) always save; otherwise as the Options say.
    const every = useOptions.getState().autosave;
    const key = r.opened.length > 0 || r.events.some((e) => e.kind === 'results' || e.kind === 'board');
    const due = every === 'week' || (every === 'month' && absWeek(r.game.play.date) - get().savedWeek >= 4);
    if (key || due) autosave(get, set);
  };

  return {
    packBase: null,
    reality: {},
    base: null,
    packs: [],
    universe: null,
    universes: [],
    switchUniverse: null,
    world: emptyWorld(),
    saves: [],
    autosave: null,
    saveNotes: [],
    save: null,
    screen: 'menu',
    building: null,
    phase: 'pitch',
    offers: [],
    draft: emptyDraft(),
    view: { kind: 'hub' },
    past: [],
    future: [],
    last: null,
    savedWeek: 0,
    dirty: false,

    init: (res) => {
      const packBase = contextFor(res, devBalance());
      set({ packBase, base: packBase, packs: res.packs, reality: res.reality ?? {}, universe: res.universe ?? null, universes: res.universes });
      void get().refreshSaves();
    },

    refreshSaves: async () => {
      try {
        const saves = [...(await saveStore.list())].sort(byNewest);
        set({ saves, autosave: saves[0] ?? null });
      } catch {
        set({ saveNotes: ['This browser is not letting the game store saves (private window?). Play works, but nothing is kept.'] });
      }
    },

    continueSave: async () => {
      const newest = get().autosave;
      if (newest) await get().loadSlot(newest.slot);
    },

    loadSlot: async (slot) => {
      try {
        const raw = await saveStore.read(slot);
        if (!raw) { await get().refreshSaves(); set({ saveNotes: ['That save is gone.'] }); return; }
        await needUniverse(get, saveUniverse(raw));
        load(get, set, raw);
      } catch (e) {
        set({ saveNotes: [e instanceof SaveError ? e.message : `Couldn't load the save: ${(e as Error).message}`] });
      }
    },

    deleteSlot: async (slot) => {
      await saveStore.remove(slot);
      const saves = get().saves.filter((s) => s.slot !== slot);
      set({ saves, autosave: saves[0] ?? null });
    },

    saveAs: async (name) => {
      const g = get();
      const file = currentFile(g, 'named', name.trim());
      if (!file) return;
      const same = g.saves.find((s) => s.summary?.gameId === file.play.saveSeed && s.summary.kind === 'named' && s.summary.name === name.trim());
      const slot = same?.slot ?? `${file.play.saveSeed}-n-${stamp()}`;
      set({ dirty: false });
      saving = saving.then(async () => {
        try {
          await saveStore.write(slot, file);
          const saves = withListing(get().saves, { slot, label: file.label, savedAt: file.savedAt, summary: file.summary });
          set({ saves, autosave: saves[0] ?? null });
        } catch (e) {
          set({ saveNotes: [`Couldn't save: ${(e as Error).message}`] });
        }
      });
      return saving;
    },

    exportSave: async (slot) => {
      const g = get();
      let file = slot ? null : currentFile(g);
      if (!file) {
        const raw = await saveStore.read(slot ?? g.autosave?.slot ?? '');
        if (!raw) return null;
        await needUniverse(get, saveUniverse(raw));
        file = readSaveFile(raw, get().packs).save;
      }
      const slug = file.label.split(',')[0]!.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const d = file.play.date;
      return { name: `studio-head-${slug}-${d.year}-w${String(d.week).padStart(2, '0')}.json`, text: saveToText(file) };
    },

    importSave: async (text) => {
      try {
        let raw: unknown;
        try { raw = JSON.parse(text); } catch { throw new SaveError(`That file is not a ${GAME_TITLE} save.`); }
        await needUniverse(get, saveUniverse(raw));
        const { save: file } = readSaveFile(raw, get().packs);
        const studio = get().packBase?.db.studios[file.play.studioId];
        const summary = file.summary ? { ...file.summary, kind: 'imported' as const } : summarize(file.play, file.world, studio?.name ?? file.play.studioId, 'imported');
        const stored: SaveFile = { ...file, summary };
        const slot = `${file.play.saveSeed}-imp-${stamp()}`;
        await saveStore.write(slot, stored);
        const saves = withListing(get().saves, { slot, label: stored.label, savedAt: stored.savedAt, summary });
        set({ saves, autosave: saves[0] ?? null });
        load(get, set, stored);
      } catch (e) {
        set({ saveNotes: [e instanceof SaveError ? e.message : `Couldn't import the save: ${(e as Error).message}`] });
      }
    },

    startStudio: async (studioId, startYear, opts = {}) => {
      const packBase = get().packBase!;
      if (get().building) return;
      // The UI may use real randomness for a new save's seed; the engine never does.
      const seed = Math.random().toString(36).slice(2, 10);
      let past;
      if (startYear > firstStartYear(packBase)) {
        // Play the years in between in slices, so the page can show progress.
        const builder = createWorldBuilder(packBase, startYear, seed);
        set({ building: { year: builder.year(), target: startYear, progress: 0 } });
        while (!builder.step(13)) {
          set({ building: { year: builder.year(), target: startYear, progress: builder.progress() } });
          await new Promise((r) => setTimeout(r, 0));
        }
        past = builder.result();
      }
      const game = startGame(packBase, studioId, startYear, seed, past, opts);
      set({ ...gameState(packBase, game), building: null, phase: 'pitch', view: { kind: 'hub' }, past: [], future: [], last: null, draft: emptyDraft(), saveNotes: [], screen: 'game' });
      autosave(get, set);
    },

    editPlayer: (patch) => {
      const { save, packBase, world } = get();
      if (!save || !packBase) return;
      const player = { name: 'The studio head', since: { year: save.startYear, week: 1 }, ...save.player, ...patch };
      set({ ...gameState(packBase, { play: { ...save, player }, world }), dirty: true });
      autosave(get, set);
    },

    makeCharacter: (c) => {
      const { base, save } = get();
      const out = createCharacter(base!, save!, c);
      set({ save: out.play, dirty: true });
      return out.id;
    },
    offerDeal: (personId, terms) => {
      const { base, save } = get();
      const out = negotiate(base!, save!, personId, terms);
      set({ ...gameState(get().packBase!, { play: out.play, world: get().world }), dirty: true });
      if (out.answer.says === 'yes') autosave(get, set);
      return out.answer;
    },
    endDeal: (id) => { const { base, save, world, packBase } = get(); set({ ...gameState(packBase!, { play: buyOut(base!, save!, id), world }), dirty: true }); autosave(get, set); },
    holdDate: (personId, week) => { const { base, save } = get(); set({ save: holdDate(base!, save!, personId, week), dirty: true }); },
    answerDeal: (id, what) => {
      const { base, save, world, packBase } = get();
      const play = what === 'match' || what === 'let_go' ? answerOfferFor(base!, save!, id, what === 'match') : answerRaise(save!, id, what === 'raise');
      set({ ...gameState(packBase!, { play, world }), dirty: true });
      autosave(get, set);
    },
    screenTest: (slot, personId) => {
      const { base, save, draft } = get();
      if (base && save && draft.offer) set({ save: holdScreenTest(base, save, draft.offer.pitch.script, slot, personId), dirty: true });
    },
    promote: (filmId, as) => {
      const { base, save, world } = get();
      const out = promoteCharacter(base!, save!, world.films.find((f) => f.id === filmId)!, as);
      set({ save: out.play, dirty: true });
      return out.id;
    },

    announce: (scriptId, picks) => {
      const { base, save, world } = get();
      set({ save: announceCharacters(base!, save!, world, scriptId, picks), dirty: true });
      autosave(get, set);
    },
    setPhase: (phase) => set({ phase }),
    setDraft: (patch) => set({ draft: { ...get().draft, ...patch } }),

    newPitches: () => {
      const { base, save } = get();
      if (!base || !save) return;
      const o = offerPitches(playContext(base, save), save);
      const play = { ...o.save, desk: { offers: o.offers, arrived: save.date } };
      set({ save: play, offers: o.offers, draft: emptyDraft(), dirty: true });
    },

    buyDraftScript: () => {
      const { packBase, base, save, world, draft } = get();
      if (!packBase || !base || !save || !draft.offer) return;
      const out = buyScript(base, { play: save, world }, draft.offer.pitch.script.id);
      set({ ...gameState(packBase, out), dirty: true });
      autosave(get, set);
    },

    decide: (filmId, incidentId, choiceId) => {
      const { packBase, base, save, world } = get();
      if (!packBase || !base || !save) return;
      const out = decideIncident(base, { play: save, world }, filmId, incidentId, choiceId);
      set({ ...gameState(packBase, out), dirty: true });
      autosave(get, set);
    },

    changeCampaign: (filmId, change) => {
      const { packBase, base, save, world } = get();
      if (!packBase || !base || !save) return;
      const out = changeCampaign(base, { play: save, world }, filmId, change);
      set({ ...gameState(packBase, out), dirty: true });
      autosave(get, set);
    },

    strike: (goalId) => {
      const { packBase, base, save, world } = get();
      if (!packBase || !base || !save) return;
      const out = strikeGoal(base, { play: save, world }, goalId);
      set({ ...gameState(packBase, out), dirty: true });
      autosave(get, set);
    },

    pass: (planId) => {
      const { packBase, save, world, draft } = get();
      if (!packBase || !save) return;
      const gone = draft.offer?.pitch.script.planId === planId;
      set({ ...gameState(packBase, passProject(gameContext(packBase, world), { play: save, world }, planId)), ...(gone ? { draft: emptyDraft() } : {}), dirty: true });
      autosave(get, set);
    },

    bid: (planId, level) => {
      const { packBase, save, world } = get();
      if (!packBase || !save) return;
      const game = { play: save, world };
      set({ ...gameState(packBase, level ? bidFor(gameContext(packBase, world), game, planId, level) : withdrawBid(game, planId)), dirty: true });
      autosave(get, set);
    },

    replace: (filmId, oldId, newId) => {
      const { packBase, save, world } = get();
      set({ ...gameState(packBase!, replacePerson(gameContext(packBase!, world), { play: save!, world }, filmId, oldId, newId)), dirty: true });
      autosave(get, set);
    },

    stake: (id) => { const { packBase, save, world } = get(); set({ ...gameState(packBase!, buyStake(gameContext(packBase!, world), { play: save!, world }, id)), dirty: true }); autosave(get, set); },
    edit: (id, x) => { const { packBase, save, world } = get(); set({ ...gameState(packBase!, editFilm(gameContext(packBase!, world), { play: save!, world }, id, x)), dirty: true }); autosave(get, set); },
    scriptWork: (id, kind) => { const { packBase, save, world } = get(); set({ ...gameState(packBase!, workOnScript(gameContext(packBase!, world), { play: save!, world }, id, kind)), dirty: true }); autosave(get, set); },
    hold: (filmId, on) => { const { packBase, save, world } = get(); set({ ...gameState(packBase!, holdScreens({ play: save!, world }, filmId, on)), dirty: true }); autosave(get, set); },
    official: (filmId) => { const { packBase, save, world } = get(); set({ ...gameState(packBase!, { play: sellAsOfficial(playContext(gameContext(packBase!, world), save!), save!, world, filmId), world }), dirty: true }); autosave(get, set); },
    answerRights: (id, yes) => { const { packBase, save, world } = get(); set({ ...gameState(packBase!, { play: answerRightsOffer(gameContext(packBase!, world).db, save!, id, yes), world }), dirty: true }); autosave(get, set); },
    offerRights: (id, terms) => {
      const { packBase, base, save, world } = get(), out = offerForRights(base!, save!, world, id, terms);
      set({ ...gameState(packBase!, { play: out.play, world }), dirty: true });
      if (out.answer.says === 'yes' || out.answer.says === 'bidding') autosave(get, set);
      return out.answer;
    },
    canon: (change) => {
      const { packBase, save, world } = get();
      const ctx = playContext(gameContext(packBase!, world), save!), next = change(ctx, save!);
      set({ ...gameState(packBase!, { play: { ...next, slate: linkedSlate(ctx, next, world) }, world }), dirty: true });
      autosave(get, set);
    },
    tv: (m) => {
      const { packBase, save, world } = get();
      const ctx = playContext(gameContext(packBase!, world), save!);
      const play = m.do === 'pilot' ? makePilot(ctx, save!, m.show) : m.do === 'ask' ? askEpisodes(ctx, save!, m.id, m.n) : m.do === 'farewell' ? takeFarewell(ctx, save!, m.id) : m.do === 'try' ? tryNetwork(ctx, save!, m.id, m.networkId) : m.do === 'shop' ? shopShow(ctx, save!, m.id, m.networkId) : m.do === 'cut' ? cutPrice(save!, m.id, 0.1)
        : m.do === 'moment' ? bookMoment(ctx, save!, world, m.id, m.moment) : m.do === 'drop' ? dropMoment(save!, m.id, m.kind) : m.do === 'runner' ? changeRunner(ctx, save!, m.id, m.runnerId) : m.do === 'revive' ? reviveShow(ctx, save!, m.id, m.networkId) : m.do === 'film' ? filmOfShow(ctx, save!, m.id, m.scope)
        : m.do === 'homework' ? setHomework(ctx, save!, world, m.filmId, m.homework) : endShow(save!, m.id, m.on);
      set({ ...gameState(packBase!, { play, world }), dirty: true });
      autosave(get, set);
    },

    shelve: (filmId) => {
      const { packBase, save, world } = get();
      if (!packBase || !save) return;
      set({ ...gameState(packBase, shelveFilm(gameContext(packBase, world), { play: save, world }, filmId)), dirty: true });
      autosave(get, set);
    },

    commission: (req) => {
      const { packBase, base, save, world } = get();
      if (!packBase || !base || !save) return;
      const out = commissionScript(base, { play: save, world }, req);
      set({ ...gameState(packBase, out), dirty: true });
      autosave(get, set);
    },

    answerAgent: (offerId, yes) => {
      const { packBase, base, save, world } = get();
      const offer = save?.agents?.offers.find((o) => o.id === offerId);
      if (!packBase || !base || !save || !offer) return;
      const out = answerAgent(base, { play: save, world }, offerId, yes);
      set({ ...gameState(packBase, out), dirty: true });
      autosave(get, set);
      if (!yes) return;
      // A yes opens the script with them already in it. A director's own script brings its director.
      const { base: b, save: play } = get();
      const script = offer.kind === 'script' ? play!.development.at(-1) : scriptForOffer(play!, offer);
      if (!script) { get().setView({ kind: 'person', personId: offer.people[0]! }); return; }
      const held = heldScript(play!, script.pitch.script.id);
      const directorId = held?.director?.id;
      set({
        draft: { ...emptyDraft(), offer: script, directorId, cast: offer.kind === 'script' ? [] : castForOffer(playContext(b!, play!), play!, offer, script) },
        phase: directorId && offer.kind !== 'script' ? 'cast' : 'director',
      });
      get().setView({ kind: 'greenlight' });
    },

    setAgentLettersMode: (mode) => {
      const { packBase, save, world } = get();
      if (!packBase || !save) return;
      set({ ...gameState(packBase, setAgentLetters({ play: save, world }, mode)), dirty: true });
      autosave(get, set);
    },

    setSubmissionsMode: (mode) => {
      const { packBase, save, world } = get();
      if (!packBase || !save) return;
      const out = setSubmissions({ play: save, world }, mode);
      set({ ...gameState(packBase, out), dirty: true });
      autosave(get, set);
    },

    choices: () => {
      const { draft: d } = get();
      if (!d.offer || !d.directorId || !d.release || d.marketing === undefined) return null;
      const cast = d.cast.filter((c): c is CastSlot => c !== null);
      return {
        pitch: d.offer.pitch, directorId: d.directorId, cast, budget: Math.round(d.offer.budgetNeeded * d.budgetRatio),
        beatIds: d.beatIds, ...(d.story ? { story: d.story } : {}), ...(d.content ? { content: d.content } : {}), ...(d.trailer ? { trailer: d.trailer } : {}), ...(d.prep ? { prep: d.prep } : {}), ...(d.partner ? { partner: d.partner } : {}), marketing: d.marketing, release: d.release,
      };
    },

    greenlightDraft: () => {
      const { packBase, base, save, world } = get();
      const c = get().choices();
      if (!packBase || !base || !save || !c) return;
      const out = greenlight(base, { play: save, world }, c);
      set({ ...gameState(packBase, out.game), draft: emptyDraft(), phase: 'pitch', view: { kind: 'hub' } });
      autosave(get, set);
    },

    nextWeek: () => advance((base, game) => advanceWeek(base, game)),
    simUntil: () => advance((base, game) => { const o = useOptions.getState(); return simUntil(base, game, undefined, stopSet(o), { before: o.beforeOpening, leaveUnder: o.leaveUnder }); }),
    setView: (view) => {
      const { view: from, past } = get();
      if (sameView(from, view)) return;
      set({ view, past: [...past, from].slice(-HISTORY), future: [] });
    },
    back: () => {
      const { view, past, future } = get();
      const to = past.at(-1);
      if (to) set({ view: to, past: past.slice(0, -1), future: [view, ...future].slice(0, HISTORY) });
    },
    forward: () => {
      const { view, past, future } = get();
      const to = future[0];
      if (to) set({ view: to, past: [...past, view].slice(-HISTORY), future: future.slice(1) });
    },
    toggleShortlist: (id) => {
      const { save } = get();
      if (!save) return;
      const list = save.shortlist ?? [];
      set({ save: { ...save, shortlist: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] }, dirty: true });
    },
    setScreen: (screen) => set({ screen }),
    overlay: null,
    setOverlay: (overlay) => set({ overlay }),
    saveNow: () => autosave(get, set),

    quit: () => {
      // Leaving always saves first, whatever the autosave option, unless nothing changed since the last save.
      if (get().save && get().dirty) autosave(get, set);
      set({
        save: null, base: get().packBase, world: emptyWorld(), phase: 'pitch', view: { kind: 'hub' }, past: [], future: [], last: null,
        draft: emptyDraft(), offers: [], screen: 'menu', overlay: null,
      });
      return saving;
    },
  };
});
