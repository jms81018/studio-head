/**
 * The agents' inbox: agents write in with clients, parts they'd like, packages and directors' own scripts.
 *
 * Everything on offer is at today's prices and today's availability; scripts are drawn like the desk's. An offer
 * is a shortcut and a piece of information, never a discount. Offers have their own dice and their own memo ids,
 * so a player who answers none of them plays exactly the game they would have played without agents.
 *
 * What an agent says about a client's temperament is only as good as the agent. Claims are checked against what
 * the player has learned, never against the true number before then.
 */
import type { Agent } from '../model/entities';
import type { CastSlot } from '../model/production';
import type { GameDate } from '../model/world';
import { absWeek } from '../ai/bots';
import { isWorking, personStatsAt } from '../sim/aging';
import { directorFee } from '../sim/salary';
import { generatePitch, scriptPrice, titleWords } from '../sim/pitch';
import { budgetNeeded, type SimContext } from '../sim/quality';
import { scriptParts, takesRole } from '../sim/parts';
import { genreSkills } from '../sim/genreskills';
import { knownRange } from '../sim/discovery';
import { Rng } from '../rng/rng';
import { actorOptions, deskQualityShift, draftPlan, roleClash, studioOf, type ActorOption } from './desk';
import { partProblem, slotFor } from './casting';
import { developmentCap, filmCap, filmsInProgress, scheduleFor } from './schedule';
import { slateCovers } from './market';
import { developmentUsed, focusActive, pickSubmissionGenre, studioFocus, submissionsSetting } from './scripts';
import type { AgentLetters, InboxItem, PitchOffer, PlaySave } from './state';
import { fillTemplate, moneyText } from './text';

export type OfferKind = 'client' | 'part' | 'newcomer' | 'package' | 'script';
export type OfferAnswer = 'interested' | 'taken' | 'passed' | 'ignored' | 'dropped' | 'lost';
export const CLAIM_TRAITS = ['professionalism', 'consistency', 'ego', 'leakRisk'] as const;
export type ClaimTrait = (typeof CLAIM_TRAITS)[number];

export interface AgentOffer {
  id: string;
  agentId: string;
  kind: OfferKind;
  week: number;
  /** The offer stands through this week. */
  until: number;
  /** Who it's about, the main client first. */
  people: string[];
  genre: string;
  /** The script they want a part in (yours, or on the desk). */
  scriptId?: string;
  /** A director's own script: what buying it would cost and bring. */
  script?: PitchOffer;
  answer?: OfferAnswer;
  answered?: number;
  /** A rival signed them first: the film. */
  lostTo?: string;
}

export interface AgentClaim { agentId: string; personId: string; trait: ClaimTrait; week: number }

export interface AgentRecord { taken: number; passed: number; ignored: number; dropped: number; right: number; wrong: number }

export interface AgentsState {
  offers: AgentOffer[];
  claims: AgentClaim[];
  record: Record<string, AgentRecord>;
  next: number;
}

export const newAgents = (): AgentsState => ({ offers: [], claims: [], record: {}, next: 1 });
const blank = (): AgentRecord => ({ taken: 0, passed: 0, ignored: 0, dropped: 0, right: 0, wrong: 0 });
export const agentRecord = (s: AgentsState | undefined, id: string): AgentRecord => s?.record[id] ?? blank();
const note = (s: AgentsState, id: string, k: keyof AgentRecord) => { s.record[id] = { ...agentRecord(s, id), [k]: agentRecord(s, id)[k] + 1 }; };

export const agentsEnabled = (ctx: SimContext) => ctx.cfg.agents.enabled && Object.keys(ctx.db.agents).length > 0;
export const lettersSetting = (play: PlaySave): AgentLetters => play.settings?.agents ?? 'normal';
export const activeAgents = (ctx: SimContext, year: number): Agent[] =>
  Object.values(ctx.db.agents).filter((a) => a.activeFrom <= year && (a.activeUntil === undefined || a.activeUntil >= year));

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 1540483477); return (h ^ (h >>> 15)) >>> 0; };

/**
 * Who represents someone. A pack can say so (`clients`); otherwise it is fixed by the two ids, so nobody changes
 * agent unless theirs retires.
 */
export function agentOf(ctx: SimContext, personId: string, year: number): Agent | undefined {
  const active = activeAgents(ctx, year);
  let best: Agent | undefined;
  let top = -1;
  for (const a of active) {
    if (a.clients.includes(personId)) return a;
    const h = hash(`${a.id}|${personId}`);
    if (h > top) { top = h; best = a; }
  }
  return best;
}

