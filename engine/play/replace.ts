/**
 * Replacing someone on a film before it wraps (docs/proposals/contracts.md C3, what-if.md W5). It costs their settlement, the new
 * fee, scenes shot again and weeks; how good the film is follows from the new person, by the usual rules. Part of contracts, so off with them.
 */
import { absWeek } from '../ai/bots';
import type { CastSlot } from '../model/production';
import { actorFee, directorFee } from '../sim/salary';
import { feeScaleOf } from '../sim/parts';
import type { SimContext } from '../sim/quality';
import { contractsOn, dealFee, dealWith, filmCtx, marketCtx, marketFee, ownView } from './contracts';
import { actorOptions, bookingClash, directorOptions, draftPlan, roleClash, type ActorOption, type DirectorOption } from './desk';
import { actorsFreeAt } from './schedule';
import type { PlaySave, Production } from './state';
import { moneyText } from './text';

export interface ReplaceQuote {
  /** Share of the shoot already done, 0–1. */
  done: number;
  /** The old fee we don't get back, the new person's fee, and scenes shot again. */
  settlement: number; fee: number; reshoot: number;
  /** Cash that leaves now. */
  due: number;
  weeks: number;
  problems: string[];
}
const slotOf = (p: Production, id: string): CastSlot | undefined => p.cast.find((c) => c.personId === id);
const shotShare = (p: Production, now: number) => Math.min(1, Math.max(0, (now - p.schedule.shootStart) / Math.max(1, p.schedule.wrap - p.schedule.shootStart)));

/** Who could step in: free until the wrap, best fit first. */
export function standIns(ctx: SimContext, play: PlaySave, p: Production, personId: string): (ActorOption | DirectorOption)[] {
  const others = new Set([p.directorId, ...p.cast.map((c) => c.personId)]);
  const plan = draftPlan(play, p.pitch, p.budget);
  if (personId === p.directorId) return directorOptions(ctx, play, plan).filter((o) => !o.busy && !others.has(o.director.id));
  return actorOptions(ctx, play, plan).filter((o) => !others.has(o.actor.id) && !clash(ctx, play, p, personId, o.actor.id));
}
function clash(ctx: SimContext, play: PlaySave, p: Production, oldId: string, newId: string) {
  const now = absWeek(play.date), mine = ownView(play);
  return oldId === p.directorId ? bookingClash(mine, newId, now, p.schedule.ready) : roleClash(ctx, mine, newId, now, actorsFreeAt(ctx, p.schedule, now), slotOf(p, oldId)!.role);
}

export function replaceQuote(ctx: SimContext, play: PlaySave, p: Production, oldId: string, newId?: string): ReplaceQuote {
  const c = ctx.cfg.contracts.replace, now = absWeek(play.date);
  const slot = slotOf(p, oldId), directing = oldId === p.directorId;
  const problems: string[] = [];
  if (!contractsOn(ctx)) problems.push('Contracts are switched off.');
  if (!slot && !directing) problems.push('They aren’t on this film.');
  if (p.result || now >= p.schedule.wrap) problems.push('The shoot is over: it’s too late to replace anyone.');
  const done = shotShare(p, now), share = directing ? c.redo.director! : c.redo[slot?.role ?? 'lead'] ?? 0;
  const roles = p.cast.map((x) => x.role);
  const feeOf = (x: SimContext, id: string, date = play.date) => directing ? (ctx.db.directors[id] ? directorFee(x, ctx.db.directors[id]!, date) : 0)
    : ctx.db.actors[id] && slot ? actorFee(x, ctx.db.actors[id]!, slot.role, date, feeScaleOf(x, ctx.db.actors[id], slot.role, roles, date)) : 0;
  const paid = Math.round(feeOf(filmCtx(ctx, p), oldId, p.greenlit));
  // Before the cameras roll part of the fee comes back.
  const settlement = Math.round(paid * (now < p.schedule.shootStart ? c.settleBefore : 1));
  const reshoot = Math.round(p.budget * done * share);
  const fee = newId ? Math.round(feeOf(ctx, newId)) : 0;
  if (newId) {
    if (newId === oldId || slotOf(p, newId) || newId === p.directorId) problems.push('They are already on the film.');
    else if (!standIns(ctx, play, p, oldId).some((o) => ('director' in o ? o.director.id : o.actor.id) === newId)) problems.push('They aren’t free until the wrap.');
  }
  const due = fee + reshoot - (paid - settlement);
  if (newId && due > play.cash) problems.push(`Not enough cash: ${moneyText(due)} is due now.`);
  return { done, settlement, fee, reshoot, due, weeks: Math.ceil((p.schedule.wrap - p.schedule.shootStart) * done * share) + (directing ? c.weeks.director : c.weeks.actor), problems };
}

/** The swap itself, before delays and memos (week.ts does those). Changes `play` and `p`. */
export function swapPerson(ctx: SimContext, play: PlaySave, p: Production, oldId: string, newId: string, q: ReplaceQuote): void {
  const now = absWeek(play.date), directing = oldId === p.directorId;
  const deal = dealWith(play, newId);
  const agreed = deal ? dealFee(deal) : Math.round(marketFee(marketCtx(ctx), newId, play.date) * (ctx.loans?.[newId] ?? 1));
  // Whoever leaves takes their price with them; the new one's is fixed today, not at greenlight.
  const { [oldId]: _gone, ...fees } = p.dealFees ?? {};
  p.dealFees = { ...fees, [newId]: agreed };
  if (deal) play.deals = play.deals!.map((d) => (d === deal ? { ...d, used: d.used + 1, advance: 0, state: d.used + 1 >= d.films ? 'done' as const : d.state } : d));
  const advance = deal ? Math.min(deal.advance, agreed) : 0;
  if (directing) p.directorId = newId;
  else p.cast = p.cast.map((c) => (c.personId === oldId ? { ...c, personId: newId } : c));
  const extra = q.settlement + q.reshoot;
  p.replaceCost = (p.replaceCost ?? 0) + extra;
  p.costs = { ...p.costs, fees: p.costs.fees + q.due - q.reshoot, production: p.costs.production + q.reshoot };
  play.cash -= q.due - advance;
  play.ledger = play.ledger.map((l) => (l.year === play.date.year ? { ...l, spent: l.spent + q.due - advance } : l));
  play.grudges = [...new Set([...(play.grudges ?? []), oldId])];
  const was = play.bookings.find((b) => b.filmId === p.id && b.personId === oldId);
  play.bookings = play.bookings.flatMap((b) => (b.filmId === p.id && b.personId === oldId ? (b.from < now ? [{ ...b, to: now }] : []) : b.hold && b.personId === newId ? [] : [b]));
  play.bookings.push({ personId: newId, role: directing ? 'director' : slotOf(p, newId)!.role, from: now, to: Math.max(now + 1, was?.to ?? p.schedule.wrap), filmId: p.id, title: p.pitch.script.title, studioId: play.studioId });
}
