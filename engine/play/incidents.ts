/**
 * Live production, step 2: problems during the shoot, each with choices and a default.
 *
 * Behind a switch (balance.json → production.incidents.enabled, off until the owner has seen the
 * measurements). With it on, these replace the hidden "troubled production" and "lightning in a
 * bottle" rolls in computeQuality:
 *
 * - Trouble happens with exactly the old chance (troubledBaseChance + troubledRiskChance × risk²) and
 *   shows up as one visible problem: a clash on set, an injury or a star walking off. Its default (the
 *   line producer's call, applied if nobody decides within a week) costs the old troubled penalty.
 *   Other choices trade some of that quality back for money.
 * - Great dailies happen with the old lightning chance and give the old bonus.
 * - Over-budget days draw on a contingency held inside each production budget (contingencyShare). The
 *   overruns are sized so that, approving every one (the default), a film costs on average what it
 *   costs without live production: leftover contingency comes back at the wrap, overruns past it are
 *   paid from cash.
 *
 * Everything here is pure: the weekly loop (play/week.ts) and the balance bots (ai/studioRun.ts) call
 * the same functions.
 */
import { billedAs } from '../model/entities';
import { filmCtx } from './contracts';
import type { FilmPlan } from '../model/production';
import { personStatsAt } from '../sim/aging';
import { feeScaleOf } from '../sim/parts';
import type { Prep } from '../model/production';
import { prepEffect } from '../sim/prep';
import { productionRisk, type SimContext } from '../sim/quality';
import { actorFee } from '../sim/salary';
import { clamp } from '../sim/util';
import { Rng } from '../rng/rng';
import { phrase } from './text';
import type { Schedule } from './schedule';

export type IncidentKind = 'clash' | 'injury' | 'walkout' | 'overage' | 'dailies'
  // Live production, step 3 (production.post): delays, the test screening, a missed date, a booking conflict.
  | 'overrun' | 'postdelay' | 'screening' | 'late' | 'conflict';
/** How a quality effect is reported in the results: trouble and dailies keep their old labels. */
const TROUBLE: readonly IncidentKind[] = ['clash', 'injury', 'walkout'];

export interface Incident {
  id: string;
  kind: IncidentKind;
  /** Absolute week it surfaces (during the shoot). */
  week: number;
  /** Who is involved: director and/or actors. */
  people: string[];
  /** Overruns only: what it would cost to approve. */
  amount?: number;
  /** The line producer's call if nobody decides within a week. */
  defaultChoice: string;
  /** Once decided. */
  choice?: string;
  decidedWeek?: number;
  /** True when the default was applied because nobody chose. */
  byDefault?: boolean;
  quality?: number;
  cost?: number;
  outcome?: string;
  /** Step 3. Delays: weeks added. A missed date: weeks short. */
  weeks?: number;
  /** Test screening: the reading shown (true quality plus noise) and the points pickups and reshoots can win back. */
  reading?: number;
  gap?: number;
  /** A missed date: marketing wasted if the release moves after the campaign has started. */
  waste?: number;
  /** A missed date: quality lost by rushing post. */
  rush?: number;
}

export interface IncidentChoice {
  id: string;
  label: string;
  /** What it does, in plain words. */
  detail: string;
  /** Quality points (negative = loss). For a gamble, the expected value. */
  quality: number;
  /** Money (positive = spent). */
  cost: number;
  /** Weeks it adds to post-production. */
  weeks?: number;
  /** Money already spent that it wastes (a campaign run for the wrong date). */
  waste?: number;
}

/** What a film needs from its production to price choices. */
export interface IncidentFilm {
  budget: number;
  directorId: string;
  cast: FilmPlan['cast'];
  greenlit: FilmPlan['shootDate'];
  dealFees?: Record<string, number>;
}

const cfgOf = (ctx: SimContext) => ctx.cfg.production.incidents;
export const incidentsEnabled = (ctx: SimContext) => cfgOf(ctx).enabled;

/** The contingency held inside a production budget. */
export const contingencyFor = (ctx: SimContext, budget: number) => Math.round(cfgOf(ctx).contingencyShare * budget);

/**
 * Roll the problems a film will have, at greenlight. Weeks fall inside the shoot.
 * `rng` should be the film's own stream so the same film always has the same shoot.
 */
