/**
 * Contracts, step C1 (docs/proposals/contracts.md): sign someone for several films at a price agreed today, hold a start date,
 * renew, or pay for the films you never made. Off until the owner has seen it measured (contracts.enabled).
 */
import { isGone } from './passing';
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
import type { SaveWorld } from '../save/save';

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
  /** Step 2. A rival's offer for when this ends; where they are going if we let them; a raise they asked for (once a deal). */
  offer?: { studioId: string; fee: number; by: number };
  goes?: string;
  request?: { fee: number; by: number };
  asked?: true;
}
/** Someone signed to another studio. */
export interface RivalDeal { personId: string; studioId: string; until: number }
/** Where talks with someone stand. */
export interface Talks { personId: string; rounds: number; week: number; coolUntil?: number }

export const contractsOn = (ctx: SimContext) => ctx.cfg.contracts.enabled;
/** Prices on the open market, whatever we have agreed with anybody. */
export const marketCtx = (ctx: SimContext): SimContext => { if (!ctx.deals && !ctx.loans) return ctx; const { deals: _d, loans: _l, ...rest } = ctx; return rest; };
/** The prices this film's people were hired at. */
export const filmCtx = (ctx: SimContext, p: Pick<Production, 'dealFees'>): SimContext => (p.dealFees ? { ...marketCtx(ctx), deals: p.dealFees } : marketCtx(ctx));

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
  const mood = 1 + (play.grudges?.includes(personId) ? ctx.cfg.contracts.raise.grudge : 0) + new Rng(`${play.saveSeed}:deal:${personId}:${play.date.year}`).normal(0, c.moodSd);
  const later = Array.from({ length: films }, (_, k) => marketFee(ctx, personId, fromAbsWeek(week + Math.round(((k + 0.5) / films) * years * 52))));
  const fading = later.at(-1)! < now;
  return later.map((f) => (now + c.foresight * (f - now)) * clamp(mood, 0.85, 1.3) * (fading ? 1 - c.security : 1));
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
  const rival = rivalDeal(play, personId);
  if (rival && rival.until - absWeek(play.date) > ctx.cfg.contracts.renewWeeks) return `Signed to ${ctx.db.studios[rival.studioId]?.name ?? 'another studio'} until ${rival.until > absWeek(play.date) + 60 ? 'at least next year' : 'later this year'}.`;
  const d = dealWith(play, personId);
  if (d?.goes) return 'They have agreed to sign elsewhere when our deal ends.';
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
    if (play.grudges?.includes(personId)) play.grudges = play.grudges.filter((x) => x !== personId);
    if (play.rivalDeals) play.rivalDeals = play.rivalDeals.filter((x) => x.personId !== personId);
    pay(play, advance);
    return { play, answer: { says, text: `${name} signs for ${films} films over ${years} years.`, left: 0 } };
  }
  const rounds = before + (says === 'price' && offered < c.insult ? 2 : 1);
  const left = Math.max(0, roundsFor(ctx, personId) - rounds);
  play.talks = [...play.talks!, { personId, rounds, week: now, ...(left ? {} : { coolUntil: now + c.coolWeeks }) }];
  if (!left) return { play, answer: { says: 'gone', text: says === 'price' && offered < c.insult ? `Too far apart: talks with ${name} are off. Try again in half a year.` : `${name} has had enough of talking. Try again in half a year.`, left } };
  return {
    play, answer: {
      says, left, ...(says === 'price' ? { ask } : {}),
      text: says === 'films' ? `${name} won’t promise that many films.` : says === 'years' ? `${name} won’t be tied up that long for so few films.` : `Not at that price. ${name} wants about ${moneyText(ask)} for the first film on those terms.`,
    },
  };
}

