import type { Database } from '../model/pack';
import type { Rng } from '../rng/rng';

/** "$9.4M" style money for headlines and memos (the UI has its own, richer formatter). */
export function moneyText(v: number): string {
  const a = Math.abs(v);
  const s = a >= 1e9 ? `$${(a / 1e9).toFixed(2)}B` : a >= 1e6 ? `$${(a / 1e6).toFixed(1)}M` : `$${Math.round(a / 1e3)}K`;
  return v < 0 ? `−${s}` : s;
}

/** Replace {key} placeholders. Unknown keys are left as they are, so a typo in a pack shows up. */
export function fillTemplate(t: string, vars: Record<string, string | number>): string {
  return t.replace(/\{(\w+)\}/g, (m, k: string) => (vars[k] !== undefined ? String(vars[k]) : m));
}

/** One variant of a headlines.json template, filled. Falls back to `fallback` when no pack has the key. */
export function headline(db: Database, rng: Rng, key: string, vars: Record<string, string | number>, fallback = ''): string {
  const list = db.lists[`headlines.${key}`] ?? [];
  return fillTemplate(list.length ? rng.pick(list) : fallback, vars);
}
