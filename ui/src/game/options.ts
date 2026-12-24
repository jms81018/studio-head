import { create } from 'zustand';
import type { CastingStyle, InboxKind } from '../../../engine';

/**
 * Player options: kept per computer (localStorage), never in saves. Game rules such as difficulty
 * belong to each game and live in the save (step 8).
 */
export type AutosaveEvery = 'week' | 'month' | 'key';
export type TextSize = 'small' | 'normal' | 'large';

export interface Options {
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
  { kind: 'opening', label: 'Opening weekend', note: 'one of your films opens' },
  { kind: 'results', label: 'Final results', note: 'a film finishes its run' },
  { kind: 'board', label: 'Year-end report', note: 'the board looks at last year' },
  { kind: 'agent', label: 'Agents\' offers', note: 'an agent wants the lead in a script you own, or brings you a director\'s script' },
  { kind: 'deal', label: 'Contracts', note: 'a deal of ours is about to end, or has' },
  { kind: 'rights', label: 'Rights', note: 'film rights of yours are about to end, or have' },
  { kind: 'story', label: 'Promises', note: 'audiences are about to stop waiting for a story you left open' },
  { kind: 'money', label: 'Money warnings', note: 'the studio is overdrawn' },
];

export const DEFAULT_OPTIONS: Options = {
  stops: Object.fromEntries(STOP_KINDS.map((k) => [k.kind, true])),
  autosave: 'week',
  textSize: 'normal',
  confirmOverwrite: true,
  castingStyle: 'balanced',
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
  if (typeof document !== 'undefined') document.documentElement.dataset.textSize = o.textSize;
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
      const { stops, autosave, textSize, confirmOverwrite, castingStyle } = { ...get(), ...patch };
      const next: Options = { stops, autosave, textSize, confirmOverwrite, castingStyle };
      set(next);
      store(next);
    },
    reset: () => { set(DEFAULT_OPTIONS); store(DEFAULT_OPTIONS); },
  };
});

/** The kinds that stop the sim under the current options. */
export const stopSet = (o: Options): ReadonlySet<InboxKind> =>
  new Set(STOP_KINDS.filter((k) => o.stops[k.kind] !== false).map((k) => k.kind));
