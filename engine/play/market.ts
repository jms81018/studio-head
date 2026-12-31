/**
 * Planned films changing hands (docs/proposals/real-slate.md, step 3).
 *
 *   you let one go  → another studio may pick it up and release it some months later than planned.
 *   rivals open one → a few films a month are open to bids. Win one and it is yours, with its people; the rival's date is free.
 *
 * Which films open, who picks one up and how a bid is answered are fixed by the save's seed, so reloading changes nothing.
 */
import type { PlannedFilm } from '../model/entities';
import { Rng } from '../rng/rng';
import { ownsPlanned, plansYear } from '../sim/background';
import type { SimContext } from '../sim/quality';
import { absWeek, fromAbsWeek } from '../ai/bots';
import { attachedPeople, projectFor } from './own';
import { focusActive, studioFocus, submissionsSetting } from './scripts';
import type { Bid, BidLevel, MovedFilm, PlaySave, StudioProject } from './state';
import type { SaveWorld } from '../save/save';

const settings = (ctx: SimContext) => ctx.cfg.boxOffice.plannedFilms?.market;
const opens = (f: Pick<PlannedFilm, 'year' | 'week'>) => absWeek({ year: f.year, week: f.week });

/** Who makes a film the player's studio lets go, and when. Undefined: nobody wants it. */
export function pickUp(ctx: SimContext, play: PlaySave, planId: string): MovedFilm | undefined {
  const m = settings(ctx);
  const f = ctx.db.planned_films[planId];
  if (!m || !f || !play.planned) return undefined;
  const rng = new Rng(`${play.saveSeed}:pickup:${planId}`);
  const late = rng.int(m.delayWeeks[0], m.delayWeeks[1]);
  const wanted = rng.chance(m.pickUpChance);
  // Early enough for the buyer to cast and shoot it like any other film.
  const date = fromAbsWeek(Math.max(opens(f) + late, absWeek(play.date) + ctx.cfg.studioSim.leadTimeWeeks + 1));
  // The studio it was planned with goes ahead without you.
  if (f.studioId !== play.studioId) return { planId, studioId: f.studioId, ...date };
  const studioId = wanted ? buyer(ctx, play, f, rng) : undefined;
  return studioId ? { planId, studioId, ...date } : undefined;
}

/** A finished film sold before the game began: it keeps its date. */
export function soldFilm(ctx: SimContext, play: PlaySave, f: PlannedFilm): MovedFilm | undefined {
  const studioId = f.studioId !== play.studioId ? f.studioId : buyer(ctx, play, f, new Rng(`${play.saveSeed}:pickup:${f.id}`));
  return studioId ? { planId: f.id, studioId, year: f.year, week: f.week } : undefined;
}

/** The studio it was made with, if there is one; else by size and specialty, as rivals' generated films are dealt out. */
function buyer(ctx: SimContext, play: PlaySave, f: PlannedFilm, rng: Rng): string | undefined {
  const own = ctx.cfg.boxOffice.rivalStudios;
  const studios = Object.values(ctx.db.studios).filter((s) => s.id !== play.studioId && (!s.producer || s.producer.owns));
  const partner = f.partners.find((id) => studios.some((s) => s.id === id));
  if (partner) return partner;
  return studios.length ? rng.weighted(studios, (s) => (own ? own.tierWeight[s.tier] * (own.offGenre + Math.max(0, s.genreSpecialties[f.genre] ?? 0)) : 1)).id : undefined;
}

// ─── Bids ───────────────────────────────────────────────────────────────────

/** A rival's film open to bids. The script grade and costs are what the readers and the budget office make of it. */
export interface OpenFilm { film: PlannedFilm; project: StudioProject; ask: number; until: number; prices: Record<BidLevel, number> }

/** Rival films open to bids this week, soonest to close first. */
export function openFilms(ctx: SimContext, play: PlaySave): OpenFilm[] {
  const m = settings(ctx);
  if (!m || !play.planned || submissionsSetting(ctx, play) === 'off') return [];
  const now = absWeek(play.date);
  const gone = new Set([...(play.moved ?? []).map((x) => x.planId), ...(play.taken ?? [])]);
  const all = Object.values(ctx.db.planned_films);
  const near = all.filter((f) => { const d = opens(f) - now; return d > m.aheadWeeks[0] - m.openWeeks && d <= m.aheadWeeks[1]; });
  if (!near.length) return [];
  const focus = studioFocus(ctx, play);
  const hard = focus.hard && focusActive(ctx, focus) ? focus.weights : undefined;
  // Nobody sells the next film of a running series.
  const forSale = (f: PlannedFilm) => !f.series && !ownsPlanned(ctx.db, play.studioId, f);
  const years = new Set(all.map((f) => f.year)).size;
  const chance = Math.min(1, (m.perMonth * 12 * years) / Math.max(1, all.filter(forSale).length));
  const open = near.filter(forSale).flatMap((f) => {
    if (gone.has(f.id) || (hard && !hard[f.genre])) return [];
    const rng = new Rng(`${play.saveSeed}:open:${f.id}`);
    if (!rng.chance(chance)) return [];
    const from = opens(f) - rng.int(m.aheadWeeks[0], m.aheadWeeks[1]);
    return now >= from && now < from + m.openWeeks ? [{ f, until: from + m.openWeeks }] : [];
  });
  if (!open.length) return [];
  const with_ = withPeople(ctx, play, open.map((x) => x.f));
  return open.flatMap(({ f, until }) => {
    const project = projectFor(with_, play, f, play.date);
    if (!project) return [];
    const ask = Math.round(project.price * m.askMultiple);
    const prices = { low: Math.round(ask * m.offers.low.price), ask: Math.round(ask * m.offers.ask.price), high: Math.round(ask * m.offers.high.price) };
    return [{ film: f, project, ask, until, prices }];
  }).sort((a, b) => a.until - b.until || a.film.id.localeCompare(b.film.id));
}