export function rollIncidents(ctx: SimContext, plan: FilmPlan, sc: Schedule, rng: Rng, filmId: string): Incident[] {
  const c = cfgOf(ctx);
  const q = ctx.cfg.quality.events;
  const genre = ctx.db.genres[plan.script.genre];
  const out: Incident[] = [];
  const shoot = Math.max(1, sc.wrap - sc.shootStart);
  const weekIn = (from = 0, to = 1) => sc.shootStart + Math.min(shoot - 1, Math.floor(shoot * (from + (to - from) * rng.next())));
  const id = () => `${filmId}-i${out.length + 1}`;
  const leads = plan.cast.filter((x) => x.role === 'lead' || x.role === 'voice').map((x) => x.personId);
  const hidden = (pid: string) => {
    const p = ctx.db.actors[pid] ?? ctx.db.directors[pid];
    return p ? personStatsAt(ctx.cfg, p, plan.shootDate, ctx.statChanges).hidden : {};
  };

  // 1. Trouble or lightning: the old roll, made visible.
  const risk = productionRisk(ctx, plan);
  const roll = rng.next();
  const troubledChance = q.troubledBaseChance + q.troubledRiskChance * risk * risk;
  if (roll < troubledChance) {
    const animated = genre?.id.endsWith('.animation') ?? false;
    const egoOf = (pid: string) => hidden(pid).ego ?? 50;
    const star = [...leads].sort((a, b) => egoOf(b) - egoOf(a))[0];
    const weights: [IncidentKind, number][] = [
      ['clash', c.troubleWeights.clash * (1 + Math.max(0, egoOf(plan.directorId) - 50) / 50)],
      ['injury', animated || !star ? 0 : c.troubleWeights.injury * (0.5 + (genre?.spectacle ?? 0.3) * 2)],
      ['walkout', star ? c.troubleWeights.walkout * (0.5 + egoOf(star) / 100) : 0],
    ];
    const possible = weights.filter(([, w]) => w > 0);
    // With scandals off an animated film can have no kind of trouble left: then nothing happens.
    const kind = possible.length ? rng.weighted(possible, ([, w]) => w)[0] : undefined;
    if (kind) {
    const injured = leads.length ? rng.pick(leads) : undefined;
    const people = kind === 'clash' ? [plan.directorId, ...(star ? [star] : [])]
      : kind === 'injury' ? (injured ? [injured] : [])
      : (star ? [star] : []);
    out.push({ id: id(), kind, week: weekIn(0.1, 0.9), people, defaultChoice: DEFAULTS[kind] });
    }
  } else if (roll < troubledChance + q.magicChance) {
    out.push({ id: id(), kind: 'dailies', week: weekIn(0.3, 1), people: [plan.directorId, ...leads.slice(0, 1)], defaultChoice: 'noted' });
  }

  // 2. Over-budget days, drawn on the contingency. Directors with poor budget discipline run over more.
  const o = c.overage;
  const director = ctx.db.directors[plan.directorId];
  const discipline = director ? hidden(director.id).budgetDiscipline ?? o.disciplineMid : o.disciplineMid;
  const factor = clamp(1 + o.disciplineScale * (o.disciplineMid - discipline) / 50, o.factorMin, o.factorMax);
  for (let i = 0; i < o.slots; i++) {
    if (!rng.chance(o.chance)) continue;
    const z = rng.normal(0, 1);
    const share = o.sizeMean * factor * Math.exp(o.sizeSigma * z - (o.sizeSigma * o.sizeSigma) / 2);
    const amount = Math.round(plan.budget * share);
    if (amount <= 0) continue;
    out.push({ id: id(), kind: 'overage', week: weekIn(), people: [plan.directorId], amount, defaultChoice: 'approve' });
  }
  return out.sort((a, b) => a.week - b.week);
}

const DEFAULTS: Record<IncidentKind, string> = { clash: 'ride', injury: 'double', walkout: 'writeout', overage: 'approve', dailies: 'noted', overrun: 'noted', postdelay: 'noted', screening: 'release', late: 'move', conflict: 'around' };

const name = (ctx: SimContext, id: string | undefined) => {
  const p = id ? ctx.db.actors[id] ?? ctx.db.directors[id] : undefined;
  return p ? billedAs(p.name) : 'someone';
};