export function clientsOf(ctx: SimContext, agentId: string, year: number): string[] {
  return [...Object.values(ctx.db.actors), ...Object.values(ctx.db.directors)]
    .filter((p) => isWorking(ctx.cfg, p, year, 0) && agentOf(ctx, p.id, year)?.id === agentId).map((p) => p.id);
}

const nameOf = (ctx: SimContext, id: string) => {
  const p = ctx.db.actors[id] ?? ctx.db.directors[id];
  return p ? p.name.billing ?? `${p.name.first} ${p.name.last}` : 'someone';
};

// ─── Claims ─────────────────────────────────────────────────────────────────

/** For pro and steady, high is good; for ego and leaks, low is. */
const goodSide = (trait: ClaimTrait, v: number) => (trait === 'ego' || trait === 'leakRisk' ? v < 50 : v >= 50);

/** What the player's own knowledge says about a claim: true, false, or not settled yet. */
export function claimHolds(ctx: SimContext, play: PlaySave, c: Pick<AgentClaim, 'personId' | 'trait'>): boolean | undefined {
  const p = ctx.db.actors[c.personId] ?? ctx.db.directors[c.personId];
  if (!p) return undefined;
  const v = (personStatsAt(ctx.cfg, p, play.date, ctx.statChanges).hidden as Record<string, number | undefined>)[c.trait];
  if (v === undefined) return undefined;
  const r = knownRange(ctx.cfg, play.discovered, play.saveSeed, p.id, c.trait, v);
  // Settled once most of what the player still thinks possible lies on one side.
  const above = r.hi <= r.lo ? (r.lo >= 50 ? 1 : 0) : Math.max(0, Math.min(1, (r.hi - 50) / (r.hi - r.lo)));
  if (above >= ctx.cfg.agents.claimLean) return goodSide(c.trait, 50);
  if (1 - above >= ctx.cfg.agents.claimLean) return goodSide(c.trait, 49);
  return undefined;
}

/** The nice thing an agent says about a client: true if the agent is honest about it, and never one you'd already know. */
function makeClaim(ctx: SimContext, play: PlaySave, rng: Rng, agent: Agent, personId: string): ClaimTrait | undefined {
  const p = ctx.db.actors[personId] ?? ctx.db.directors[personId];
  if (!p) return undefined;
  const hidden = personStatsAt(ctx.cfg, p, play.date, ctx.statChanges).hidden as Record<string, number | undefined>;
  const honest = rng.chance(agent.honesty / 100);
  const open = CLAIM_TRAITS.filter((t) => hidden[t] !== undefined && claimHolds(ctx, play, { personId, trait: t }) === undefined
    && goodSide(t, hidden[t]!) === honest);
  return open.length ? rng.pick(open) : undefined;
}

// ─── Making an offer ────────────────────────────────────────────────────────

const MEMO: Record<OfferKind, string> = { client: 'memo_agent_client', part: 'memo_agent_part', newcomer: 'memo_agent_newcomer', package: 'memo_agent_package', script: 'memo_agent_script' };
type Draft = Pick<AgentOffer, 'kind' | 'people' | 'genre'> & Partial<Pick<AgentOffer, 'scriptId' | 'script'>>;

const drawOf = (o: ActorOption) => o.stats.draw ?? 0;
/** A script to measure people against when no particular one is meant. */
const sample = (genre: string) => ({ id: 'agent', title: '', logline: '', genre, quality: 50, scope: 1 });

/** This agent's clients who could take a lead (or a supporting part) in this script now. */
function clientsFor(ctx: SimContext, play: PlaySave, agent: Agent, script: PitchOffer['pitch']['script'], need: number) {
  const asked = new Set([...(play.agents?.offers ?? []).filter((o) => absWeek(play.date) - o.week < ctx.cfg.agents.samePersonWeeks).flatMap((o) => o.people)]);
  const parts = scriptParts(ctx, script);
  const lead = parts.find((p) => p.role === 'lead' || p.role === 'voice');
  const support = parts.find((p) => p.role === 'supporting') ?? lead;
  const mine = actorOptions(ctx, play, draftPlan(play, { script } as PitchOffer['pitch'], need))
    .filter((o) => !asked.has(o.actor.id) && isWorking(ctx.cfg, o.actor, play.date.year, 0) && agentOf(ctx, o.actor.id, play.date.year)?.id === agent.id);
  return {
    leads: lead ? mine.filter((o) => !partProblem(ctx, o, lead) && o.fees[lead.role] <= need * ctx.cfg.agents.maxFeeShare) : [],
    support: support ? mine.filter((o) => !partProblem(ctx, o, support)) : [],
  };
}

