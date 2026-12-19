import { create } from 'zustand';
import {
  absWeek, advanceWeek, AUTOSAVE_SLOT, defaultBalance, emptyWorld, gameContext, greenlight, offerPitches, playContext, readSaveFile,
  restoreSave, SaveError, createWorldBuilder, FIRST_START_YEAR, saveToText, simUntil, startGame, studioOf, toSaveFile,
  type CastSlot, type FilmChoices, type Game, type GameDate, type InboxItem, type LoadedPack, type LoadResult, type PitchOffer,
  type PlaySave, type SaveFile, type SaveWorld, type SimContext,
} from '../../../engine';
import { saveStore } from '../platform/desktop';
import { dateLabel } from './format';
import { stopSet, useOptions } from './options';

/**
 * UI state. It holds a snapshot of the game (play + world) and the player's draft choices;
 * every rule lives in the engine (engine/play).
 */
/** The greenlight sheet's step. */
export type Phase = 'pitch' | 'director' | 'cast' | 'production' | 'release';

/** Which screen the app shows: the main menu and its screens, or the running game. */
export type Screen = 'menu' | 'new' | 'load' | 'editor' | 'mods' | 'options' | 'credits' | 'game';

/** What the hub is showing. */
export type HubView =
  | { kind: 'hub' }
  | { kind: 'greenlight' }
  | { kind: 'event'; productionId: string }
  | { kind: 'results'; filmId: string }
  | { kind: 'records'; tab?: 'ours' };

export interface Draft {
  offer?: PitchOffer;
  directorId?: string;
  cast: (CastSlot | null)[];
  /** Production budget as a multiple of what the script needs. */
  budgetRatio: number;
  beatIds: string[];
  marketing?: number;
  release?: GameDate;
}

const emptyDraft = (): Draft => ({ cast: [], budgetRatio: 1, beatIds: [] });

/** What the studio screen shows about the autosave. */
export interface SaveInfo { label: string; savedAt: string }

/** What happened the last time time moved, for the hub to show. */
export interface LastAdvance { weeks: number; reason?: string; events: InboxItem[] }

