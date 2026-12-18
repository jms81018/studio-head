import { create } from 'zustand';
import {
  defaultBalance, makeFilm, newPlaySave, offerPitches, playContext,
  type CastSlot, type FilmResult, type GameDate, type LoadResult, type PitchOffer, type PlaySave, type SimContext,
} from '../../../engine';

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

interface GameState {
  base: SimContext | null;
  save: PlaySave | null;
  phase: Phase;
  offers: PitchOffer[];
  draft: Draft;
  result: FilmResult | null;
  /** The save before the last film, so the premiere can show the change. */
  before: PlaySave | null;
  init: (res: LoadResult) => void;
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

export const useGame = create<GameState>((set, get) => ({
  base: null,
  save: null,
  phase: 'studio',
  offers: [],
  draft: emptyDraft(),
  result: null,
  before: null,

  init: (res) => set({ base: { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears } }),

  startStudio: (studioId, startYear) => {
    const base = get().base!;
    // The UI may use real randomness for a new save's seed; the engine never does.
    const seed = Math.random().toString(36).slice(2, 10);
    const save = newPlaySave(base, studioId, startYear, seed);
    const { offers, save: s2 } = offerPitches(playContext(base, save), save);
    set({ save: s2, offers, phase: 'pitch', draft: emptyDraft(), result: null });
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
  },

  nextFilm: () => {
    const { base, save } = get();
    if (!base || !save) return;
    const { offers, save: s2 } = offerPitches(playContext(base, save), save);
    set({ save: s2, offers, draft: emptyDraft(), result: null, phase: 'pitch' });
  },

  quit: () => set({ save: null, phase: 'studio', draft: emptyDraft(), result: null, offers: [] }),
}));
