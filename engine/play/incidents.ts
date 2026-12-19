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
import type { FilmPlan } from '../model/production';
import { personStatsAt } from '../sim/aging';
import { productionRisk, type SimContext } from '../sim/quality';
import { actorFee } from '../sim/salary';
import { clamp } from '../sim/util';
import { Rng } from '../rng/rng';
import type { Schedule } from './schedule';

export type IncidentKind = 'clash' | 'injury' | 'walkout' | 'overage' | 'dailies';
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
}

/** What a film needs from its production to price choices. */
export interface IncidentFilm {
  budget: number;
  directorId: string;
  cast: FilmPlan['cast'];
  greenlit: FilmPlan['shootDate'];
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
    const kind = rng.weighted(weights.filter(([, w]) => w > 0), ([, w]) => w)[0];
    const injured = leads.length ? rng.pick(leads) : undefined;
    const people = kind === 'clash' ? [plan.directorId, ...(star ? [star] : [])]
      : kind === 'injury' ? (injured ? [injured] : [])
      : (star ? [star] : []);
    out.push({ id: id(), kind, week: weekIn(0.1, 0.9), people, defaultChoice: DEFAULTS[kind] });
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

const DEFAULTS: Record<IncidentKind, string> = { clash: 'ride', injury: 'double', walkout: 'writeout', overage: 'approve', dailies: 'noted' };

const name = (ctx: SimContext, id: string | undefined) => {
  const p = id ? ctx.db.actors[id] ?? ctx.db.directors[id] : undefined;
  return p ? `${p.name.first} ${p.name.last}` : 'someone';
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
      { id: 'ride', label: 'Let them fight it out', detail: 'The line producer keeps the cameras rolling and hopes it blows over.', quality: -P, cost: 0 },
      { id: 'director', label: `Back ${name(ctx, a)}`, detail: 'The director gets final say; the star sulks through the rest of the shoot.', quality: -P * k.clash.director, cost: 0 },
      { id: 'star', label: `Back ${name(ctx, b)}`, detail: 'The star gets their way; the director stops pushing for the best take.', quality: -P * k.clash.star, cost: 0 },
      { id: 'mediator', label: 'Bring in a mediator', detail: 'A veteran producer flies in to keep the peace.', quality: -P * k.clash.mediator, cost: pct(k.clash.mediatorCost) },
    ];
    case 'injury': return [
      { id: 'double', label: 'Use a double', detail: `Shoot ${name(ctx, a)}'s remaining action with a double and tight framing.`, quality: -P, cost: 0 },
      { id: 'rewrite', label: 'Rewrite the part smaller', detail: 'Cut the scenes they can\'t do and lean on the rest of the cast.', quality: -P * k.injury.rewrite, cost: 0 },
      { id: 'stunt', label: 'Hire a specialist unit', detail: 'A second unit and the best stunt team in town rebuild the sequences.', quality: -P * k.injury.stunt, cost: pct(k.injury.stuntCost) },
    ];
    case 'walkout': {
      const lead = ctx.db.actors[a ?? ''];
      const slot = film.cast.find((x) => x.personId === a);
      const fee = lead && slot ? actorFee(ctx, lead, slot.role, film.greenlit) : 0;
      const pro = 50; // a player can't see professionalism, so the odds shown are the typical ones
      const talk = (pro / 100) * -P * k.walkout.talkSuccess + (1 - pro / 100) * -P;
      return [
        { id: 'writeout', label: 'Write the character down', detail: `Finish without ${name(ctx, a)} where the script allows.`, quality: -P, cost: 0 },
        { id: 'demands', label: 'Meet their demands', detail: 'A bigger trailer, a rewrite of their big scene and a fee bump.', quality: -P * k.walkout.demands, cost: Math.round(fee * k.walkout.demandsFeeShare) },
        { id: 'talk', label: 'Talk them down', detail: 'Free, if it works. Whether it does depends on how professional they really are.', quality: talk, cost: 0 },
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
  }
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
    outcome = ok ? 'Talked them down: back on set the next morning.' : 'The talk went nowhere: they finished the shoot in name only.';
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
  return options.reduce((best, x) => (x.quality * worth - x.cost > best.quality * worth - best.cost ? x : best)).id;
}
