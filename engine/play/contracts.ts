/**
 * Contracts, step C1 (docs/proposals/contracts.md): sign someone for several films at a price agreed today, hold a start date,
 * renew, or pay for the films you never made. Off until the owner has seen it measured (contracts.enabled).
 */
import { absWeek, fromAbsWeek } from '../ai/bots';
import type { GameDate } from '../model/world';
import type { Actor, Director } from '../model/entities';
import { Rng } from '../rng/rng';
import { isWorking, personStatsAt } from '../sim/aging';
import type { SimContext } from '../sim/quality';
import { actorFee, directorFee } from '../sim/salary';
import { clamp } from '../sim/util';
import { anyName } from './player';
import { filmGrants, isPublic, rightsOn } from './rights';
import type { Booking, PlaySave, Production } from './state';
import { moneyText } from './text';

export interface DealTerms { films: number; years: number; /** First film, a lead's fee. */ fee: number; /** Raise per film used, 0.1 = 10%. */ step: number; characterId?: string }
export interface Deal extends DealTerms {
  id: string; personId: string; used: number;
  /** Absolute weeks: signed, and the first week it no longer runs. */
  signed: number; until: number;
  /** Paid at signing and not yet taken off a fee. */
  advance: number;
  state: 'open' | 'done' | 'ended' | 'bought_out' | 'lapsed';
  /** What the unused films cost us. */
  paidOut?: number;
}
/** Where talks with someone stand. */
export interface Talks { personId: string; rounds: number; week: number; coolUntil?: number }

export const contractsOn = (ctx: SimContext) => ctx.cfg.contracts.enabled;
/** Prices on the open market, whatever we have agreed with anybody. */
export const marketCtx = (ctx: SimContext): SimContext => { if (!ctx.deals) return ctx; const { deals: _d, ...rest } = ctx; return rest; };
/** The prices this film's people were hired at. */
export const filmCtx = (ctx: SimContext, p: Pick<Production, 'dealFees'>): SimContext => (p.dealFees ? { ...ctx, deals: p.dealFees } : marketCtx(ctx));

export const dealFee = (d: Pick<Deal, 'fee' | 'step' | 'used'>, k = d.used): number => Math.round(d.fee * Math.pow(1 + d.step, k));
export const openDeals = (play: Pick<PlaySave, 'deals'>): Deal[] => (play.deals ?? []).filter((d) => d.state === 'open');
export const dealWith = (play: Pick<PlaySave, 'deals'>, personId: string): Deal | undefined => openDeals(play).find((d) => d.personId === personId);
/** personId → what a lead costs us, for playContext. */
export const agreedFees = (play: Pick<PlaySave, 'deals'>): Record<string, number> | undefined => {
  const open = openDeals(play);
  return open.length ? Object.fromEntries(open.map((d) => [d.personId, dealFee(d)])) : undefined;
};
/** Cost of the films still owed, at the agreed prices. */
export const owed = (d: Deal): number => Array.from({ length: d.films - d.used }, (_, i) => dealFee(d, d.used + i)).reduce((a, b) => a + b, 0);
export const payout = (ctx: SimContext, d: Deal): number => Math.max(0, Math.round(owed(d) * ctx.cfg.contracts.payoutShare - d.advance));
export const buyoutPrice = (ctx: SimContext, d: Deal): number => Math.round(payout(ctx, d) * (1 - ctx.cfg.contracts.buyoutCut));

// ─── Terms ──────────────────────────────────────────────────────────────────

const personOf = (ctx: SimContext, id: string): Actor | Director | undefined => ctx.db.actors[id] ?? ctx.db.directors[id];
export function marketFee(ctx: SimContext, personId: string, date: GameDate): number {
  const m = marketCtx(ctx), a = ctx.db.actors[personId], d = ctx.db.directors[personId];
  return a ? actorFee(m, a, 'lead', date) : d ? directorFee(m, d, date) : 0;
}