/** The choices for an incident, priced for this film. The first is always the default. */
export function incidentChoices(ctx: SimContext, inc: Incident, film: IncidentFilm): IncidentChoice[] {
  const c = cfgOf(ctx);
  const P = ctx.cfg.quality.events.troubledPenalty;
  const k = c.choices;
  const pct = (share: number) => Math.round(film.budget * share);
  const [a, b] = inc.people;
  switch (inc.kind) {
    case 'clash': return [
      { id: 'ride', label: phrase(ctx.db, 'choice_ride', 'Let them fight it out'), detail: phrase(ctx.db, 'choice_ride_note', 'The line producer keeps the cameras rolling and hopes it blows over.'), quality: -P, cost: 0 },
      { id: 'director', label: `Back ${name(ctx, a)}`, detail: phrase(ctx.db, 'choice_director_note', 'The director gets final say; the star sulks through the rest of the shoot.'), quality: -P * k.clash.director, cost: 0 },
      { id: 'star', label: `Back ${name(ctx, b)}`, detail: phrase(ctx.db, 'choice_star_note', 'The star gets their way; the director stops pushing for the best take.'), quality: -P * k.clash.star, cost: 0 },
      { id: 'mediator', label: phrase(ctx.db, 'choice_mediator', 'Bring in a mediator'), detail: phrase(ctx.db, 'choice_mediator_note', 'A veteran producer flies in to keep the peace.'), quality: -P * k.clash.mediator, cost: pct(k.clash.mediatorCost) },
    ];
    case 'injury': return [
      { id: 'double', label: 'Use a double', detail: `Shoot ${name(ctx, a)}'s remaining action with a double and tight framing.`, quality: -P, cost: 0 },
      { id: 'rewrite', label: 'Rewrite the part smaller', detail: phrase(ctx.db, 'choice_rewrite_note', 'Cut the scenes they can\'t do and lean on the rest of the cast.'), quality: -P * k.injury.rewrite, cost: 0 },
      { id: 'stunt', label: 'Hire a specialist unit', detail: 'A second unit and the best stunt team in town rebuild the sequences.', quality: -P * k.injury.stunt, cost: pct(k.injury.stuntCost) },
    ];
    case 'walkout': {
      const lead = ctx.db.actors[a ?? ''];
      const slot = film.cast.find((x) => x.personId === a);
      const fee = lead && slot ? actorFee(filmCtx(ctx, film), lead, slot.role, film.greenlit, feeScaleOf(ctx, lead, slot.role, film.cast.map((x) => x.role), film.greenlit)) : 0;
      const pro = 50; // a player can't see professionalism, so the odds shown are the typical ones
      const talk = (pro / 100) * -P * k.walkout.talkSuccess + (1 - pro / 100) * -P;
      return [
        { id: 'writeout', label: 'Write the character down', detail: `Finish without ${name(ctx, a)} where the script allows.`, quality: -P, cost: 0 },
        { id: 'demands', label: phrase(ctx.db, 'choice_demands', 'Meet their demands'), detail: phrase(ctx.db, 'choice_demands_note', 'A bigger trailer, a rewrite of their big scene and a fee bump.'), quality: -P * k.walkout.demands, cost: Math.round(fee * k.walkout.demandsFeeShare) },
        { id: 'talk', label: phrase(ctx.db, 'choice_talk', 'Talk them down'), detail: phrase(ctx.db, 'choice_talk_note', 'Free, if it works. Whether it does depends on how professional they really are.'), quality: talk, cost: 0 },
      ];
    }
    case 'overage': {
      const amt = inc.amount ?? 0;
      const share = film.budget > 0 ? amt / film.budget : 0;
      return [
        { id: 'approve', label: 'Approve the overage', detail: 'Pay it, from the contingency first.', quality: 0, cost: amt },
        { id: 'lean', label: 'Lean on the director', detail: 'Make the days back by shooting faster: half the cost, some rushed scenes.', quality: -c.overage.leanQualityPerBudget * share, cost: Math.round(amt * c.overage.leanShare) },
        { id: 'cut', label: 'Cut the scenes', detail: 'Drop what\'s left of the sequence. Nothing spent, but the film is thinner.', quality: -c.overage.cutQualityPerBudget * share, cost: 0 },
      ];
    }
    case 'dailies': return [
      { id: 'noted', label: 'Keep it quiet', detail: 'Let the film speak for itself.', quality: ctx.cfg.quality.events.magicBonus, cost: 0 },
    ];
    case 'overrun': return [{ id: 'noted', label: 'Absorb it', detail: `The shoot runs ${inc.weeks ?? 0} week(s) long.`, quality: 0, cost: 0 }];
    case 'postdelay': return [{ id: 'noted', label: 'Absorb it', detail: `Post-production runs ${inc.weeks ?? 0} week(s) long.`, quality: 0, cost: 0 }];
    case 'screening': {
      const sc = ctx.cfg.production.post.screening;
      const gap = inc.gap ?? 0;
      return [
        { id: 'release', label: 'Release it as it is', detail: 'Lock the cut.', quality: 0, cost: 0 },
        { id: 'pickups', label: 'Targeted pickups', detail: 'A few days with the cast to patch the scenes that lost the room.', quality: Math.round(sc.pickups.recover * gap * 10) / 10, cost: pct(sc.pickups.cost), weeks: sc.pickups.weeks },
        { id: 'reshoot', label: 'Full reshoots', detail: 'Bring everyone back and rebuild the weak half of the film.', quality: Math.round(sc.reshoot.recover * gap * 10) / 10, cost: pct(sc.reshoot.cost), weeks: sc.reshoot.weeks },
      ];
    }
    case 'late': {
      const l = ctx.cfg.production.post.late;
      const w = inc.weeks ?? 0;
      const moved = inc.waste
        ? `Open when it's ready, ${w} week(s) later. The campaign has started, so ${moneyShort(inc.waste)} of it is wasted.`
        : `Open when it's ready, ${w} week(s) later. The campaign hasn't started, so nothing is lost but the date.`;
      return [
        { id: 'move', label: 'Move the release', detail: moved, quality: 0, cost: 0, ...(inc.waste ? { waste: inc.waste } : {}) },
        { id: 'rush', label: 'Rush post', detail: 'Keep the date; the editors cut corners.', quality: -(inc.rush ?? 0), cost: 0 },
        { id: 'overtime', label: 'Pay for overtime', detail: 'Keep the date and the quality: extra crews around the clock.', quality: 0, cost: Math.round(l.overtimeShare * film.budget * w) },
      ];
    }
    case 'conflict': {
      const k2 = ctx.cfg.production.post.conflict;
      const slot = film.cast.find((x) => x.personId === a);
      const lead = slot?.role === 'lead' || slot?.role === 'voice';
      return [
        { id: 'around', label: 'Shoot around them', detail: `Finish ${name(ctx, a)}'s scenes with doubles and rewrites.`, quality: -(lead ? k2.leadQuality : k2.supportingQuality), cost: 0 },
        { id: 'buyout', label: 'Buy them out', detail: `Pay their next producer to wait for ${name(ctx, a)}.`, quality: 0, cost: inc.amount ?? 0 },
      ];
    }
  }
}

