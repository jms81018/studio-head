/**
 * The campaign for a greenlit film (step 8c): the weekly hype meter, casting news, the trailer, press
 * tours, and changing the spend or the release date after greenlight.
 *
 * The meter is for reading. Only `swing` (trailer timing and tours, see sim/hype.ts) moves money;
 * casting news and set leaks show on the meter as talk, because their effect on the opening is
 * already in the star power and against-type factors.
 */
import { billedAs } from '../model/entities';
import { Rng } from '../rng/rng';
import { typicalMarketing } from '../sim/boxoffice';
import { hypeEnabled, pressTour, tourCost, trailerPoints, trailerWeeksBefore, type TourOutcome, type TrailerTiming } from '../sim/hype';
import { personStatsAt } from '../sim/aging';
import { castFit, type SimContext } from '../sim/quality';
import { knownRange, reveal } from '../sim/discovery';
import { clamp } from '../sim/util';
import type { GameDate } from '../model/world';
import type { FilmPlan } from '../model/production';
import { absWeek, fromAbsWeek } from '../ai/bots';
import type { PlaySave, Production } from './state';
import { trackingFor } from './paper';
import { bookingClash } from './desk';
import { festivalOptions } from './festivals';
import { patternProblem, type PlatformChoice, type ReleasePattern } from './pattern';

export type HypeKind = 'casting' | 'leak' | 'trailer' | 'tour' | 'festival';

export interface HypeLine {
  week: number;
  kind: HypeKind;
  text: string;
  /** Points on the meter. Talk fades each week; trailer and tour points stay. */
  points: number;
  /** True when these points move the opening weekend. */
  counts?: boolean;
}

export interface Campaign {
  trailer: TrailerTiming;
  /** The week the trailer ran. */
  trailerRan?: number;
  /** Cast members booked for a press tour. */
  tour: string[];
  tourRan?: number;
  tourSpent: number;
  /** Hype points that count at the box office. */
  swing: number;
  lines: HypeLine[];
  /** The meter, one reading a week since greenlight. */
  history: number[];
}

export const newCampaign = (trailer: TrailerTiming = 'standard'): Campaign => ({ trailer, tour: [], tourSpent: 0, swing: 0, lines: [], history: [] });

/** A production's campaign; films greenlit before this step get a normal one. */
export const campaignOf = (p: Production): Campaign => p.campaign ?? newCampaign();

export const campaignStarted = (play: PlaySave, p: Production) => !play.flows.some((f) => f.kind === 'marketing' && f.filmId === p.id);

/** The meter, 0–100: the trade's heat building toward the opening, plus talk that fades and the campaign's swing. */
export function hypeMeter(ctx: SimContext, play: PlaySave, p: Production, now = absWeek(play.date)): number {
  const h = ctx.cfg.hype;
  const c = campaignOf(p);
  const g = absWeek(p.greenlit), r = absWeek(p.release);
  const t = clamp((now - g) / Math.max(1, r - g), 0, 1);
  const ramp = h.meter.start + (1 - h.meter.start) * t * t;
  const base = trackingFor(ctx, play, { ...p, campaign: { ...c, swing: 0 } }).heat * ramp;
  const talk = c.lines.filter((l) => !l.counts).reduce((s, l) => s + l.points * Math.pow(h.meter.fade, Math.max(0, now - l.week)), 0);
  return Math.round(clamp(base + talk + c.swing, 0, 100));
}

/** How fans take the casting on the day it's announced. For the meter and the headline only. */
export function castingReaction(ctx: SimContext, plan: FilmPlan): { points: number; mood: 'love' | 'warm' | 'cool' | 'backlash'; personId?: string } {
  const slot = plan.cast.find((x) => x.role === 'lead' || x.role === 'voice') ?? plan.cast[0];
  const actor = slot && ctx.db.actors[slot.personId];
  const genre = ctx.db.genres[plan.script.genre];
  if (!actor || !genre) return { points: 0, mood: 'warm' };
  const draw = personStatsAt(ctx.cfg, actor, plan.shootDate, ctx.statChanges).stats.draw ?? 40;
  const fit = castFit(ctx, actor, genre, plan);
  const m = ctx.cfg.hype.meter;
  // Fame makes people care, for or against.
  const points = Math.round(m.casting * (draw / 100) * clamp((fit - m.castingFitMid) / 25, -1, 1));
  return { points, mood: points >= 6 ? 'love' : points >= 0 ? 'warm' : points > -5 ? 'cool' : 'backlash', personId: actor.id };
}

