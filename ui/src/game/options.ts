import { create } from 'zustand';
import type { CastingStyle, InboxKind } from '../../../engine';

/**
 * Player options: kept per computer (localStorage), never in saves. Game rules such as difficulty
 * belong to each game and live in the save (step 8).
 */
export type AutosaveEvery = 'week' | 'month' | 'key';
export type TextSize = 'small' | 'normal' | 'large';

export interface Options {
  /** Also stop this many weeks before one of our films opens; 0 = don't. */
  beforeOpening: 0 | 1 | 2 | 4 | 8;
  /** Trouble on set whose dearest answer costs less than this is left to the line producer; 0 = always ask. */
  leaveUnder: number;
  /** Talk a new player through their first film. */
  guide: boolean;
  /** Stronger lines and brighter small text. */
  contrast: boolean;
  /** Nothing moves by itself: no animation, and the news line stays put. */
  still: boolean;
  /** Which kinds of in-tray item stop "sim until something needs me". */
  stops: Partial<Record<InboxKind, boolean>>;
  autosave: AutosaveEvery;
  textSize: TextSize;
  confirmOverwrite: boolean;
  /** The casting director's brief, kept from film to film. */
  castingStyle: CastingStyle;
}

/** The in-tray items that can stop the sim, in the order Options lists them. */
export const STOP_KINDS: { kind: InboxKind; label: string; note: string }[] = [
  { kind: 'scripts', label: 'New scripts', note: 'when the desk runs out and fresh scripts arrive' },
  { kind: 'campaign', label: 'A campaign starts', note: 'four weeks before one of your films opens' },
  { kind: 'production', label: 'Decisions on a film', note: 'trouble on set, a test screening, a date it can’t make; unanswered, the line producer decides after a week' },
  { kind: 'opening', label: 'Opening weekend', note: 'one of your films opens' },
  { kind: 'results', label: 'Final results', note: 'a film finishes its run' },
  { kind: 'board', label: 'Year-end report', note: 'the board looks at last year' },
  { kind: 'agent', label: 'Agents\' offers', note: 'an agent wants the lead in a script you own, or brings you a director\'s script' },
  { kind: 'deal', label: 'Contracts', note: 'a deal of ours is about to end, or has' },
  { kind: 'rights', label: 'Rights', note: 'film rights of yours are about to end, or have' },
  { kind: 'story', label: 'Promises', note: 'audiences are about to stop waiting for a story you left open' },
  { kind: 'tv', label: 'Television', note: 'a network answers, or a show of ours is in trouble' },
  { kind: 'awards', label: 'Awards', note: 'a film or person of ours is nominated, and the big night' },
  { kind: 'money', label: 'Money warnings', note: 'the studio is overdrawn' },
];

export const DEFAULT_OPTIONS: Options = {
  stops: Object.fromEntries(STOP_KINDS.map((k) => [k.kind, true])),
  autosave: 'week',
  textSize: 'normal',
  confirmOverwrite: true,
  castingStyle: 'balanced',
  beforeOpening: 0,
  leaveUnder: 0,
  guide: true,
  contrast: false,
  still: false,
};

const KEY = 'studio-head:options';

function read(): Options {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (!raw) return DEFAULT_OPTIONS;
    const o = JSON.parse(raw) as Partial<Options>;
    return { ...DEFAULT_OPTIONS, ...o, stops: { ...DEFAULT_OPTIONS.stops, ...(o.stops ?? {}) } };
  } catch {
    return DEFAULT_OPTIONS;
  }
}

interface OptionsState extends Options {
  set: (patch: Partial<Options>) => void;
  reset: () => void;
}

function apply(o: Options) {
  // Typed by hand: the engine's tests read this file too, and they know no browser.
  const d = (globalThis as { document?: { documentElement: { dataset: Record<string, string> } } }).document?.documentElement.dataset;
  if (d) { d.textSize = o.textSize; d.contrast = o.contrast ? 'high' : ''; d.still = o.still ? 'yes' : ''; }
}

export const useOptions = create<OptionsState>((set, get) => {
  const initial = read();
  apply(initial);
  const store = (o: Options) => {
    apply(o);
    try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* private window: options last for this session only */ }
  };
  return {
    ...initial,
    set: (patch) => {
      const all = { ...get(), ...patch } as Options;
      const next = Object.fromEntries(Object.keys(DEFAULT_OPTIONS).map((k) => [k, all[k as keyof Options]])) as unknown as Options;
      set(next);
      store(next);
    },
    reset: () => { set(DEFAULT_OPTIONS); store(DEFAULT_OPTIONS); },
  };
});

/** The kinds that stop the sim under the current options. */
export const stopSet = (o: Options): ReadonlySet<InboxKind> =>
  new Set(STOP_KINDS.filter((k) => o.stops[k.kind] !== false).map((k) => k.kind));
