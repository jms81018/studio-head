import type { Database } from '../model/pack';
import type { Rng } from '../rng/rng';

/** "$9.4M" style money for headlines and memos (the UI has its own, richer formatter). */
export function moneyText(v: number): string {
  const a = Math.abs(v);
  const s = a >= 1e9 ? `$${(a / 1e9).toFixed(2)}B` : a >= 1e6 ? `$${(a / 1e6).toFixed(1)}M` : a < 500 ? '$0' : `$${Math.round(a / 1e3)}K`;
  return v < 0 ? `−${s}` : s;
}

/** Replace {key} placeholders. Unknown keys are left as they are, so a typo in a pack shows up. */
export function fillTemplate(t: string, vars: Record<string, string | number>): string {
  return t.replace(/\{(\w+)\}/g, (m, k: string) => (vars[k] !== undefined ? String(vars[k]) : m))
    .replace(POSSESSIVE, 's$1')
    .replace(PLURAL, (_, n: string, more: string, word: string) => `${n}${more}${word}${n === '1' ? '' : 's'}`)
    .replace(AN_A, '$1n $2');
}

/** "1 more week(s)" is "1 more week", "3 week(s)" is "3 weeks". */
const PLURAL = /\b(\d+)( more | )(\w+)\(s\)/g;
/** Script grades: "came back with a A-" is "an A-", "got a F" is "an F". */
const AN_A = /\b([Aa]) ([AF][+−-]?(?![\w.]))(?= *(?:$|[.,;:)]|and |on |from ))/g;

/** "Ninth Circle Films’s" → "Ninth Circle Films’" */
const POSSESSIVE = /s([’'])s\b/g;
export const tidyPossessive = (t: string) => t.replace(POSSESSIVE, 's$1');

/** A fixed phrase the game uses in one place, unless the universe's tone has its own (headlines.json `fixed.<key>`). */
export const phrase = (db: Database, key: string, fallback: string, vars: Record<string, string | number> = {}): string =>
  fillTemplate(db.lists[`headlines.fixed.${key}`]?.[0] ?? fallback, vars);

/** One variant of a headlines.json template, filled. Falls back to `fallback` when no pack has the key. */
export function headline(db: Database, rng: Rng, key: string, vars: Record<string, string | number>, fallback = ''): string {
  const list = db.lists[`headlines.${key}`] ?? [];
  return fillTemplate(list.length ? rng.pick(list) : fallback, vars);
}

/**
 * A variant of a template that isn't in `used` yet (used holds texts already showing: the in-tray,
 * this week's headlines). Variants are tried in random order. If every variant would repeat, the
 * `tails` list (headlines.<key>_tail, else headlines.tail) is used to make it different, and as a last
 * resort the date. The chosen text is added to `used`.
 */
export function freshHeadline(
  db: Database, rng: Rng, key: string, vars: Record<string, string | number>, used: Set<string>, fallback = '', stamp = '',
): string {
  const all = db.lists[`headlines.${key}`] ?? [];
  // Skip variants that need a value this moment doesn't have (e.g. a rival when nobody opened against us).
  const usable = all.filter((t) => [...t.matchAll(/\{(\w+)\}/g)].every((m) => vars[m[1]!] !== ''));
  const list = usable.length ? usable : all;
  // Prefer templates whose pattern hasn't shown up recently at all, not just texts that haven't.
  const seen = (t: string) => {
    const re = templatePattern(t);
    for (const u of used) if (re.test(u)) return true;
    return false;
  };
  const shuffled = rng.shuffle(list.length ? [...list] : [fallback]);
  const order = [...shuffled.filter((t) => !seen(t)), ...shuffled.filter((t) => seen(t))];
  let text = order.map((t) => fillTemplate(t, vars)).find((t) => !used.has(t));
  if (text === undefined) {
    const base = fillTemplate(order[0]!, vars);
    const tails = rng.shuffle([...(db.lists[`headlines.${key}_tail`] ?? db.lists['headlines.tail'] ?? [])]);
    text = tails.map((t) => `${base} ${fillTemplate(t, vars)}`).find((t) => !used.has(t)) ?? `${base}${stamp ? ` (${stamp})` : ''}`;
  }
  used.add(text);
  return text;
}

const patternCache = new Map<string, RegExp>();
/** A template as a regex that matches any text it could produce. */
function templatePattern(t: string): RegExp {
  let re = patternCache.get(t);
  if (!re) {
    const parts = t.split(/\{\w+\}/).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('\\(s\\)', 's?').replace(/\b(a) $/i, '$1n? '));
    re = new RegExp(`^${parts.join('.+?')}$`, 's');
    patternCache.set(t, re);
  }
  return re;
}

/** "‘A’, ‘B’ and ‘C’" */
export function listTitles(titles: string[]): string {
  const q = titles.map((t) => `‘${t}’`);
  return q.length <= 1 ? (q[0] ?? '') : `${q.slice(0, -1).join(', ')} and ${q.at(-1)}`;
}