function draftOffer(ctx: SimContext, play: PlaySave, rng: Rng, agent: Agent, kind: OfferKind): Draft | undefined {
  const a = ctx.cfg.agents;
  const need = (genre: string, scope = 1) => Math.round(budgetNeeded(ctx, ctx.db.genres[genre]!, scope, play.date.year));
  const focus = studioFocus(ctx, play);
  const mode = submissionsSetting(ctx, play);
  const genre = (focusActive(ctx, focus) ? pickSubmissionGenre(ctx, focus, rng) : undefined) ?? rng.pick(Object.keys(ctx.db.genres));
  if (kind === 'script') {
    if (mode === 'off' || slateCovers(ctx, play) || developmentUsed(play) >= developmentCapOf(ctx, play)) return undefined;
    const directors = Object.values(ctx.db.directors).filter((d) => isWorking(ctx.cfg, d, play.date.year, 0) && agentOf(ctx, d.id, play.date.year)?.id === agent.id
      && !play.agents?.offers.some((o) => o.people.includes(d.id) && absWeek(play.date) - o.week < a.samePersonWeeks));
    const now = absWeek(play.date);
    const until = scheduleFor(ctx, sample(genre), now).ready;
    const free = directors.filter((d) => !roleClash(ctx, play, d.id, now, until, 'director'));
    // They bring what they make best, inside the studio's focus when it has a hard one.
    const able = free.map((d) => ({ d, skill: genreSkills(ctx, 'director', d, play.date).find((k) => k.genreId === genre) })).filter((x) => x.skill && x.skill.mark !== 'weakness');
    if (!able.length) return undefined;
    const { d } = rng.weighted(able, (x) => Math.max(1, x.skill!.value - 40));
    const avoidWords = new Set([...play.slate.map((p) => p.pitch.script.title), ...play.development.map((h) => h.pitch.script.title), ...play.desk.offers.map((o) => o.pitch.script.title)].flatMap(titleWords));
    const pitch = generatePitch(ctx, rng, genre, { qualityShift: deskQualityShift(ctx, play), avoidWords });
    return { kind, people: [d.id], genre, script: { pitch, price: scriptPrice(ctx, pitch.script, pitch.coverage, play.date.year), budgetNeeded: need(genre, pitch.script.scope) } };
  }
  if (kind === 'part') {
    // A script you own first; otherwise the best thing on your desk.
    const desk = [...play.desk.offers].sort((x, y) => x.pitch.coverage.localeCompare(y.pitch.coverage)).slice(0, 1);
    const on = play.development.length ? rng.pick(play.development) : desk[0];
    if (!on) return undefined;
    const pool = clientsFor(ctx, play, agent, on.pitch.script, on.budgetNeeded).leads.filter((o) => o.fit >= a.minFit).slice(0, 5);
    if (!pool.length) return undefined;
    const o = rng.weighted(pool, (x) => 10 + drawOf(x));
    return { kind, people: [o.actor.id], genre: on.pitch.script.genre, scriptId: on.pitch.script.id };
  }
  const { leads, support } = clientsFor(ctx, play, agent, sample(genre), need(genre));
  if (kind === 'newcomer') {
    const fresh = support.filter((o) => play.date.year - o.actor.debutYear <= a.newcomerYears && drawOf(o) < a.newcomerDraw).slice(0, 4);
    return fresh.length ? { kind, people: [rng.pick(fresh).actor.id], genre } : undefined;
  }
  const strong = leads.filter((o) => o.fit >= a.minFit).slice(0, 8);
  if (!strong.length) return undefined;
  if (kind === 'client') return { kind, people: [rng.weighted(strong, (o) => 10 + drawOf(o)).actor.id], genre };
  const stars = strong.filter((o) => drawOf(o) >= a.packageDraw);
  if (!stars.length) return undefined;
  const star = rng.pick(stars);
  const other = support.filter((o) => o.actor.id !== star.actor.id && drawOf(o) < a.newcomerDraw && takesRole(ctx, drawOf(o), 'supporting')).slice(0, 6);
  return other.length ? { kind, people: [star.actor.id, rng.pick(other).actor.id], genre } : undefined;
}