/** People who could tour: the leads and supporting cast. */
export const tourable = (p: Production) => p.cast.filter((x) => x.role !== 'cameo' && x.role !== 'ensemble');

/** Why this person can't tour (undefined = they can, as things stand). */
export function tourProblem(ctx: SimContext, play: PlaySave, p: Production, personId: string): string | undefined {
  const r = absWeek(p.release);
  const b = bookingClash({ ...play, bookings: play.bookings.filter((x) => x.filmId !== p.id && !x.hold) }, personId, r - ctx.cfg.hype.tour.weeksBefore, r);
  return b ? `busy on ‘${b.title}’` : undefined;
}

export const tourPrice = (ctx: SimContext, p: Production, personId: string) => {
  const role = p.cast.find((x) => x.personId === personId)?.role;
  return tourCost(ctx, ctx.db.genres[p.pitch.script.genre]!, p.pitch.script.scope, role === 'lead' || role === 'voice' || role === 'co_lead', p.release.year);
};

export interface CampaignEvent {
  kind: 'trailer' | 'tour';
  /** headlines.json key. */
  key: string;
  personId?: string;
  points: number;
}

/**
 * The campaign's week: the trailer runs, the tour goes out. `quality` is called only if the trailer runs.
 * Uses its own streams, so nothing here moves the rest of the game's dice.
 */
export function campaignWeek(ctx: SimContext, play: PlaySave, p: Production, now: number, quality: () => number): CampaignEvent[] {
  const events: CampaignEvent[] = [];
  const c: Campaign = { ...campaignOf(p), tour: [...campaignOf(p).tour], lines: [...campaignOf(p).lines], history: [...campaignOf(p).history] };
  p.campaign = c;
  const r = absWeek(p.release);
  if (c.trailerRan === undefined && now >= r - trailerWeeksBefore(ctx, c.trailer) && now < r) {
    const q = quality();
    const points = trailerPoints(ctx, c.trailer, q);
    c.trailerRan = now;
    c.swing += points;
    // The crowd's reaction is a noisy reading of the film, whatever the timing.
    const seen = q + new Rng(`${play.saveSeed}:trailer:${p.id}`).normal(0, ctx.cfg.hype.trailer.readingSd);
    const good = c.trailer === 'late' ? points >= 0 : seen >= ctx.cfg.hype.trailer.par;
    c.lines.push({ week: now, kind: 'trailer', points, counts: true, text: c.trailer === 'late' ? 'A short, late trailer gave little away.' : good ? 'The trailer played well.' : 'The trailer met a shrug.' });
    events.push({ kind: 'trailer', key: c.trailer === 'late' ? 'hype_trailer_late' : good ? 'hype_trailer_good' : 'hype_trailer_flat', points });
  }
  if (c.tourRan === undefined && c.tour.length && now >= r - ctx.cfg.hype.tour.weeksBefore && now < r) {
    c.tourRan = now;
    for (const id of c.tour) {
      const actor = ctx.db.actors[id];
      const slot = p.cast.find((x) => x.personId === id);
      if (!actor || !slot) continue;
      const name = billedAs(actor.name);
      const problem = tourProblem(ctx, play, p, id);
      if (problem) {
        c.lines.push({ week: now, kind: 'tour', points: 0, counts: true, text: `${name} couldn't tour: ${problem}.` });
        continue;
      }
      const cost = tourPrice(ctx, p, id);
      const t = pressTour(ctx, actor, slot.role !== 'supporting', play.date, new Rng(`${play.saveSeed}:tour:${p.id}:${id}`));
      c.tourSpent += cost;
      c.swing += t.points;
      c.lines.push({ week: now, kind: 'tour', points: t.points, counts: true, text: TOUR_TEXT[t.outcome](name) });
      events.push({ kind: 'tour', key: TOUR_KEY[t.outcome], personId: id, points: t.points });
      learnFromTour(ctx, play, p, id, t.outcome);
    }
  }
  c.swing = Math.round(c.swing * 10) / 10;
  return events;
}

const TOUR_TEXT: Record<TourOutcome, (n: string) => string> = {
  charm: (n) => `${n} charmed every couch in town.`,
  flat: (n) => `${n} toured; nobody remembers a word of it.`,
  ego: (n) => `${n} picked a fight with an interviewer.`,
  spoilGood: (n) => `${n} let a plot secret slip, and now everyone wants to see it.`,
  spoilBad: (n) => `${n} gave away the ending.`,
};
const TOUR_KEY: Record<TourOutcome, string> = {
  charm: 'hype_tour_charm', flat: 'hype_tour_flat', ego: 'hype_tour_ego', spoilGood: 'hype_tour_spoil_good', spoilBad: 'hype_tour_spoil_bad',
};

