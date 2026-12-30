/**
 * People a pack says die in a given week (real people, in a private universe). From that week nobody can hire them, fans
 * stop naming them, and their page says so. Films they had finished still open with them in.
 */
import { absWeek } from '../ai/bots';
import type { Actor, Director } from '../model/entities';
import type { Database } from '../model/pack';
import type { GameDate } from '../model/world';
import type { SimContext } from '../sim/quality';

/** A film shot before they died can open this many weeks after. */
export const LAST_FILMS_WEEKS = 78;

const mortal = new WeakMap<object, { id: string; week: number }[]>();
function deaths(db: Database): { id: string; week: number }[] {
  let l = mortal.get(db.actors);
  if (!l) mortal.set(db.actors, (l = [...Object.values(db.actors), ...Object.values(db.directors)].flatMap((p) => (p.died ? [{ id: p.id, week: absWeek(p.died) }] : [])).sort((a, b) => a.week - b.week || a.id.localeCompare(b.id))));
  return l;
}

const marked = new WeakMap<Database, Map<number, Database>>();
/** The same world with everyone who has died by this date marked. Cached, so the world stays the same object between deaths. */
export function withDeaths(ctx: SimContext, date: GameDate): SimContext {
  const all = deaths(ctx.db), now = absWeek(date);
  let n = 0;
  while (n < all.length && all[n]!.week <= now) n++;
  if (!n || isGone(ctx.db, all[n - 1]!.id)) return ctx;
  const byCount = marked.get(ctx.db) ?? marked.set(ctx.db, new Map()).get(ctx.db)!;
  let db = byCount.get(n);
  if (!db) {
    const mark = <P extends Actor | Director>(people: Record<string, P>): Record<string, P> => {
      const out = { ...people };
      for (const { id } of all.slice(0, n)) if (out[id]) out[id] = { ...out[id]!, gone: true } as P;
      return out;
    };
    byCount.set(n, (db = { ...ctx.db, actors: mark(ctx.db.actors), directors: mark(ctx.db.directors) }));
  }
  return { ...ctx, db };
}

export const isGone = (db: Database, id: string) => 'gone' in (db.actors[id] ?? db.directors[id] ?? {});

/** Who died in this very week. */
export const diedIn = (ctx: SimContext, week: number): (Actor | Director)[] =>
  [...new Set(deaths(ctx.db).filter((d) => d.week === week).map((d) => d.id))].flatMap((id) => ctx.db.actors[id] ?? ctx.db.directors[id] ?? []);

/** They had made it before they died: it can still open with them in it. */
export const finishedBefore = (p: Pick<Actor, 'died'>, opens: number): boolean => !!p.died && opens - absWeek(p.died) <= LAST_FILMS_WEEKS;