const developmentCapOf = (ctx: SimContext, play: PlaySave) => developmentCap(ctx, studioOf(ctx, play));

export interface AgentLetter { offer: AgentOffer; title: string; body: string; attention: boolean }

/** Agents you work with write more; agents you never answer write less. Saying no is never held against you. */
const keenness = (r: AgentRecord) => Math.max(0.3, Math.min(2, 1 + 0.25 * r.taken - 0.15 * (r.ignored + r.dropped)));

/** A week of agents: close what has run out, check old claims, and perhaps bring one new letter. Changes `s` in place. */
export function agentsWeek(ctx: SimContext, play: PlaySave, s: AgentsState, date: GameDate): AgentLetter | undefined {
  const a = ctx.cfg.agents;
  const now = absWeek(date);
  const close = (o: AgentOffer, answer: OfferAnswer) => { o.answer = answer; o.answered = now; };
  for (const o of s.offers) {
    if (o.answer === 'interested') {
      // You said yes: did they get the job?
      if (now > o.until + a.castWithinWeeks) { close(o, 'dropped'); note(s, o.agentId, 'dropped'); }
      continue;
    }
    if (o.answer) continue;
    if (o.kind !== 'script') {
      const signed = play.bookings.find((b) => b.personId === o.people[0] && b.studioId !== play.studioId && b.from >= o.week && (b.role === 'lead' || b.role === 'co_lead' || b.role === 'voice'));
      if (signed) { close(o, 'lost'); o.lostTo = signed.title; continue; }
    }
    if (now > o.until) { close(o, 'ignored'); note(s, o.agentId, 'ignored'); }
  }
  // Claims you can now check for yourself.
  s.claims = s.claims.filter((c) => {
    const held = claimHolds(ctx, play, c);
    if (held === undefined) return now - c.week < a.claimWeeks;
    note(s, c.agentId, held ? 'right' : 'wrong');
    return false;
  });
  s.offers = s.offers.filter((o) => !o.answer || o.answer === 'interested' || now - o.week < a.keepWeeks);

  const mode = lettersSetting(play);
  const rng = new Rng(`${play.saveSeed}:agents:${now}`);
  if (mode === 'off' || s.offers.filter((o) => !o.answer).length >= a.maxOpen) return undefined;
  if (!rng.chance(Math.min(1, (a.perMonth * (mode === 'often' ? a.oftenFactor : 1)) / 4.33))) return undefined;
  const agents = activeAgents(ctx, date.year);
  if (!agents.length) return undefined;
  const full = filmsInProgress(play.slate) >= filmCap(ctx, studioOf(ctx, play));
  // Try a few agents and ideas: not everyone has someone to sell this week.
  for (let i = 0; i < 6; i++) {
    const agent = rng.weighted(agents, (x) => keenness(agentRecord(s, x.id)));
    const kind = rng.weighted(Object.keys(a.mix) as OfferKind[], (k) => (full && k !== 'script' ? 0.001 : a.mix[k]) * (agent.pushes === k ? 2 : 1));
    if (full && kind !== 'script') continue;
    const d = draftOffer(ctx, { ...play, agents: s }, rng, agent, kind);
    if (!d) continue;
    const offer: AgentOffer = { id: `a${s.next++}`, agentId: agent.id, week: now, until: now + rng.int(a.openWeeks[0], a.openWeeks[1]), ...d };
    s.offers.push(offer);
    return { offer, ...writeLetter(ctx, play, s, rng, agent, offer), attention: kind === 'script' || (kind === 'part' && play.development.some((h) => h.pitch.script.id === d.scriptId)) };
  }
  return undefined;
}