/** Money for a deal goes on this year's production spending. */
export function pay(play: PlaySave, amount: number) {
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
export function useDeals(ctx: SimContext, play: PlaySave, p: Production): void {
  const people = [p.directorId, ...p.cast.map((c) => c.personId)];
  // Someone borrowed from another studio stays at that price, whatever happens to their deal there.
  const lent = people.filter((id) => ctx.loans?.[id] && !ctx.deals?.[id]);
  if (lent.length) p.dealFees = Object.fromEntries(lent.map((id) => [id, Math.round(marketFee(ctx, id, play.date) * ctx.loans![id]!)]));
  const hired = openDeals(play).filter((d) => people.includes(d.personId));
  if (!hired.length) return;
  p.dealFees = { ...p.dealFees, ...Object.fromEntries(hired.map((d) => [d.personId, dealFee(d)])) };
  play.deals = play.deals!.map((d) => (hired.includes(d) ? { ...d, used: d.used + 1, advance: Math.max(0, d.advance - dealFee(d)), state: d.used + 1 >= d.films ? 'done' as const : d.state } : d));
  play.bookings = play.bookings.filter((b) => !(b.hold && people.includes(b.personId)));
}

export interface DealNews { deal: Deal; kind: 'warning' | 'ended' | 'lapsed' | 'retired' | 'offer' | 'raise' | 'left'; weeks?: number; amount: number }
/** This week in our deals: reminders, and deals that end with films unmade. Changes `play`. */
export function contractsWeek(ctx: SimContext, play: PlaySave): DealNews[] {
  if (!contractsOn(ctx) || !openDeals(play).length) return [];
  const now = absWeek(play.date);
  const out: DealNews[] = [];
  for (const d of openDeals(play)) {
    const p = personOf(ctx, d.personId);
    const gone = !p || !isWorking(ctx.cfg, p, play.date.year, ctx.db.actors[d.personId] ? undefined : 0);
    const kind = gone ? 'retired' : d.characterId && !stillOurs(ctx, play, d.characterId) ? 'lapsed' : now >= d.until ? 'ended' : undefined;
    if (!kind) {
      const asks = newDemand(ctx, play, d, now);
      if (asks) { play.deals = play.deals!.map((x) => (x.id === d.id ? asks.deal : x)); out.push({ deal: asks.deal, kind: asks.kind, amount: (asks.deal.offer ?? asks.deal.request)!.fee }); continue; }
    }
    if (!kind) { if (ctx.cfg.contracts.warnWeeks.includes(d.until - now)) out.push({ deal: d, kind: 'warning', weeks: d.until - now, amount: payout(ctx, d) }); continue; }
    // Someone who leaves for a rival takes the films we never made with them, unpaid.
    const amount = kind === 'ended' && !d.goes ? payout(ctx, d) : 0;
    pay(play, amount);
    play.deals = play.deals!.map((x) => (x.id === d.id ? { ...x, state: kind === 'ended' ? 'ended' as const : 'lapsed' as const, paidOut: amount } : x));
    play.bookings = play.bookings.filter((b) => !(b.hold && b.personId === d.personId));
    if (kind === 'ended' && d.goes) play.rivalDeals = [...(play.rivalDeals ?? []), { personId: d.personId, studioId: d.goes, until: now + 2 * 52 }];
    out.push({ deal: d, kind: kind === 'ended' && d.goes ? 'left' : kind, amount });
  }
  return out;
}
function stillOurs(ctx: SimContext, play: PlaySave, characterId: string): boolean {
  const prop = ctx.db.properties[ctx.db.characters[characterId]?.propertyId ?? ''];
  return !prop || !rightsOn(play) || prop.holderId === play.studioId || isPublic(ctx, play, prop) || filmGrants(ctx, play, prop.id).some((g) => g.studioId === play.studioId);
}

export function dealMemo(ctx: SimContext, play: PlaySave, n: DealNews): { title: string; body: string; attention: boolean } {
  const name = anyName(ctx.db, play.player, n.deal.personId), left = n.deal.films - n.deal.used, films = `${left} film${left === 1 ? '' : 's'}`;
  const other = ctx.db.studios[n.deal.offer?.studioId ?? n.deal.goes ?? '']?.name ?? 'Another studio';
  if (n.kind === 'offer') return { title: `${other} wants ${name}`, body: `Our deal is nearly up and they are offering ${moneyText(n.amount)} a film. Match it from ${name}'s page within ${ctx.cfg.contracts.rivals.answerWeeks} weeks, or they go when the deal ends.`, attention: true };
  if (n.kind === 'raise') return { title: `${name} asks for more`, body: `After the last film the market pays far more than our deal does. ${name} would settle for ${moneyText(n.amount)} for the next one. You don't have to, but they'll remember it when the deal is up.`, attention: true };
  if (n.kind === 'left') return { title: `${name} signs with ${other}`, body: `Our deal is over and they have gone. We owe nothing for the films we didn't make.`, attention: true };
  return n.kind === 'warning' ? { title: `${name}: ${n.weeks} weeks left on the deal`, body: `${name} still owes us ${films}. Make ${left === 1 ? 'it' : 'them'}, renew, or the deal costs us ${moneyText(n.amount)} when it ends.`, attention: true }
    : n.kind === 'ended' ? { title: `${name}’s deal is over`, body: `We never made ${films} of it, and paid ${moneyText(n.amount)} to settle. Anyone can hire ${name} now.`, attention: true }
      : n.kind === 'retired' ? { title: isGone(ctx.db, n.deal.personId) ? `${name} has died` : `${name} has stopped working`, body: `The deal ends there, with ${films} unmade. It costs us nothing.`, attention: true }
        : { title: `${name}’s deal lapses`, body: `It was for a character we no longer hold the rights to. The remaining ${films} fall away, unpaid.`, attention: true };
}

// ─── Step 2: rivals' deals, poaching, asking for more ───────────────────────

export const rivalDealsOn = (ctx: SimContext) => contractsOn(ctx) && ctx.cfg.contracts.rivals.enabled;
export const rivalDeal = (play: Pick<PlaySave, 'rivalDeals'>, personId: string): RivalDeal | undefined => play.rivalDeals?.find((d) => d.personId === personId);
/** personId → what borrowing them does to their fee, for playContext. */
export const loanRates = (ctx: Pick<SimContext, 'cfg'>, play: Pick<PlaySave, 'rivalDeals'>): Record<string, number> | undefined =>
  play.rivalDeals?.length ? Object.fromEntries(play.rivalDeals.map((d) => [d.personId, 1 + ctx.cfg.contracts.rivals.loan])) : undefined;

/** A rival's offer in our deal's last weeks, or a raise after a hit. One of each a deal, on its own dice. */
function newDemand(ctx: SimContext, play: PlaySave, d: Deal, now: number): { deal: Deal; kind: 'offer' | 'raise' } | undefined {
  const c = ctx.cfg.contracts;
  // An offer nobody answered: they go.
  if (d.offer && now >= d.offer.by && !d.goes) { const { offer, ...rest } = d; play.deals = play.deals!.map((x) => (x.id === d.id ? { ...rest, goes: offer.studioId } : x)); return undefined; }
  if (d.request && now >= d.request.by) { play.deals = answerRaise(play, d.id, false).deals!; return undefined; }
  if (!d.asked && !d.offer && !d.goes) {
    const film = [...play.films].reverse().find((f) => f.leadIds.includes(d.personId) || f.directorId === d.personId);
    const next = dealFee(d), market = marketFee(ctx, d.personId, play.date);
    if (film && absWeek(film.release) > d.signed && film.profit > 0 && market >= next * c.raise.from) return { deal: { ...d, asked: true, request: { fee: Math.round(next + (market - next) * c.raise.share), by: now + 8 } }, kind: 'raise' };
  }
  if (rivalDealsOn(ctx) && d.until - now === c.rivals.poachWeeks && !d.goes) {
    const dice = new Rng(`${play.saveSeed}:poach:${d.id}`);
    const others = Object.values(ctx.db.studios).filter((s) => s.id !== play.studioId && s.tier !== 'indie');
    if (others.length && dice.chance(c.rivals.poachChance)) return { deal: { ...d, offer: { studioId: dice.pick(others).id, fee: Math.round(askingFee(ctx, play, d.personId, { films: 2, years: 2, step: 0 }) * (1 + c.rivals.poachOver)), by: now + c.rivals.answerWeeks } }, kind: 'offer' };
  }
  return undefined;
}

/** Match a rival's offer (a new deal at their price, with the films still owed inside it), or let the person go. */
export function answerOfferFor(ctx: SimContext, src: PlaySave, dealId: string, match: boolean): PlaySave {
  const d = openDeals(src).find((x) => x.id === dealId);
  if (!d?.offer) throw new Error('That offer is gone.');
  const { offer, ...rest } = d;
  if (!match) return { ...src, deals: src.deals!.map((x) => (x === d ? { ...rest, goes: offer.studioId } : x)) };
  const now = absWeek(src.date), advance = Math.round(offer.fee * ctx.cfg.contracts.advanceShare);
  const play: PlaySave = { ...src, deals: [...src.deals!.map((x) => (x === d ? { ...rest, state: 'done' as const, advance: 0 } : x)),
    { id: `d${src.deals!.length + 1}`, personId: d.personId, films: Math.max(2, d.films - d.used), years: 2, fee: offer.fee, step: 0, used: 0, signed: now, until: now + 104, advance: advance + d.advance, state: 'open', ...(d.characterId ? { characterId: d.characterId } : {}) }] };
  pay(play, advance);
  return play;
}

/** Give the raise, or don't: they'll want more next time. */
export function answerRaise(src: PlaySave, dealId: string, yes: boolean): PlaySave {
  const d = openDeals(src).find((x) => x.id === dealId);
  if (!d?.request) throw new Error('Nobody is asking.');
  const { request, ...rest } = d;
  return {
    ...src, deals: src.deals!.map((x) => (x === d ? { ...rest, ...(yes ? { fee: request.fee / Math.pow(1 + d.step, d.used) } : {}) } : x)),
    ...(yes ? {} : { grudges: [...new Set([...(src.grudges ?? []), d.personId])] }),
  };
}

/** Each January (and at the start) rivals renew some of their people and sign others they keep using. Changes `play`; returns new signings, biggest name first. */
export function rivalSignings(ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>): RivalDeal[] {
  if (!rivalDealsOn(ctx) || (play.rivalDeals && play.date.week !== 1)) return [];
  const c = ctx.cfg.contracts.rivals, first = !play.rivalDeals, now = absWeek(play.date), y = play.date.year;
  const dice = new Rng(`${play.saveSeed}:rivaldeals:${now}`);
  const length = (part = 1) => Math.max(13, Math.round((c.years[0] + dice.next() * (c.years[1] - c.years[0])) * 52 * part));
  const works = (id: string) => { const p = ctx.db.actors[id] ?? ctx.db.directors[id]; return !!p && !p.attachedTo && id !== play.player?.personId && isWorking(ctx.cfg, p, y, ctx.db.actors[id] ? undefined : 0); };
  const kept: RivalDeal[] = (play.rivalDeals ?? []).filter((d) => works(d.personId)).flatMap((d) => (d.until > now ? [d] : dice.chance(c.renew) ? [{ ...d, until: now + length() }] : []));
  const times = new Map<string, Map<string, number>>();
  const films = new Map([...Object.values(ctx.db.films), ...world.films].map((f) => [f.id, f]));
  for (const f of films.values()) if (f.year >= y - 5 && f.year < y + (first ? 1 : 0)) for (const id of new Set(f.credits.filter((x) => x.role !== 'cameo' && x.role !== 'ensemble').map((x) => x.personId))) {
    const m = times.get(f.studioId) ?? times.set(f.studioId, new Map()).get(f.studioId)!;
    m.set(id, (m.get(id) ?? 0) + 1);
  }
  const taken = new Set([...kept.map((d) => d.personId), ...openDeals(play).map((d) => d.personId)]);
  const fresh: RivalDeal[] = [];
  for (const s of Object.values(ctx.db.studios).filter((x) => x.id !== play.studioId).sort((a, b) => a.id.localeCompare(b.id))) {
    const room = (c.perTier[s.tier] ?? 0) - kept.filter((d) => d.studioId === s.id).length;
    const people = [...(times.get(s.id) ?? [])].filter(([id, n]) => n >= c.minFilms && !taken.has(id) && works(id)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    for (const [personId] of people.slice(0, Math.max(0, room))) { taken.add(personId); fresh.push({ personId, studioId: s.id, until: now + length(first ? dice.next() : 1) }); }
  }
  play.rivalDeals = [...kept, ...fresh];
  return first ? [] : fresh.sort((a, b) => marketFee(ctx, b.personId, play.date) - marketFee(ctx, a.personId, play.date));
}
