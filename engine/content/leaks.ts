import type { Database } from '../model/pack';
import { UNIVERSE_COLLECTIONS } from '../model/pack';

/**
 * Finds anything of the base universe in a text (a serialized game or database played in a replacement universe):
 * its record ids, and the names of its people, studios, franchises, characters and rights holders. Films, source material and
 * storylines are found by id only: their titles read like the invented titles of the shared word lists and can coincide.
 */
export function baseLeaks(base: Database, text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/base:(?:actor|director|studio|film|franchise|character|holder|property|arc|universe)\.[a-z0-9_]+/g)) out.add(m[0]);
  for (const c of UNIVERSE_COLLECTIONS) {
    if (c === 'films' || c === 'properties' || c === 'arcs') continue;
    for (const r of Object.values(base[c]) as { name?: string | { first: string; last: string }; shortName?: string }[]) {
      for (const n of [typeof r.name === 'string' ? r.name : r.name ? `${r.name.first} ${r.name.last}` : '', r.shortName ?? '']) {
        if (n.length >= 6 && new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(text)) out.add(n);
      }
    }
  }
  return [...out];
}