function writeLetter(ctx: SimContext, play: PlaySave, s: AgentsState, rng: Rng, agent: Agent, o: AgentOffer): { title: string; body: string } {
  const main = o.people[0]!;
  const actor = ctx.db.actors[main];
  const director = ctx.db.directors[main];
  const person = actor ?? director!;
  const stats = personStatsAt(ctx.cfg, person, play.date, ctx.statChanges).stats as Record<string, number>;
  const target = o.script ?? [...play.development, ...play.desk.offers].find((x) => x.pitch.script.id === o.scriptId);
  // "an action picture", "a comedy", "an animated picture"
  const genreName = (ctx.db.genres[o.genre]?.name ?? 'new').toLowerCase();
  const genre = genreName === 'animation' ? 'animated picture' : /^(comedy|drama|thriller|romance)$/.test(genreName) ? genreName : `${genreName} picture`;
  const aGenre = `${/^[aeiou]/.test(genre) ? 'an' : 'a'} ${genre}`;
  const vars = {
    client: nameOf(ctx, main), other: o.people[1] ? nameOf(ctx, o.people[1]) : '', studio: studioOf(ctx, play).shortName, agency: agent.agency,
    genre, aGenre, AGenre: aGenre[0]!.toUpperCase() + aGenre.slice(1), genreName, title: target?.pitch.script.title ?? '',
    draw: Math.round(stats.draw ?? 0), age: play.date.year - person.birthYear,
    price: o.script ? moneyText(o.script.price) : '', grade: target?.pitch.coverage ?? '', fee: director ? moneyText(directorFee(ctx, director, play.date)) : '',
    logline: o.script?.pitch.script.logline ?? '',
  };
  const past = play.inbox.filter((i) => i.kind === 'agent').map((i) => `${i.title}\n${i.body}`);
  // Wordings that aren't in the tray already come first.
  const line = (key: string) => {
    const all = ctx.db.lists[`headlines.${key}`] ?? [];
    const literal = (t: string) => t.split(/\{\w+\}/).reduce((x, y) => (y.length > x.length ? y : x), '');
    const fresh = all.filter((t) => !past.some((b) => b.includes(literal(t))));
    return all.length ? fillTemplate(rng.pick(fresh.length ? fresh : all), vars) : '';
  };
  const middle = line(MEMO[o.kind]);
  const trait = makeClaim(ctx, play, rng, agent, main);
  const said = trait ? line(`agent_claim_${trait}`) : '';
  if (trait && !s.claims.some((c) => c.personId === main && c.trait === trait && c.agentId === agent.id)) s.claims.push({ agentId: agent.id, personId: main, trait, week: o.week });
  const wait = o.until - o.week;
  const title = line(`title_agent_${o.kind}`) || vars.client;
  return { title, body: [agent.intros.length ? rng.pick(agent.intros) : '', middle, said, `The offer stands for ${wait} week${wait === 1 ? '' : 's'}.`].filter(Boolean).join(' ') };
}

// ─── Answering ──────────────────────────────────────────────────────────────

export const openOffer = (play: PlaySave, id: string): AgentOffer | undefined => play.agents?.offers.find((o) => o.id === id && !o.answer);

/** Why you can't say yes to this now (empty = you can). */
export function offerProblems(ctx: SimContext, play: PlaySave, id: string): string[] {
  const o = openOffer(play, id);
  if (!o) return ['That offer is closed.'];
  if (o.kind !== 'script') return [];
  const out: string[] = [];
  const cap = developmentCapOf(ctx, play);
  if (developmentUsed(play) >= cap) out.push(`The studio already holds ${cap} scripts in development or being written, its limit.`);
  if (o.script!.price > play.cash) out.push(`Not enough cash: the script costs ${moneyText(o.script!.price)}.`);
  return out;
}

/**
 * Answer an offer. Yes to a director's script buys it at the usual price, with the director's fee fixed at today's
 * (as when you commission with a director). Yes to a client puts them on your shortlist: you still have to cast them.
 */
export function answerOffer(ctx: SimContext, src: PlaySave, id: string, yes: boolean): PlaySave {
  const o = openOffer(src, id);
  if (!o || !src.agents) throw new Error('That offer is closed.');
  const problems = yes ? offerProblems(ctx, src, id) : [];
  if (problems.length) throw new Error(problems.join(' '));
  const now = absWeek(src.date);
  const agents: AgentsState = { ...src.agents, record: { ...src.agents.record } };
  const answer: OfferAnswer = !yes ? 'passed' : o.kind === 'script' ? 'taken' : 'interested';
  agents.offers = agents.offers.map((x) => (x === o ? { ...x, answer, answered: now } : x));
  if (answer !== 'interested') note(agents, o.agentId, answer as 'taken' | 'passed');
  const play: PlaySave = { ...src, agents, inbox: src.inbox.map((i) => (i.offerId === id ? { ...i, attention: false } : i)) };
  if (!yes) return play;
  if (o.kind === 'script') {
    const d = ctx.db.directors[o.people[0]!];
    const s = o.script!;
    play.cash -= s.price;
    play.ledger = src.ledger.map((l) => ({ ...l }));
    let year = play.ledger.find((l) => l.year === src.date.year);
    if (!year) { year = { year: src.date.year, spent: 0, marketing: 0, overhead: 0, theatrical: 0, ancillary: 0 }; play.ledger.push(year); }
    year.spent += s.price;
    play.development = [...src.development, { ...s, bought: src.date, ...(d ? { director: { id: d.id, fee: Math.round(directorFee(ctx, d, src.date)) } } : {}) }];
  } else play.shortlist = [...new Set([...(src.shortlist ?? []), ...o.people])];
  return play;
}