/** A tour that goes wrong tells you why: leaks narrow leak risk, a scene narrows ego. */
function learnFromTour(ctx: SimContext, play: PlaySave, p: Production, id: string, outcome: TourOutcome) {
  const stat = outcome === 'ego' ? 'ego' : outcome === 'spoilGood' || outcome === 'spoilBad' ? 'leakRisk' : undefined;
  const actor = ctx.db.actors[id];
  if (!stat || !actor) return;
  const truth = (personStatsAt(ctx.cfg, actor, play.date, ctx.statChanges).hidden as Record<string, number | undefined>)[stat];
  if (truth === undefined) return;
  const cur = knownRange(ctx.cfg, play.discovered, play.saveSeed, id, stat, truth);
  play.discovered = { ...play.discovered, [id]: { ...play.discovered[id] } };
  reveal(ctx.cfg, play.discovered, new Rng(`${play.saveSeed}:tour-reveal:${p.id}:${id}`), play.saveSeed, id, stat, truth, Math.floor((cur.hi - cur.lo) * ctx.cfg.results.revealProfessionalism));
}

/** Set leaks reach the meter as talk: any publicity stirs people, bad news less kindly. */
export function leakTalk(ctx: SimContext, p: Production, week: number, good: boolean, text: string) {
  if (!hypeEnabled(ctx)) return;
  const c = campaignOf(p);
  p.campaign = { ...c, lines: [...c.lines, { week, kind: 'leak', points: good ? ctx.cfg.hype.meter.leak : -ctx.cfg.hype.meter.leak, text }] };
}

// ─── Changing the plan after greenlight ─────────────────────────────────────

export interface CampaignChange {
  marketing?: number;
  release?: GameDate;
  trailer?: TrailerTiming;
  tour?: string[];
  pattern?: ReleasePattern | 'wide';
  /** What a film playing its first cities does next. */
  choice?: PlatformChoice;
  /** Overseas the same day, or later. */
  overseas?: 'same' | 'later';
  /** Enter it in this festival. */
  festival?: string;
}

/** What a change would cost or waste right now, for the screen that offers it. */
export interface CampaignQuote {
  /** Extra marketing due immediately (the campaign has started). */
  dueNow: number;
  /** Campaign money lost by moving the date after it started. */
  wasted: number;
  problems: string[];
}