/** What each film of a deal should pay, as the business sees it: today's price, part of where they are heading, and their own mood. */
function wants(ctx: SimContext, play: PlaySave, personId: string, films: number, years: number): number[] {
  const c = ctx.cfg.contracts.wants;
  const now = marketFee(ctx, personId, play.date);
  const week = absWeek(play.date);
  const mood = 1 + new Rng(`${play.saveSeed}:deal:${personId}:${play.date.year}`).normal(0, c.moodSd);
  const later = Array.from({ length: films }, (_, k) => marketFee(ctx, personId, fromAbsWeek(week + Math.round(((k + 0.5) / films) * years * 52))));
  const fading = later.at(-1)! < now;
  return later.map((f) => (now + c.foresight * (f - now)) * clamp(mood, 0.85, 1.15) * (fading ? 1 - c.security : 1));
}
/** The first film's fee that would do, given the step. */
export function askingFee(ctx: SimContext, play: PlaySave, personId: string, t: Pick<DealTerms, 'films' | 'years' | 'step'>): number {
  const total = wants(ctx, play, personId, t.films, t.years).reduce((a, b) => a + b, 0);
  const raw = total / Array.from({ length: t.films }, (_, k) => Math.pow(1 + t.step, k)).reduce((a, b) => a + b, 0);
  const unit = Math.pow(10, Math.max(0, Math.floor(Math.log10(Math.max(1, raw))) - 1));
  return Math.ceil(raw / unit) * unit;
}
const drawOf = (ctx: SimContext, id: string, date: GameDate) => personStatsAt(ctx.cfg, personOf(ctx, id)!, date, ctx.statChanges).stats.draw ?? 0;
/** The most films they'll promise: big names keep their options open. */
export const mostFilms = (ctx: SimContext, play: PlaySave, personId: string): number =>
  ctx.db.actors[personId] && drawOf(ctx, personId, play.date) >= ctx.cfg.casting.starDraw ? ctx.cfg.contracts.starFilms : ctx.cfg.contracts.films[1];

export const talksWith = (play: PlaySave, personId: string): Talks | undefined => play.talks?.find((t) => t.personId === personId);
const coolNow = (play: PlaySave, id: string) => { const t = talksWith(play, id); return t?.coolUntil !== undefined && t.coolUntil > absWeek(play.date) ? t.coolUntil : undefined; };
export const roundsFor = (ctx: SimContext, personId: string): number => {
  const p = personOf(ctx, personId);
  return p && p.hidden.ego! >= ctx.cfg.contracts.egoWalks ? Math.max(1, ctx.cfg.contracts.rounds - 1) : ctx.cfg.contracts.rounds;
};

/** Why we can't sit down with them now. */
export function talkProblem(ctx: SimContext, play: PlaySave, personId: string): string | undefined {
  const p = personOf(ctx, personId);
  if (!p) return 'Only actors and directors sign for several films.';
  if (personId === play.player?.personId) return 'That’s you.';
  if (p.attachedTo) return 'They only come with their own film.';
  if (!isWorking(ctx.cfg, p, play.date.year, ctx.db.actors[personId] ? undefined : 0)) return 'They aren’t working now.';
  const d = dealWith(play, personId);
  const weeks = d ? d.until - absWeek(play.date) : 0;
  if (d && d.used < d.films - 1 && weeks > ctx.cfg.contracts.renewWeeks) return 'They are signed to us. We can renew in the deal’s last months, or on its last film.';
  const cool = coolNow(play, personId);
  if (cool) return `They won’t talk to us for ${cool - absWeek(play.date)} more weeks.`;
  return undefined;
}

export interface DealAnswer { says: 'yes' | 'price' | 'films' | 'years' | 'gone'; text: string; /** The fee that would do. */ ask?: number; left: number }

