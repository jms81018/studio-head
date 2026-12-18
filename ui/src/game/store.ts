import { create } from 'zustand';
import {
  AUTOSAVE_SLOT, defaultBalance, emptyWorld, makeFilm, readSaveFile, restoreSave, SaveError, saveToText, studioOf, toSaveFile,
  type LoadedPack, type SaveFile, type SaveWorld, newPlaySave, offerPitches, playContext,
  type CastSlot, type FilmResult, type GameDate, type LoadResult, type PitchOffer, type PlaySave, type SimContext,
} from '../../../engine';
import { idbSaves } from '../platform/idbSaves';
import { dateLabel } from './format';

/**
 * UI state for playing films. It holds a snapshot of the play save and the player's draft
 * choices; every rule lives in the engine (engine/play/desk.ts).
 */
export type Phase = 'studio' | 'pitch' | 'director' | 'cast' | 'production' | 'release' | 'premiere';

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

interface GameState {
  /** Pack content only. */
  packBase: SimContext | null;
  /** Pack content plus people generated during this save. */
  base: SimContext | null;
  packs: LoadedPack[];
  /** The world section of the save, carried through so autosaves never drop it (filled from step 6). */
  world: SaveWorld;
  /** The autosave on this browser, if any (null once checked and there is none). */
  autosave: SaveInfo | null;
  /** Last save problem or warning, shown on the studio screen. */
  saveNotes: string[];
  save: PlaySave | null;
  phase: Phase;
  offers: PitchOffer[];
  draft: Draft;
  result: FilmResult | null;
  /** The save before the last film, so the premiere can show the change. */
  before: PlaySave | null;
  init: (res: LoadResult) => void;
  continueSave: () => Promise<void>;
  /** A file to back the current game (or, on the studio screen, the autosave) up to. */
  exportSave: () => Promise<{ name: string; text: string } | null>;
  /** Read a save file, make it the autosave, and continue it. */
  importSave: (text: string) => Promise<void>;
  startStudio: (studioId: string, startYear: number) => void;
  setPhase: (p: Phase) => void;
  setDraft: (patch: Partial<Draft>) => void;
  newPitches: () => void;
  release: () => void;
  nextFilm: () => void;
  quit: () => void;
}

/** The current engine context for the save (with its stat changes applied). */
export const ctxOf = (s: { base: SimContext | null; save: PlaySave | null }): SimContext | null =>
  s.base && s.save ? playContext(s.base, s.save) : s.base;

function currentFile(g: GameState): SaveFile | null {
  const { base, save, packs, world } = g;
  if (!base || !save) return null;
  const studio = studioOf(base, save);
  const label = `${studio?.shortName ?? studio?.name ?? save.studioId}, ${dateLabel(save.date)} · ${save.films.length} film${save.films.length === 1 ? '' : 's'}`;
  return toSaveFile(save, packs, new Date().toISOString(), label, world);
}

/** Write the autosave. Failures never interrupt play; they are reported on the studio screen. */
async function autosave(get: () => GameState, set: (p: Partial<GameState>) => void) {
  const file = currentFile(get());
  if (!file) return;
  const label = file.label;
  try {
    await idbSaves.write(AUTOSAVE_SLOT, file);
    set({ autosave: { label, savedAt: file.savedAt } });
  } catch (e) {
    set({ saveNotes: [`Autosave failed: ${(e as Error).message}`] });
  }
}

/** Put a save (raw, as stored) into play. Throws SaveError if it can't be used. */
function load(get: () => GameState, set: (p: Partial<GameState>) => void, raw: unknown) {
  const { packBase, packs } = get();
  if (!packBase) return;
  const { save: file, warnings } = readSaveFile(raw, packs);
  if (!packBase.db.studios[file.play.studioId]) throw new SaveError(`The save's studio (${file.play.studioId}) isn't in the loaded packs.`);
  const restored = restoreSave(packBase, file);
  // Pitches on the desk aren't saved: a fresh set is waiting when you come back.
  const { offers, save } = offerPitches(playContext(restored.base, restored.play), restored.play);
  set({
    base: restored.base, world: file.world, save, offers, phase: 'pitch',
    draft: emptyDraft(), result: null, before: null, saveNotes: warnings,
  });
}

export const useGame = create<GameState>((set, get) => ({
  packBase: null,
  base: null,
  packs: [],
  world: emptyWorld(),
  autosave: null,
  saveNotes: [],
  save: null,
  phase: 'studio',
  offers: [],
  draft: emptyDraft(),
  result: null,
  before: null,

  init: (res) => {
    const packBase = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears };
    set({ packBase, base: packBase, packs: res.packs });
    idbSaves.read(AUTOSAVE_SLOT)
      .then((raw) => {
        const f = raw as { label?: string; savedAt?: string } | undefined;
        if (f?.label) set({ autosave: { label: f.label, savedAt: f.savedAt ?? '' } });
      })
      .catch(() => set({ saveNotes: ['This browser is not letting the game store saves (private window?). Play works, but nothing is kept.'] }));
  },

  continueSave: async () => {
    try {
      const raw = await idbSaves.read(AUTOSAVE_SLOT);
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
      const raw = await idbSaves.read(AUTOSAVE_SLOT);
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
      await idbSaves.write(AUTOSAVE_SLOT, file);
      set({ autosave: { label: file.label, savedAt: file.savedAt } });
    } catch (e) {
      set({ saveNotes: [e instanceof SaveError ? e.message : `Couldn't import the save: ${(e as Error).message}`] });
    }
  },

  startStudio: (studioId, startYear) => {
    const base = get().packBase!;
    // The UI may use real randomness for a new save's seed; the engine never does.
    const seed = Math.random().toString(36).slice(2, 10);
    const save = newPlaySave(base, studioId, startYear, seed);
    const { offers, save: s2 } = offerPitches(playContext(base, save), save);
    set({ base, world: emptyWorld(), save: s2, offers, phase: 'pitch', draft: emptyDraft(), result: null, saveNotes: [] });
    void autosave(get, set);
  },

  setPhase: (phase) => set({ phase }),
  setDraft: (patch) => set({ draft: { ...get().draft, ...patch } }),

  newPitches: () => {
    const { base, save } = get();
    if (!base || !save) return;
    const { offers, save: s2 } = offerPitches(playContext(base, save), save);
    set({ save: s2, offers, draft: emptyDraft() });
  },

  release: () => {
    const { base, save, draft } = get();
    if (!base || !save || !draft.offer || !draft.directorId || !draft.release || draft.marketing === undefined) return;
    const cast = draft.cast.filter((c): c is CastSlot => c !== null);
    const out = makeFilm(base, save, {
      pitch: draft.offer.pitch, directorId: draft.directorId, cast,
      budget: Math.round(draft.offer.budgetNeeded * draft.budgetRatio), beatIds: draft.beatIds,
      marketing: draft.marketing, release: draft.release,
    });
    set({ before: save, save: out.save, result: out.result, phase: 'premiere' });
    // Saved the moment the film is released, so a refresh during the premiere can't undo a flop.
    void autosave(get, set);
  },

  nextFilm: () => {
    const { base, save } = get();
    if (!base || !save) return;
    const { offers, save: s2 } = offerPitches(playContext(base, save), save);
    set({ save: s2, offers, draft: emptyDraft(), result: null, phase: 'pitch' });
  },

  quit: () => set({ save: null, base: get().packBase, world: emptyWorld(), phase: 'studio', draft: emptyDraft(), result: null, offers: [] }),
}));
