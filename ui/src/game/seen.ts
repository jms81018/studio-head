import { create } from 'zustand';

/**
 * Opening weekends the player has already watched, so the big banner takes over the hub only once.
 * Kept per computer, not in the save: it is about the screen, not the game.
 */
const KEY = 'studio-head:seen-openings';
const KEEP = 60;
const read = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]; } catch { return []; } };

export const useSeen = create<{ seen: string[]; closed: string[]; see: (id: string) => void; close: (id: string) => void }>((set, get) => ({
  seen: read(),
  closed: [],
  see: (id) => {
    if (get().seen.includes(id)) return;
    const seen = [...get().seen, id].slice(-KEEP);
    try { localStorage.setItem(KEY, JSON.stringify(seen)); } catch { /* a full or blocked store only means the banner shows again */ }
    set({ seen });
  },
  close: (id) => set({ closed: [...get().closed, id] }),
}));
export const openingKey = (saveSeed: string | number, filmId: string) => `${saveSeed}:${filmId}`;
