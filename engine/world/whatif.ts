import type { WhatIf } from '../save/save';
import type { SimContext } from '../sim/quality';

const leadOf = (f: { credits: readonly { personId?: string; name?: string; role: string }[] }) => { const c = f.credits.find((x) => x.role === 'lead' || x.role === 'voice'); return c?.personId ?? c?.name; };

function overlay<T extends { title: string; poster?: string; credits: readonly { personId?: string; name?: string; role: string }[] }>(table: Record<string, T>, over: Record<string, T | null>): Record<string, T> {
  const out = { ...table };
  for (const [id, f] of Object.entries(over)) {
    if (!f) { delete out[id]; continue; }
    // The poster shows whoever the pack's film stars, so a recast lead goes without it.
    const was = table[id];
    const { poster: _, ...rest } = f;
    out[id] = { ...rest, ...(was?.poster && was.title === f.title && leadOf(was) === leadOf(f) ? { poster: was.poster } : {}) } as T;
  }
  return out;
}

const cache = new WeakMap<SimContext, WeakMap<object, SimContext>>();
/** The pack's content with this save's different decisions laid over it. The same context when there are none. Cached. */
export function whatIfContext(packBase: SimContext, w: WhatIf | undefined): SimContext {
  if (!w || (!Object.keys(w.planned).length && !Object.keys(w.films).length)) return packBase;
  let by = cache.get(packBase);
  if (!by) cache.set(packBase, (by = new WeakMap()));
  let ctx = by.get(w);
  if (!ctx) by.set(w, (ctx = { ...packBase, planYears: new Set(Object.values(packBase.db.planned_films).map((f) => f.year)), db: { ...packBase.db, planned_films: overlay(packBase.db.planned_films, w.planned), films: overlay(packBase.db.films, w.films) } }));
  return ctx;
}
