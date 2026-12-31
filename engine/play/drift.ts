/**
 * Rivals making up their own minds (docs/proposals/what-if.md, W2). Some of their planned films get another lead or director,
 * another date, another studio, or are never made. Worked out once at the start from the save's seed, for reasons a studio
 * could have: who suits the part, who is about as famous, who is free. The news breaks when the decision falls.
 */
import { billedAs } from '../model/entities';
import type { Actor, Director, PlannedCredit, PlannedFilm } from '../model/entities';
import { Rng } from '../rng/rng';
import { absWeek, fromAbsWeek } from '../ai/bots';
import { ageAt, isWorking, personStatsAt } from '../sim/aging';
import { ownsPlanned } from '../sim/background';
import type { SimContext } from '../sim/quality';
import { startWeek } from '../world/universe';
import type { Decision, WorldHistory } from './state';

const opens = (f: Pick<PlannedFilm, 'year' | 'week'>) => absWeek({ year: f.year, week: f.week });
type What = 'cast' | 'crew' | 'move' | 'cancel' | 'studio';
/** Weeks before opening that each decision falls (from, to). */
const WHEN: Record<What, [number, number]> = { cast: [44, 60], crew: [48, 64], move: [12, 36], cancel: [36, 60], studio: [44, 64] };

export interface Drift { planned: Record<string, PlannedFilm | null>; log: Omit<Decision, 'by'>[] }