/** Put an offer to someone. A yes signs it: the advance is paid now. */
export function negotiate(ctx: SimContext, src: PlaySave, personId: string, terms: DealTerms): { play: PlaySave; answer: DealAnswer } {
  const problem = !contractsOn(ctx) ? 'Contracts are switched off.' : talkProblem(ctx, src, personId);
  if (problem) throw new Error(problem);
  const c = ctx.cfg.contracts;
  const films = Math.round(clamp(terms.films, c.films[0], c.films[1])), years = Math.round(clamp(terms.years, c.years[0], c.years[1])), step = clamp(terms.step, 0, c.stepMax);
  const now = absWeek(src.date);
  const play: PlaySave = { ...src, talks: (src.talks ?? []).filter((t) => t.personId !== personId && (t.coolUntil ?? t.week + 26) > now) };
  const name = anyName(ctx.db, play.player, personId);
  const old = talksWith(src, personId);
  const before = old && now - old.week <= 13 && old.coolUntil === undefined ? old.rounds : 0;
  const ask = askingFee(ctx, src, personId, { films, years, step });
  const offered = terms.fee / ask;
  const spare = dealWith(src, personId);
  if (spare && films < spare.films - spare.used) throw new Error('A new deal has to cover the films they still owe us.');
  const says = films > mostFilms(ctx, src, personId) ? 'films' : years > films * c.yearsPerFilm ? 'years' : offered < 1 ? 'price' : 'yes';
  if (says === 'yes') {
    const advance = Math.round(terms.fee * c.advanceShare);
    const id = `d${(play.deals?.length ?? 0) + 1}`;
    const deal: Deal = { id, personId, films, years, fee: Math.round(terms.fee), step, used: 0, signed: now, until: now + years * 52, advance: advance + (spare?.advance ?? 0), state: 'open', ...(terms.characterId ? { characterId: terms.characterId } : {}) };
    // Films still owed under the old deal go into the new one.
    play.deals = [...(play.deals ?? []).map((d) => (d === spare ? { ...d, state: 'done' as const, advance: 0 } : d)), deal];
    pay(play, advance);
    return { play, answer: { says, text: `${name} signs for ${films} films over ${years} years.`, left: 0 } };
  }
  const rounds = before + (says === 'price' && offered < c.insult ? 2 : 1);
  const left = Math.max(0, roundsFor(ctx, personId) - rounds);
  play.talks = [...play.talks!, { personId, rounds, week: now, ...(left ? {} : { coolUntil: now + c.coolWeeks }) }];
  if (!left) return { play, answer: { says: 'gone', text: says === 'price' && offered < c.insult ? `${name} takes that as an insult and walks out.` : `${name} has had enough of talking. Try again in half a year.`, left } };
  return {
    play, answer: {
      says, left, ...(says === 'price' ? { ask } : {}),
      text: says === 'films' ? `${name} won’t promise that many films.` : says === 'years' ? `${name} won’t be tied up that long for so few films.` : `Not at that price. ${name} wants about ${moneyText(ask)} for the first film on those terms.`,
    },
  };
}

/** Money for a deal goes on this year's production spending. */
function pay(play: PlaySave, amount: number) {
  if (!amount) return;
  play.cash -= amount;
  const y = play.date.year;
  play.ledger = play.ledger.some((l) => l.year === y) ? play.ledger.map((l) => (l.year === y ? { ...l, spent: l.spent + amount } : l))
    : [...play.ledger, { year: y, spent: amount, marketing: 0, overhead: 0, theatrical: 0, ancillary: 0 }].sort((a, b) => a.year - b.year);
}

/** End a deal early for a little less than its payout. */
export function buyOut(ctx: SimContext, src: PlaySave, dealId: string): PlaySave {
  const d = openDeals(src).find((x) => x.id === dealId);
  if (!d) throw new Error('That deal is over.');
  const price = buyoutPrice(ctx, d);
  const play: PlaySave = { ...src, bookings: src.bookings.filter((b) => !(b.hold && b.personId === d.personId)) };
  play.deals = src.deals!.map((x) => (x === d ? { ...d, state: 'bought_out' as const, paidOut: price, advance: 0 } : x));
  pay(play, price);
  return play;
}

// ─── First call ─────────────────────────────────────────────────────────────

/** Bookings that stand in our own way: a date held for us doesn't. */
export const ownView = (play: PlaySave): PlaySave => (play.bookings.some((b) => b.hold) ? { ...play, bookings: play.bookings.filter((b) => !b.hold) } : play);
export const holdOf = (play: PlaySave, personId: string): Booking | undefined => play.bookings.find((b) => b.hold && b.personId === personId);

/** Name a start week: rivals can't book them across it. One date at a time; no week lets it go. */
export function holdDate(ctx: SimContext, src: PlaySave, personId: string, week?: number): PlaySave {
  const d = dealWith(src, personId);
  if (!d) throw new Error('Only people under a deal hold dates for us.');
  const bookings = src.bookings.filter((b) => !(b.hold && b.personId === personId));
  if (week === undefined) return { ...src, bookings };
  const now = absWeek(src.date), to = week + ctx.cfg.studioSim.personBusyWeeks;
  if (week < now || week > now + ctx.cfg.contracts.holdWeeks) throw new Error(`We can hold a date up to ${ctx.cfg.contracts.holdWeeks} weeks ahead.`);
  if (week >= d.until) throw new Error('The deal is over by then.');
  const clash = bookings.find((b) => b.personId === personId && b.from < to && b.to > week);
  if (clash) throw new Error(`They are on ‘${clash.title}’ then.`);
  return { ...src, bookings: [...bookings, { personId, role: ctx.db.actors[personId] ? 'lead' : 'director', from: week, to, filmId: `hold-${d.id}`, title: 'A date held for us', studioId: src.studioId, hold: true }] };
}