export function campaignQuote(ctx: SimContext, play: PlaySave, p: Production, x: CampaignChange): CampaignQuote {
  const now = absWeek(play.date);
  const r = absWeek(p.release);
  const c = campaignOf(p);
  const started = campaignStarted(play, p);
  const problems: string[] = [];
  let dueNow = 0, wasted = 0;
  if (p.result || now >= r) return { dueNow, wasted, problems: ['It has already opened.'] };
  if (play.over) problems.push('The game is over.');
  const spend = x.marketing ?? p.marketing;
  if (spend < 0 || !Number.isFinite(spend)) problems.push('Not a budget.');
  if (started && spend < p.marketing) problems.push('The campaign has started: money already spent can\'t come back.');
  if (started && spend > p.marketing) {
    dueNow = spend - p.marketing;
    if (dueNow > play.cash) problems.push('Not enough cash for the extra spend.');
  }
  if (x.release && absWeek(x.release) !== r) {
    const to = absWeek(x.release);
    if ((p.incidents ?? []).some((i) => i.kind === 'late' && !i.choice)) problems.push('There is a missed date to settle first: see the in-tray.');
    if (r - now < ctx.cfg.hype.moveMinWeeks) problems.push(`Too late to move it: the prints are booked ${ctx.cfg.hype.moveMinWeeks} weeks out.`);
    if (to < p.schedule.ready) problems.push('The film won\'t be finished by then.');
    if (to - now < ctx.cfg.hype.moveMinWeeks) problems.push('That week is too soon to book theaters.');
    if (to - now > 78) problems.push('That is too far away.');
    if (started) wasted = Math.round(ctx.cfg.production.post.late.campaignLostShare * (spend - (p.marketingWaste ?? 0)));
  }
  if (x.release && absWeek(x.release) !== r && p.platform) problems.push('It is already playing in its first cities.');
  const pattern = x.pattern ?? p.pattern ?? 'wide';
  if (x.pattern && x.pattern !== (p.pattern ?? 'wide') || (x.release && p.pattern === 'platform' && !p.platform)) { const w = patternProblem(ctx, p, pattern, now, x.release ? absWeek(x.release) : r, started); if (w && pattern !== 'wide') problems.push(w); else if (w && x.pattern) problems.push(w); }
  if (x.festival) {
    const o = festivalOptions(ctx, play, { ...p, ...(x.release ? { release: x.release } : {}), ...(x.pattern ? { pattern: x.pattern === 'wide' ? undefined : x.pattern } : {}) } as Production).find((f) => f.festival.id === x.festival);
    if (!o) problems.push('That festival is not before it opens.');
    else if (o.problem) problems.push(o.problem);
    else { dueNow += o.fee; if (dueNow > play.cash) problems.push('Not enough cash.'); }
  }
  if (x.release && absWeek(x.release) !== r && p.festival?.state === 'entered' && absWeek(x.release) - (pattern === 'platform' ? ctx.cfg.patterns.weeks : 0) <= p.festival.week) problems.push('It is entered in a festival after that.');
  if (x.overseas && !ctx.cfg.run.enabled) problems.push('Films open everywhere at once.');
  if (x.overseas && started && (x.overseas === 'later') !== (p.overseas === 'later')) problems.push('The campaign has started: overseas is booked.');
  if (x.choice && !p.platform) problems.push('It isn\'t playing anywhere yet.');
  if (x.trailer && x.trailer !== c.trailer) {
    if (c.trailerRan !== undefined) problems.push('The trailer has already run.');
    else if (now >= (x.release ? absWeek(x.release) : r) - trailerWeeksBefore(ctx, x.trailer)) problems.push(`It's too late for ${x.trailer === 'early' ? 'an early' : `a ${x.trailer}`} trailer.`);
  }
  if (x.tour && c.tourRan !== undefined && x.tour.join() !== c.tour.join()) problems.push('The tour is already under way.');
  if (x.tour) {
    const ok = new Set(tourable(p).map((t) => t.personId));
    if (x.tour.some((id) => !ok.has(id)) || new Set(x.tour).size !== x.tour.length) problems.push('Only this film\'s leads and supporting cast can tour.');
  }
  return { dueNow, wasted, problems };
}

/** Apply a change to a production in `play` (both already copied by the caller). */
export function applyCampaignChange(ctx: SimContext, play: PlaySave, p: Production, x: CampaignChange) {
  const q = campaignQuote(ctx, play, p, x);
  if (q.problems.length) throw new Error(q.problems.join(' '));
  const now = absWeek(play.date);
  if (x.marketing !== undefined) {
    p.marketing = Math.round(x.marketing);
    p.costs = { ...p.costs, marketing: p.marketing };
    play.flows = play.flows.map((f) => (f.kind === 'marketing' && f.filmId === p.id ? { ...f, amount: -p.marketing } : f));
  }
  if (x.release && absWeek(x.release) !== absWeek(p.release)) {
    const r = absWeek(x.release);
    p.release = fromAbsWeek(r);
    play.flows = play.flows.map((f) => (f.kind === 'marketing' && f.filmId === p.id ? { ...f, week: Math.max(now + 1, r - ctx.cfg.studioSim.marketingWeeksBefore) } : f));
    if (q.wasted) p.marketingWaste = (p.marketingWaste ?? 0) + q.wasted;
  }
  if (x.overseas === 'later') p.overseas = 'later'; else if (x.overseas) delete p.overseas;
  if (x.pattern) { if (x.pattern === 'wide') delete p.pattern; else p.pattern = x.pattern; }
  if (x.choice && p.platform) p.platform = { ...p.platform, choice: x.choice };
  if (x.festival) {
    const o = festivalOptions(ctx, play, p).find((f) => f.festival.id === x.festival)!;
    p.festival = { id: x.festival, week: o.week, paid: o.fee, state: 'entered' };
    p.campaign = { ...campaignOf(p), tourSpent: campaignOf(p).tourSpent + o.fee };
  }
  if (x.trailer || x.tour) p.campaign = { ...campaignOf(p), ...(x.trailer ? { trailer: x.trailer } : {}), ...(x.tour ? { tour: [...x.tour] } : {}) };
  return q;
}

/** The normal spend for this film. */
export const normalSpend = (ctx: SimContext, p: Production) => Math.round(typicalMarketing(ctx, ctx.db.genres[p.pitch.script.genre]!, p.release.year) * p.pitch.script.scope);