function withPeople(ctx: SimContext, play: PlaySave, films: PlannedFilm[]): SimContext {
  const p = attachedPeople(ctx, play, films);
  const add = <T extends { id: string }>(rec: Record<string, T>, l: T[]) => ({ ...Object.fromEntries(l.map((x) => [x.id, x])), ...rec });
  return { ...ctx, db: { ...ctx.db, actors: add(ctx.db.actors, p.actors), directors: add(ctx.db.directors, p.directors) } };
}

/** Why we can't offer that (empty = we can). */
export function bidProblems(ctx: SimContext, play: PlaySave, planId: string, level: BidLevel): string[] {
  const m = settings(ctx);
  const film = openFilms(ctx, play).find((x) => x.film.id === planId);
  if (play.over) return ['The game is over.'];
  if (!m || !film) return ['That film is no longer open to bids.'];
  const others = (play.bids ?? []).filter((b) => b.planId !== planId);
  if (others.length >= m.maxBids) return [`We can have ${m.maxBids} offers out at once.`];
  return film.prices[level] + others.reduce((s, b) => s + b.price, 0) > play.cash ? ['Not enough cash to back that offer.'] : [];
}

/** What came of last week's offers. A won film joins the projects, paid for, and its people join the game. */
export function answerBids(ctx: SimContext, play: PlaySave): { won: { film: PlannedFilm; project: StudioProject }[]; lost: { film: PlannedFilm; bid: Bid }[]; people: SaveWorld['people'] } {
  const out = { won: [] as { film: PlannedFilm; project: StudioProject }[], lost: [] as { film: PlannedFilm; bid: Bid }[], people: { actors: [], directors: [] } as SaveWorld['people'] };
  const m = settings(ctx);
  const bids = (play.bids ?? []).filter((b) => b.week < absWeek(play.date));
  if (!m || !bids.length) return out;
  let cash = play.cash;
  for (const bid of bids) {
    const film = ctx.db.planned_films[bid.planId];
    if (!film) continue;
    // One roll per film: a better offer can only help.
    const won = bid.price <= cash && new Rng(`${play.saveSeed}:bid:${film.id}`).next() < m.offers[bid.level].chance;
    if (!won) { out.lost.push({ film, bid }); continue; }
    const project = projectFor(withPeople(ctx, play, [film]), play, film, play.date);
    if (!project) { out.lost.push({ film, bid }); continue; }
    cash -= bid.price;
    out.won.push({ film, project: { ...project, price: bid.price, paid: true } });
  }
  out.people = attachedPeople(ctx, play, out.won.map((w) => w.film)) as SaveWorld['people'];
  return out;
}

/** People who come with a film join the game; someone already here is tied to this film too. */
export function joinPeople(world: SaveWorld, extra: SaveWorld['people']): SaveWorld {
  const merge = <T extends { id: string; attachedTo?: string[] }>(have: T[], add: T[]): T[] => {
    const by = new Map(add.map((p) => [p.id, p]));
    const kept = have.map((p) => { const x = by.get(p.id); by.delete(p.id); return x ? { ...p, attachedTo: [...new Set([...(p.attachedTo ?? []), ...(x.attachedTo ?? [])])] } : p; });
    return [...kept, ...by.values()];
  };
  if (!extra.actors.length && !extra.directors.length) return world;
  return { ...world, people: { actors: merge(world.people.actors, extra.actors), directors: merge(world.people.directors, extra.directors) } };
}

/** The slate covers films a studio could start on now, so the desk gets those instead of invented scripts. */
export function slateCovers(ctx: SimContext, play: PlaySave): boolean {
  const m = settings(ctx);
  if (!m || !play.planned) return false;
  const now = absWeek(play.date);
  return Object.values(ctx.db.planned_films).some((f) => plansYear(ctx, f.year) && opens(f) >= now + m.aheadWeeks[0] && opens(f) <= now + m.aheadWeeks[1]);
}