// ─── Using a deal, and its end ──────────────────────────────────────────────

/** What signing already paid of this film's fees. */
export const advanceFor = (play: PlaySave, people: readonly string[]): number =>
  openDeals(play).filter((d) => people.includes(d.personId)).reduce((s, d) => s + Math.min(d.advance, dealFee(d)), 0);

/** A film was greenlit: its signed people use up a film each. Changes `play` and `p`. */
export function useDeals(play: PlaySave, p: Production): void {
  const people = [p.directorId, ...p.cast.map((c) => c.personId)];
  const hired = openDeals(play).filter((d) => people.includes(d.personId));
  if (!hired.length) return;
  p.dealFees = Object.fromEntries(hired.map((d) => [d.personId, dealFee(d)]));
  play.deals = play.deals!.map((d) => (hired.includes(d) ? { ...d, used: d.used + 1, advance: Math.max(0, d.advance - dealFee(d)), state: d.used + 1 >= d.films ? 'done' as const : d.state } : d));
  play.bookings = play.bookings.filter((b) => !(b.hold && people.includes(b.personId)));
}

export interface DealNews { deal: Deal; kind: 'warning' | 'ended' | 'lapsed' | 'retired'; weeks?: number; amount: number }
/** This week in our deals: reminders, and deals that end with films unmade. Changes `play`. */
export function contractsWeek(ctx: SimContext, play: PlaySave): DealNews[] {
  if (!contractsOn(ctx) || !openDeals(play).length) return [];
  const now = absWeek(play.date);
  const out: DealNews[] = [];
  for (const d of openDeals(play)) {
    const p = personOf(ctx, d.personId);
    const gone = !p || !isWorking(ctx.cfg, p, play.date.year, ctx.db.actors[d.personId] ? undefined : 0);
    const kind = gone ? 'retired' : d.characterId && !stillOurs(ctx, play, d.characterId) ? 'lapsed' : now >= d.until ? 'ended' : undefined;
    if (!kind) { if (ctx.cfg.contracts.warnWeeks.includes(d.until - now)) out.push({ deal: d, kind: 'warning', weeks: d.until - now, amount: payout(ctx, d) }); continue; }
    const amount = kind === 'ended' ? payout(ctx, d) : 0;
    pay(play, amount);
    play.deals = play.deals!.map((x) => (x.id === d.id ? { ...x, state: kind === 'ended' ? 'ended' as const : 'lapsed' as const, paidOut: amount } : x));
    play.bookings = play.bookings.filter((b) => !(b.hold && b.personId === d.personId));
    out.push({ deal: d, kind, amount });
  }
  return out;
}
function stillOurs(ctx: SimContext, play: PlaySave, characterId: string): boolean {
  const prop = ctx.db.properties[ctx.db.characters[characterId]?.propertyId ?? ''];
  return !prop || !rightsOn(play) || prop.holderId === play.studioId || isPublic(ctx, play, prop) || filmGrants(ctx, play, prop.id).some((g) => g.studioId === play.studioId);
}

export function dealMemo(ctx: SimContext, play: PlaySave, n: DealNews): { title: string; body: string; attention: boolean } {
  const name = anyName(ctx.db, play.player, n.deal.personId), left = n.deal.films - n.deal.used, films = `${left} film${left === 1 ? '' : 's'}`;
  return n.kind === 'warning' ? { title: `${name}: ${n.weeks} weeks left on the deal`, body: `${name} still owes us ${films}. Make ${left === 1 ? 'it' : 'them'}, renew, or the deal costs us ${moneyText(n.amount)} when it ends.`, attention: true }
    : n.kind === 'ended' ? { title: `${name}’s deal is over`, body: `We never made ${films} of it, and paid ${moneyText(n.amount)} to settle. Anyone can hire ${name} now.`, attention: true }
      : n.kind === 'retired' ? { title: `${name} has stopped working`, body: `The deal ends there, with ${films} unmade. It costs us nothing.`, attention: true }
        : { title: `${name}’s deal lapses`, body: `It was for a character we no longer hold the rights to. The remaining ${films} fall away, unpaid.`, attention: true };
}