/** `fixed`: films a scenario has already decided. */
export function driftRivals(ctx: SimContext, level: WorldHistory, studioId: string, startYear: number, saveSeed: string, fixed: ReadonlySet<string>): Drift {
  const p = ctx.cfg.boxOffice.plannedFilms;
  const out: Drift = { planned: {}, log: [] };
  if (!p?.drift.enabled) return out;
  const { rate, rolls, ideas, what } = p.drift.levels[level];
  const start = absWeek({ year: startYear, week: startWeek(ctx) });
  const settled = start + p.own.inheritWeeks;
  const at = { year: startYear, week: 1 };
  const draw = new Map<string, number>();
  const drawOf = (a: Actor) => { let d = draw.get(a.id); if (d === undefined) draw.set(a.id, (d = personStatsAt(ctx.cfg, a, at, ctx.statChanges).stats.draw ?? 40)); return d; };
  const all = Object.values(ctx.db.planned_films).sort((a, b) => opens(a) - opens(b) || a.id.localeCompare(b.id));
  // Who is shooting what: nobody leads or directs two films within half a year of each other.
  const jobs = new Map<string, number[]>();
  const job = (id: string, w: number) => { const l = jobs.get(id); if (l) l.push(w); else jobs.set(id, [w]); };
  for (const f of all) for (const c of f.credits) if (c.personId && (c.role === 'lead' || c.role === 'voice' || c.role === 'director')) job(c.personId, opens(f));
  const free = (id: string, w: number) => !(jobs.get(id) ?? []).some((x) => Math.abs(x - w) < 26);
  const name = (x: Actor | Director) => billedAs(x.name);
  const studio = (id: string) => ctx.db.studios[id]?.shortName ?? ctx.db.studios[id]?.name ?? id;
  const month = (w: number) => { const d = fromAbsWeek(w); return `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][Math.min(11, Math.floor(((d.week - 1) * 12) / 52))]} ${d.year}`; };

  /** Decisions already due when the game opens are spread over the first months, or the first week's news would be nothing else. */
  const when = (w: number, rng: Rng) => (w > start ? w : start + rng.int(1, 16));

  const replace = <P extends Actor | Director>(f: PlannedFilm, credit: PlannedCredit, pool: P[], rng: Rng): P | undefined => {
    const was = credit.personId ? ctx.db.actors[credit.personId] ?? ctx.db.directors[credit.personId] : undefined;
    const age = was ? ageAt(was, f.year) : credit.birthYear ? f.year - credit.birthYear : undefined;
    const gender = was?.gender ?? credit.gender;
    const actor = credit.role !== 'director';
    const fame = actor ? (was ? drawOf(was as Actor) : p.unknownLeadMax) : 0;
    const on = new Set(f.credits.map((c) => c.personId));
    const pick = pool.filter((x) => x.id !== credit.personId && !on.has(x.id) && !x.attachedTo && (!actor || !gender || x.gender === gender) && isWorking(ctx.cfg, x, f.year, actor ? undefined : 0) && free(x.id, opens(f)));
    if (!pick.length) return undefined;
    return rng.weighted(pick, (x) => 1e-6 + Math.max(0.1, 1 + (x.genres[f.genre] ?? 0) / 30)
      * (actor ? Math.exp(-(((drawOf(x as Actor) - fame) / 12) ** 2)) * (age === undefined ? 1 : Math.exp(-(((ageAt(x, f.year) - age) / p.drift.ageSpread) ** 2))) : 1));
  };

  for (const plan of all) {
    if (opens(plan) <= settled || fixed.has(plan.id) || ownsPlanned(ctx.db, studioId, plan)) continue;
    const rng = new Rng(`${saveSeed}:drift:${plan.id}`);
    let f = plan;
    const done = new Set<What>();
    for (let i = 0; i < rolls; i++) {
      if (!rng.chance(rate)) continue;
      const kind = rng.weighted(Object.keys(what) as What[], (k) => (done.has(k) ? 0 : what[k]));
      done.add(kind);
      const [far, near] = [WHEN[kind][1], WHEN[kind][0]];
      const note = (d: Partial<Decision>) => out.log.push({ week: when(opens(plan) - rng.int(near, far), rng), do: kind, filmId: plan.id, title: plan.title, ...d });
      if (kind === 'cancel') { note({}); out.planned[plan.id] = null; break; }
      if (kind === 'move') {
        const [lo, hi] = p.drift.moveWeeks;
        const to = Math.max(settled + 1, opens(f) + rng.int(lo, hi) * (rng.chance(0.75) ? 1 : -1));
        note({ was: month(opens(f)), now: month(to) });
        f = { ...f, ...fromAbsWeek(to) };
      } else if (kind === 'studio') {
        const others = Object.values(ctx.db.studios).filter((s) => s.id !== studioId && s.id !== f.studioId && (!s.producer || s.producer.owns));
        if (!others.length) continue;
        const to = rng.weighted(others, (s) => (s.tier === ctx.db.studios[f.studioId]?.tier ? 3 : 1) * (1 + Math.max(0, s.genreSpecialties[f.genre] ?? 0)));
        note({ was: studio(f.studioId), now: studio(to.id) });
        f = { ...f, studioId: to.id, partners: [] };
      } else {
        const credit = f.credits.find((c) => (kind === 'crew' ? c.role === 'director' : c.role === 'lead' || c.role === 'voice'));
        const who = credit && replace<Actor | Director>(f, credit, Object.values(kind === 'crew' ? ctx.db.directors : ctx.db.actors), rng);
        if (!credit || !who) continue;
        const known = credit.personId ? ctx.db.actors[credit.personId] ?? ctx.db.directors[credit.personId] : undefined;
        note({ was: known ? name(known) : credit.name, now: name(who) });
        if (credit.personId) jobs.set(credit.personId, (jobs.get(credit.personId) ?? []).filter((w) => w !== opens(plan)));
        job(who.id, opens(f));
        f = { ...f, credits: f.credits.map((c) => (c === credit ? { personId: who.id, name: name(who), role: c.role } : c)) };
      }
      out.planned[plan.id] = f;
    }
  }
  for (const idea of Object.values(ctx.db.film_ideas)) {
    if (ctx.db.planned_films[idea.id] || opens(idea) <= settled || fixed.has(idea.id) || ownsPlanned(ctx.db, studioId, idea)) continue;
    const rng = new Rng(`${saveSeed}:drift:${idea.id}`);
    if (!rng.chance(ideas)) continue;
    out.planned[idea.id] = idea;
    out.log.push({ week: when(opens(idea) - rng.int(44, 64), rng), do: 'make', filmId: idea.id, title: idea.title, now: month(opens(idea)) });
  }
  out.log.sort((a, b) => a.week - b.week || a.filmId.localeCompare(b.filmId));
  return out;
}