interface GameState {
  /** Pack content only. */
  packBase: SimContext | null;
  /** Pack content plus people who entered the business during this game. */
  base: SimContext | null;
  packs: LoadedPack[];
  world: SaveWorld;
  autosave: SaveInfo | null;
  saveNotes: string[];
  save: PlaySave | null;
  screen: Screen;
  /** The greenlight sheet's step. */
  phase: Phase;
  /** Scripts on the desk (the save's desk). */
  offers: PitchOffer[];
  draft: Draft;
  view: HubView;
  /** Absolute week of the last autosave, for the "every 4 weeks" option. */
  savedWeek: number;
  last: LastAdvance | null;
  init: (res: LoadResult) => void;
  continueSave: () => Promise<void>;
  exportSave: () => Promise<{ name: string; text: string } | null>;
  importSave: (text: string) => Promise<void>;
  /** Starts a new game. A start after 1985 first plays the years in between (see `building`). */
  startStudio: (studioId: string, startYear: number) => Promise<void>;
  /** Set while the world builder plays the years before a later start. */
  building: { year: number; target: number; progress: number } | null;
  setPhase: (p: Phase) => void;
  setDraft: (patch: Partial<Draft>) => void;
  newPitches: () => void;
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

function currentFile(g: GameState): SaveFile | null {
  const { base, save, packs, world } = g;
  if (!base || !save) return null;
  const studio = studioOf(base, save);
  const n = save.films.length;
  const label = `${studio?.shortName ?? studio?.name ?? save.studioId}, ${dateLabel(save.date)} · ${n} film${n === 1 ? '' : 's'}`;
  return toSaveFile(save, packs, new Date().toISOString(), label, world);
}

let saving: Promise<void> = Promise.resolve();
/** Write the autosave. Failures never interrupt play; they are reported on the studio screen. Writes queue up in order. */
function autosave(get: () => GameState, set: (p: Partial<GameState>) => void) {
  const file = currentFile(get());
  if (!file) return;
  set({ savedWeek: absWeek(file.play.date) });
  saving = saving.then(async () => {
    try {
      await saveStore.write(AUTOSAVE_SLOT, file);
      set({ autosave: { label: file.label, savedAt: file.savedAt } });
    } catch (e) {
      set({ saveNotes: [`Autosave failed: ${(e as Error).message}`] });
    }
  });
}

/** Put a game into the store: the engine context follows the game's people. */
function gameState(packBase: SimContext, game: Game): Partial<GameState> {
  return { save: game.play, world: game.world, base: gameContext(packBase, game.world), offers: game.play.desk.offers };
}

/** Put a save (raw, as stored) into play. Throws SaveError if it can't be used. */
function load(get: () => GameState, set: (p: Partial<GameState>) => void, raw: unknown) {
  const { packBase, packs } = get();
  if (!packBase) return;
  const { save: file, warnings } = readSaveFile(raw, packs);
  if (!packBase.db.studios[file.play.studioId]) throw new SaveError(`The save's studio (${file.play.studioId}) isn't in the loaded packs.`);
  const restored = restoreSave(packBase, file);
  let play = restored.play;
  // Saves from before the weekly game have an empty desk: fill it.
  if (!play.desk.offers.length) {
    const o = offerPitches(playContext(restored.base, play), play);
    play = { ...o.save, desk: { offers: o.offers, arrived: play.date } };
  }
  set({
    ...gameState(packBase, { play, world: file.world }), phase: 'pitch', view: { kind: 'hub' }, last: null,
    draft: emptyDraft(), saveNotes: warnings, screen: 'game', savedWeek: absWeek(play.date),
  });
}

export const useGame = create<GameState>((set, get) => {
  /** Move time with an engine call, then show what needs showing and autosave. */
  const advance = (step: (base: SimContext, game: Game) => { game: Game; events: InboxItem[]; opened: string[]; weeks?: number; reason?: string }) => {
    const { packBase, base, save, world } = get();
    if (!packBase || !base || !save) return;
    const r = step(base, { play: save, world });
    const opened = r.opened.at(-1);
    set({
      ...gameState(packBase, r.game),
      last: { weeks: r.weeks ?? 1, reason: r.reason, events: r.events },
      ...(opened ? { view: { kind: 'event', productionId: opened } as HubView } : {}),
    });
    // Key moments (an opening, final results, a new year) always save; otherwise as the Options say.
    const every = useOptions.getState().autosave;
    const key = r.opened.length > 0 || r.events.some((e) => e.kind === 'results' || e.kind === 'board');
    const due = every === 'week' || (every === 'month' && absWeek(r.game.play.date) - get().savedWeek >= 4);
    if (key || due) autosave(get, set);
  };

  return {
    packBase: null,
    base: null,
    packs: [],
    world: emptyWorld(),
    autosave: null,
    saveNotes: [],
    save: null,
    screen: 'menu',
    building: null,
    phase: 'pitch',
    offers: [],
    draft: emptyDraft(),
    view: { kind: 'hub' },
    last: null,
    savedWeek: 0,

    init: (res) => {
      const packBase = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears };
      set({ packBase, base: packBase, packs: res.packs });
      saveStore.read(AUTOSAVE_SLOT)
        .then((raw) => {
          const f = raw as { label?: string; savedAt?: string } | undefined;
          if (f?.label) set({ autosave: { label: f.label, savedAt: f.savedAt ?? '' } });
        })
        .catch(() => set({ saveNotes: ['This browser is not letting the game store saves (private window?). Play works, but nothing is kept.'] }));
    },

    continueSave: async () => {
      try {
        const raw = await saveStore.read(AUTOSAVE_SLOT);
        if (!raw) { set({ autosave: null }); return; }
        load(get, set, raw);
      } catch (e) {
        set({ saveNotes: [e instanceof SaveError ? e.message : `Couldn't load the save: ${(e as Error).message}`] });
      }
    },

    exportSave: async () => {
      const g = get();
      let file = currentFile(g);
      if (!file) {
        const raw = await saveStore.read(AUTOSAVE_SLOT);
        if (!raw) return null;
        file = readSaveFile(raw, g.packs).save;
      }
      const slug = file.label.split(',')[0]!.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const d = file.play.date;
      return { name: `studio-head-${slug}-${d.year}-w${String(d.week).padStart(2, '0')}.json`, text: saveToText(file) };
    },

    importSave: async (text) => {
      try {
        let raw: unknown;
        try { raw = JSON.parse(text); } catch { throw new SaveError('That file is not a STUDIO HEAD save.'); }
        const { save: file } = readSaveFile(raw, get().packs);
        load(get, set, file);
        await saveStore.write(AUTOSAVE_SLOT, file);
        set({ autosave: { label: file.label, savedAt: file.savedAt } });
      } catch (e) {
        set({ saveNotes: [e instanceof SaveError ? e.message : `Couldn't import the save: ${(e as Error).message}`] });
      }
    },

    startStudio: async (studioId, startYear) => {
      const packBase = get().packBase!;
      if (get().building) return;
      // The UI may use real randomness for a new save's seed; the engine never does.
      const seed = Math.random().toString(36).slice(2, 10);
      let past;
      if (startYear > FIRST_START_YEAR) {
        // Play the years in between in slices, so the page can show progress.
        const builder = createWorldBuilder(packBase, startYear, seed);
        set({ building: { year: builder.year(), target: startYear, progress: 0 } });
        while (!builder.step(13)) {
          set({ building: { year: builder.year(), target: startYear, progress: builder.progress() } });
          await new Promise((r) => setTimeout(r, 0));
        }
        past = builder.result();
      }
      const game = startGame(packBase, studioId, startYear, seed, past);
      set({ ...gameState(packBase, game), building: null, phase: 'pitch', view: { kind: 'hub' }, last: null, draft: emptyDraft(), saveNotes: [], screen: 'game' });
      autosave(get, set);
    },

    setPhase: (phase) => set({ phase }),
    setDraft: (patch) => set({ draft: { ...get().draft, ...patch } }),

    newPitches: () => {
      const { base, save } = get();
      if (!base || !save) return;
      const o = offerPitches(playContext(base, save), save);
      const play = { ...o.save, desk: { offers: o.offers, arrived: save.date } };
      set({ save: play, offers: o.offers, draft: emptyDraft() });
    },

    choices: () => {
      const { draft: d } = get();
      if (!d.offer || !d.directorId || !d.release || d.marketing === undefined) return null;
      const cast = d.cast.filter((c): c is CastSlot => c !== null);
      return {
        pitch: d.offer.pitch, directorId: d.directorId, cast, budget: Math.round(d.offer.budgetNeeded * d.budgetRatio),
        beatIds: d.beatIds, marketing: d.marketing, release: d.release,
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
    simUntil: () => advance((base, game) => simUntil(base, game, undefined, stopSet(useOptions.getState()))),
    setView: (view) => set({ view }),
    setScreen: (screen) => set({ screen }),
    overlay: null,
    setOverlay: (overlay) => set({ overlay }),
    saveNow: () => autosave(get, set),

    quit: () => {
      // Leaving always saves first, whatever the autosave option.
      if (get().save) autosave(get, set);
      set({
        save: null, base: get().packBase, world: emptyWorld(), phase: 'pitch', view: { kind: 'hub' }, last: null,
        draft: emptyDraft(), offers: [], screen: 'menu', overlay: null,
      });
      return saving;
    },
  };
});