const moneyShort = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : `$${Math.round(n / 1e3)}K`);

// ─── Step 3: delays, the test screening, missed dates, conflicts ────────────

export const postEnabled = (ctx: SimContext) => ctx.cfg.production.post.enabled;

/**
 * Roll a film's delays at greenlight (in its own stream): maybe an overrun during the shoot, maybe a
 * delay in post, and always a test screening near the end of post. Readings are set when they surface.
 */
export function rollPostEvents(ctx: SimContext, plan: FilmPlan, sc: Schedule, rng: Rng, filmId: string): Incident[] {
  const c = ctx.cfg.production.post;
  const out: Incident[] = [];
  const director = ctx.db.directors[plan.directorId];
  const pro = director ? personStatsAt(ctx.cfg, director, plan.shootDate, ctx.statChanges).hidden.professionalism ?? 50 : 50;
  const spectacle = ctx.db.genres[plan.script.genre]?.spectacle ?? 0.3;
  const shoot = Math.max(1, sc.wrap - sc.shootStart);
  const post = Math.max(1, sc.ready - sc.wrap);
  if (rng.chance(c.overrun.base + c.overrun.professionalismScale * (100 - pro) / 100)) {
    const week = sc.shootStart + Math.min(shoot - 1, Math.floor(shoot * (0.4 + 0.6 * rng.next())));
    out.push({ id: `${filmId}-d1`, kind: 'overrun', week, people: [plan.directorId], weeks: rng.int(c.overrun.weeksMin, c.overrun.weeksMax), defaultChoice: 'noted' });
  }
  if (rng.chance(c.postDelay.base + c.postDelay.spectacleScale * spectacle)) {
    const week = sc.wrap + Math.floor(post * 0.5 * rng.next());
    out.push({ id: `${filmId}-d2`, kind: 'postdelay', week, people: [plan.directorId], weeks: rng.int(c.postDelay.weeksMin, c.postDelay.weeksMax), defaultChoice: 'noted' });
  }
  out.push({ id: `${filmId}-d3`, kind: 'screening', week: Math.max(sc.wrap, sc.ready - c.screening.weeksBeforeReady), people: [plan.directorId], defaultChoice: 'release' });
  return out;
}