/** A film was greenlit: offers whose client got the job were taken, whether or not you had answered. Changes `play`. */
export function agentsAtGreenlight(play: PlaySave, people: readonly string[]) {
  const s = play.agents;
  if (!s) return;
  const hired = new Set(people);
  const got = s.offers.filter((o) => (!o.answer || o.answer === 'interested') && o.kind !== 'script' && hired.has(o.people[0]!));
  if (!got.length) return;
  const agents: AgentsState = { ...s, record: { ...s.record }, offers: s.offers.map((o) => (got.includes(o) ? { ...o, answer: 'taken', answered: absWeek(play.date) } : o)) };
  for (const o of got) note(agents, o.agentId, 'taken');
  play.agents = agents;
}

/** The script to open for a yes: the one they asked about, else your best of that genre (held first, then the desk). */
export function scriptForOffer(play: PlaySave, o: AgentOffer): PitchOffer | undefined {
  const all = [...play.development, ...play.desk.offers];
  if (o.scriptId) return all.find((x) => x.pitch.script.id === o.scriptId);
  const best = (list: PitchOffer[]) => list.filter((x) => x.pitch.script.genre === o.genre).sort((x, y) => x.pitch.coverage.localeCompare(y.pitch.coverage))[0];
  return best(play.development) ?? best(play.desk.offers);
}

/** Put an offer's people into that script's cast: the main client in the lead, the other in the first supporting part. */
export function castForOffer(ctx: SimContext, play: PlaySave, o: AgentOffer, script: PitchOffer): (CastSlot | null)[] {
  const parts = scriptParts(ctx, script.pitch.script);
  const cast: (CastSlot | null)[] = parts.map(() => null);
  const opts = new Map(actorOptions(ctx, play, draftPlan(play, script.pitch, script.budgetNeeded)).map((x) => [x.actor.id, x]));
  o.people.forEach((id, n) => {
    const x = opts.get(id);
    if (!x) return;
    const wants = o.kind === 'newcomer' || n > 0 ? ['supporting', 'voice', 'lead'] : ['lead', 'voice'];
    for (const role of wants) {
      const i = parts.findIndex((p, k) => p.role === role && !cast[k] && !partProblem(ctx, x, p));
      if (i >= 0) { cast[i] = slotFor(parts[i]!, id); return; }
    }
  });
  return cast;
}

export interface AgentCard { agent: Agent; clients: string[]; record: AgentRecord; open: number }
/** Every agent working this year, for the Agents page: who they represent and how their word has held up. */
export function agentCards(ctx: SimContext, play: PlaySave): AgentCard[] {
  const by = new Map<string, string[]>();
  const draw = (id: string) => { const a = ctx.db.actors[id]; return a ? personStatsAt(ctx.cfg, a, play.date, ctx.statChanges).stats.draw ?? 0 : 0; };
  for (const p of [...Object.values(ctx.db.actors), ...Object.values(ctx.db.directors)]) {
    if (!isWorking(ctx.cfg, p, play.date.year, 0)) continue;
    const a = agentOf(ctx, p.id, play.date.year);
    if (a) by.set(a.id, [...(by.get(a.id) ?? []), p.id]);
  }
  return activeAgents(ctx, play.date.year).map((agent) => ({
    agent, clients: (by.get(agent.id) ?? []).map((id) => ({ id, d: draw(id) })).sort((x, y) => y.d - x.d).map((x) => x.id),
    record: agentRecord(play.agents, agent.id), open: play.agents?.offers.filter((o) => o.agentId === agent.id && !o.answer).length ?? 0,
  }));
}

export const agentMemoSender = (ctx: SimContext, i: Pick<InboxItem, 'agentId'>): string | undefined => {
  const a = i.agentId ? ctx.db.agents[i.agentId] : undefined;
  return a && `${a.name}, ${a.agency}`;
};
