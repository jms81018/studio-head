/** Who owns a work in this save (docs/proposals/what-if.md, W8): the pack's word, until a scenario or a sale changes it. */
import { absWeek } from '../ai/bots';
import type { Database } from '../model/pack';
import type { Decision, PlaySave } from './state';

const cache = new WeakMap<object, WeakMap<object, Database>>();
/** The database with this save's owners laid over it. The same one when nothing changed hands. Cached. */
export function withOwners(db: Database, owners: PlaySave['owners']): Database {
  if (!owners || !Object.keys(owners).length) return db;
  let by = cache.get(db);
  if (!by) cache.set(db, (by = new WeakMap()));
  let out = by.get(owners);
  if (!out) {
    const properties = { ...db.properties };
    const was = new Map<string, string>();
    for (const [id, holderId] of Object.entries(owners)) {
      const p = db.properties[id];
      if (!p || p.holderId === holderId) continue;
      was.set(id, p.holderId);
      // What the old owner could do as the owner goes with it. Everyone else's licenses run on.
      properties[id] = { ...p, holderId, startingRights: p.startingRights.filter((r) => r.studioId !== p.holderId) };
    }
    const rights = Object.fromEntries(Object.entries(db.rights).filter(([, r]) => was.get(r.propertyId) !== r.studioId || !was.has(r.propertyId)));
    by.set(owners, (out = { ...db, properties, rights }));
  }
  return out;
}

export const ownerName = (db: Pick<Database, 'studios' | 'rights_holders'>, id: string) => db.studios[id]?.shortName ?? db.studios[id]?.name ?? db.rights_holders[id]?.name ?? id;
/** A work changes hands. Changes `play`. */
export function changeOwner(db: Database, play: PlaySave, propertyId: string, to: string, by: Decision['by']): void {
  const p = withOwners(db, play.owners).properties[propertyId];
  if (!p || p.holderId === to) return;
  play.owners = { ...play.owners, [propertyId]: to };
  play.decisions = [...(play.decisions ?? []), { week: absWeek(play.date), by, do: 'owner', filmId: '', title: p.name, was: ownerName(db, p.holderId), now: ownerName(db, to) }];
}