/** What the choices before the shoot bring on: one more late stretch, one more overspend. Their own dice. */
export function prepTrouble(ctx: SimContext, p: { prep?: Prep; schedule: Schedule; directorId: string; budget: number }, rng: Rng, filmId: string): Incident[] {
  const e = prepEffect(ctx, p.prep), c = ctx.cfg.production.depth.prep, out: Incident[] = [];
  const weekIn = () => p.schedule.shootStart + Math.floor(Math.max(1, p.schedule.wrap - p.schedule.shootStart) * rng.next());
  if (rng.chance(e.late)) out.push({ id: `${filmId}-w1`, kind: 'overrun', week: weekIn(), people: [p.directorId], weeks: rng.int(1, c.lateWeeks), defaultChoice: 'noted' });
  if (rng.chance(e.over)) out.push({ id: `${filmId}-w2`, kind: 'overage', week: weekIn(), people: [p.directorId], amount: Math.round(p.budget * c.overShare * (0.5 + rng.next())), defaultChoice: 'approve' });
  return out;
}

/** The points pickups and reshoots can win back: the base gap plus what the shoot's problems cost so far. */
export function screeningGap(ctx: SimContext, incidents: readonly Incident[]): number {
  const lost = incidents.filter((i) => i.choice && i.kind !== 'screening').reduce((t, i) => t + (i.quality ?? 0), 0);
  return Math.round((ctx.cfg.production.post.screening.baseGap + Math.max(0, -lost)) * 10) / 10;
}

/** A missed date, ready to surface: weeks short, the rush penalty, and the campaign money at risk. */
export function lateIncident(
  ctx: SimContext, filmId: string, n: number, week: number, weeksShort: number, genreId: string,
  campaignStarted: boolean, marketing: number, directorId: string,
): Incident {
  const l = ctx.cfg.production.post.late;
  const spectacle = ctx.db.genres[genreId]?.spectacle ?? 0.3;
  return {
    id: `${filmId}-l${n}`, kind: 'late', week, people: [directorId], weeks: weeksShort, defaultChoice: 'move',
    rush: Math.round(l.rushQualityPerWeek * weeksShort * (1 + l.rushSpectacle * spectacle) * 10) / 10,
    ...(campaignStarted ? { waste: Math.round(l.campaignLostShare * marketing) } : {}),
  };
}

/** Decide an incident. A gamble (talking a star down) is resolved from the incident id, so it replays the same. */
export function resolveIncident(ctx: SimContext, inc: Incident, choiceId: string, film: IncidentFilm, week: number, byDefault = false): Incident {
  const choice = incidentChoices(ctx, inc, film).find((x) => x.id === choiceId) ?? incidentChoices(ctx, inc, film)[0]!;
  let quality = choice.quality;
  let outcome = choice.label;
  if (inc.kind === 'walkout' && choice.id === 'talk') {
    const lead = ctx.db.actors[inc.people[0] ?? ''];
    const pro = lead ? personStatsAt(ctx.cfg, lead, film.greenlit, ctx.statChanges).hidden.professionalism ?? 50 : 50;
    const P = ctx.cfg.quality.events.troubledPenalty;
    const ok = new Rng(`talk:${inc.id}`).chance(pro / 100);
    quality = ok ? -P * cfgOf(ctx).choices.walkout.talkSuccess : -P;
    outcome = ok ? phrase(ctx.db, 'talk_ok', 'Talked them down: back on set the next morning.') : phrase(ctx.db, 'talk_no', 'The talk went nowhere: they finished the shoot in name only.');
  }
  return { ...inc, choice: choice.id, decidedWeek: week, byDefault, quality, cost: choice.cost, outcome };
}

/** The film's production effect at release: replaces the old troubled/lightning roll. */
export function productionEffect(incidents: readonly Incident[]): { event: 'troubled' | 'magic' | null; effect: number } {
  let effect = 0;
  let event: 'troubled' | 'magic' | null = null;
  for (const i of incidents) {
    effect += i.quality ?? 0;
    if (TROUBLE.includes(i.kind)) event = 'troubled';
    else if (i.kind === 'dailies' && !event) event = 'magic';
  }
  return { event, effect };
}

export type IncidentPolicy = 'default' | 'competent' | 'expert';

/**
 * A bot's call. Default takes the line producer's call. Competent and expert weigh quality points
 * against money (a point is worth a share of the production budget); neither sees hidden stats.
 */
export function botIncidentChoice(ctx: SimContext, inc: Incident, film: IncidentFilm, policy: IncidentPolicy): string {
  if (policy === 'default') return inc.defaultChoice;
  const worth = cfgOf(ctx).botPointValue[policy] * film.budget;
  const options = incidentChoices(ctx, inc, film);
  const value = (x: IncidentChoice) => x.quality * worth - x.cost - (x.waste ?? 0);
  return options.reduce((best, x) => (value(x) > value(best) ? x : best)).id;
}
