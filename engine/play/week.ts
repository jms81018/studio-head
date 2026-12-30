/**
 * The weekly game (step 6): a studio running a slate of films week by week.
 *
 * Money moves when it really would, by the same rules the bots were balanced with
 * (engine/ai/studioRun.ts): script, budget and fees at greenlight, marketing a few weeks before
 * release, theatrical rentals some weeks after release, home video and TV months later, and the
 * studio's running costs every week. Rival films hire real people, so actors and directors are busy.
 *
 * Everything here is a pure function of (pack content, game state): the UI calls advanceWeek or
 * simUntil and renders what comes back.
 */
import { byGrade } from '../sim/pitch';
import { coProducer, rightsCut } from './rightsDeals';
import { cofinanceOn, othersShare, partnerOffers, settleStakes, stakeOffers, type FilmPartner } from './cofinance';
import { dropLapsed, noteRightsUse, rightsHeadline, rightsMemo, rightsNews } from './rights';
import { deadProblems, noteCanon, openingPoints, promisePeople, promisesWeek } from './canon';
import { advanceFor, contractsWeek, dealMemo, rivalDeal, rivalSignings, filmCtx, marketCtx, ownView, useDeals } from './contracts';
import { replaceQuote, swapPerson } from './replace';
import { diedIn, finishedBefore } from './passing';
import { tvOn, tvWeek } from './tv';
import { citiesWeek, choiceOf, patternEffect, patternsOn } from './pattern';
import { awardGossip, awardMemo, awardsOn, awardStories, awardsWeek, raceStories } from './awards';
import { festivalsIn, festivalsOn, festivalWeek, rivalWinner } from './festivals';
import type { Prep } from '../model/production';
import { prepCost, prepOn } from '../sim/prep';
import { decideEdit, editEffect, editProblem, sourOn, type Cut } from './edit';
import { finishScriptWork, scriptWorkCost, scriptWorkProblem, sendScript, type ScriptWork } from './drafts';
import { holdWeek, opensLater, overseasEffect } from './run';
import { bigName } from '../sim/boxoffice';
import { starPower } from '../sim/parts';
import { inheritShows, rivalTvNews, rivalTvOn } from './tvRivals';
import { linkedSlate } from './links';
import { holdersYear, knownMultiplier, knownSlate, loanProblems, marketWeek, noteHolders, useGrants } from './rightsDeals';
import { planRivalUse, rivalUse } from './rightsMarket';
import { rivalVersion, versionSlate } from './publicDomain';
import { castMatches, fansOnCast, noteVerdicts } from './portrayal';
import { callKey, campaignNews, fanCastOf, gotAway, settleFanCast, type FanNews } from './fanCasting';
import { characterProblems, characterStatus, crossoverSources, noteCharacterFates, poolCharacter } from './characters';
import { anyName, appointed, headOf, runNews, yearNews, type PlayerCharacter } from './player';
import { bookedStory, storyLeak, storyReport } from './storyplay';
import { storyDraft } from '../sim/story';
import { bothCuts, distributorCut, studioRevenue } from '../sim/boxoffice';
import { noteCash } from './books';
import type { Actor, Director, PlannedFilm } from '../model/entities';
import type { Database } from '../model/pack';
import type { CastSlot, FilmPlan, Script } from '../model/production';
import type { DiscoveredStats, FilmRecord, GameDate, StatChange } from '../model/world';
import { absWeek, fromAbsWeek } from '../ai/bots';
import { ageAt, isWorking, personStatsAt } from '../sim/aging';
import { compactChronicle } from '../world/chronicle';
import { convertMoney } from '../sim/economy';
import { previewQuality, simulateFilm, type FilmResult } from '../sim/film';
import { behindTheScenes, explainResult } from '../sim/explain';
import { drawChanges } from '../sim/results';
import { scriptPrice } from '../sim/pitch';
import { castShape, feeScaleOf, impliedScope, isLeadRole } from '../sim/parts';
import { budgetNeeded, castFit, type SimContext } from '../sim/quality';
import { fameReview } from '../sim/fameLife';
import { actorFee, directorFee } from '../sim/salary';
import { clamp } from '../sim/util';
import { Rng } from '../rng/rng';
import type { SaveWorld } from '../save/save';
import { suggestedMarketing, blocks, bookedUntil, bookingClash, competitorsAround, isStar, roleClash, shortBooking, newPlaySave, offerPitches, playContext, rivalSlate, type FilmChoices } from './desk';
import { freshHeadline, listTitles, moneyText, phrase } from './text';
import type { Commission, StudioProject, AgentLetters, Booking, InboxItem, InboxKind, LedgerYear, LogLine, MadeFilm, PlaySave, Production, StoredResult, Submissions, Decision, WorldHistory } from './state';
import { actorsFreeAt, developmentCap, filmCap, filmsInProgress, scheduleFor } from './schedule';
import { difficultyOf, netLevel, type Difficulty } from './difficulty';
import { creditLimit, financeWeek, newFinance } from '../sim/finance';
import { agentsAtGreenlight, agentsEnabled, agentsWeek, answerOffer, newAgents } from './agents';
import { attachedPeople, firstProjects, inheritedFilms, madeAlready, projectsWeek } from './own';
import type { BidLevel } from './state';
import { answerBids, bidProblems, joinPeople, openFilms, pickUp, slateCovers, soldFilm } from './market';
import { deliverCommissions, developmentUsed, learnFocus, orderCommission, submissionsSetting, type CommissionRequest } from './scripts';
import {
  contingencyFor, incidentChoices, incidentsEnabled, lateIncident, postEnabled, productionEffect, resolveIncident, rollIncidents,
  prepTrouble, rollPostEvents, screeningGap, type Incident, type IncidentFilm,
} from './incidents';
import { knownRange, reveal } from '../sim/discovery';
import { rivalFor, trackingFor, weekendChart } from './paper';
import { applyCampaignChange, campaignWeek, castingReaction, hypeMeter, leakTalk, newCampaign, type CampaignChange } from './campaign';
import { hypeEnabled } from '../sim/hype';
import { generateTalent, withTalent } from '../world/talent';
import { peopleRecordNews, withFees } from './peopleNews';
import { historyFilms, recordValue, standingRecord, yearsBetween } from '../world/records';
import { boardEnabled, boardWeek, openBoardYear, type BoardStep } from './board';
import { newBoard } from '../sim/board';
import { whatIfContext } from '../world/whatif';
import { driftRivals } from './drift';
import { applyScenarios, decisionLine, logDecisions, playedDifferently } from './whatif';
import { compactGossip, copyGossip, driftReliability, gossipEnabled, leakRumor, makeRumors, newGossip, settleRumors, type RumorContext } from './gossip';

/** A running game: the play section and the world section of a save. */
export interface Game {
  play: PlaySave;
  world: SaveWorld;
}

export const emptyGameWorld = (): SaveWorld => ({ people: { actors: [], directors: [] }, films: [], awards: [], chronicle: { weekly: [], years: [] } });

export const studioPack = (id: string) => id.split(':')[0]!;

const contexts = new WeakMap<SimContext, WeakMap<object, SimContext>>();
/**
 * The engine context for a game: pack content plus the people who entered the business during it.
 * Every weekly-game function expects this as its `base`. Cached, so calling it every week is cheap.
 */
export function gameContext(packBase: SimContext, world: SaveWorld): SimContext {
  packBase = whatIfContext(packBase, world.whatIf);
  if (!world.people.actors.length && !world.people.directors.length) return packBase;
  let byPeople = contexts.get(packBase);
  if (!byPeople) contexts.set(packBase, (byPeople = new WeakMap()));
  let ctx = byPeople.get(world.people);
  if (!ctx) byPeople.set(world.people, (ctx = withTalent(packBase, world.people as { actors: Actor[]; directors: Director[] })));
  return ctx;
}

// ─── Stages ─────────────────────────────────────────────────────────────────

export type Stage = 'pre-production' | 'shooting' | 'post-production' | 'ready' | 'campaign' | 'in release';

export function stageOf(ctx: SimContext, p: Production, now: GameDate): Stage {
  const n = absWeek(now);
  const r = absWeek(p.release);
  const sc = p.schedule;
  if (p.result || n >= r) return 'in release';
  if (n < sc.shootStart) return 'pre-production';
  if (n < sc.wrap) return 'shooting';
  if (n < sc.ready) return 'post-production';
  return n >= r - ctx.cfg.studioSim.marketingWeeksBefore ? 'campaign' : 'ready';
}

/** How far along the current stage is, 0–1, for progress bars. */
export function stageProgress(ctx: SimContext, p: Production, now: GameDate): number {
  const n = absWeek(now);
  const g = absWeek(p.greenlit);
  const r = absWeek(p.release);
  const sc = p.schedule;
  const camp = r - ctx.cfg.studioSim.marketingWeeksBefore;
  const span = (a: number, b: number) => clamp((n - a) / Math.max(1, b - a), 0, 1);
  switch (stageOf(ctx, p, now)) {
    case 'pre-production': return span(g, sc.shootStart);
    case 'shooting': return span(sc.shootStart, sc.wrap);
    case 'post-production': return span(sc.wrap, sc.ready);
    case 'ready': return span(sc.ready, camp);
    case 'campaign': return span(Math.max(camp, sc.ready), r);
    default: return p.result ? clamp((n - r) / Math.max(1, runWeeks(ctx, p.result)), 0, 1) : 0;
  }
}

/** Weeks of grosses shown before final results. */
export const runWeeks = (ctx: SimContext, r: Pick<FilmResult, 'boxOffice'>) => Math.min(ctx.cfg.pipeline.maxRunWeeks, r.boxOffice.weekly.length);

// ─── Availability ───────────────────────────────────────────────────────────

/**
 * Rival films whose shoots start this week hire their cast and director. Each rival keeps roughly
 * rivalCasting.*BusyShare of the active pool busy, preferring people whose draw suits the film.
 */
export function castRivals(ctx: SimContext, play: PlaySave, now: number): Booking[] {
  const s = ctx.cfg.studioSim;
  const rc = ctx.cfg.rivalCasting;
  const rel = fromAbsWeek(now + s.leadTimeWeeks);
  const films = rivalSlate(ctx, play, rel.year).filter((f) => f.record.week === rel.week);
  if (!films.length) return [];
  const rng = new Rng(`${play.saveSeed}:cast:${now}`);
  const from = now;
  const to = now + s.personBusyWeeks;
  const date = fromAbsWeek(now);
  const out: Booking[] = [];
  const c = ctx.cfg.casting;
  let film0 = '';
  // Bookings by person: this runs for every free actor and every part.
  const byPerson = new Map<string, Booking[]>();
  const index = (b: Booking) => { const l = byPerson.get(b.personId); if (l) l.push(b); else byPerson.set(b.personId, [b]); };
  for (const b of play.bookings) if (b.to > from) index(b);
  const book = (b: Booking) => { out.push(b); index(b); };
  // Only this week's hires and the save's bookings count; nobody plays two parts in one film.
  const taken = (id: string, role: Booking['role'], until = to) =>
    byPerson.has(id) && (byPerson.get(id)!.some((b) => b.filmId === film0) || !!roleClash(ctx, { ...play, bookings: byPerson.get(id)! }, id, from, until, role, draw.get(id)));
  // The share gate decides how many principals rivals hire, so it counts what it counted before full casts: their
  // principals, and our people except the smaller parts of a big cast. The rest of a full cast doesn't use it up.
  const counts = (b: Booking) => !b.extra && (!c.ensembles || b.studioId !== play.studioId || b.role === 'director' || b.role === 'lead' || b.role === 'voice' || (draw.get(b.personId) ?? 100) >= c.starDraw);
  const busyNow = (id: string) => !!byPerson.get(id)?.some((b) => b.from <= now && b.to > now && counts(b));

  const actors = Object.values(ctx.db.actors).filter((a) => isWorking(ctx.cfg, a, rel.year));
  const directors = Object.values(ctx.db.directors).filter((d) => isWorking(ctx.cfg, d, rel.year, 0));
  const draw = new Map(actors.map((a) => [a.id, personStatsAt(ctx.cfg, a, date, ctx.statChanges).stats.draw ?? 40]));

  const hire = <P extends Actor | Director>(pool: P[], share: number, weight: (p: P) => number, film: (typeof films)[number], role: Booking['role'], always = false) => {
    if (!pool.length) return;
    const want = share * pool.length;
    const busy = pool.filter((p) => busyNow(p.id)).length;
    if (!always && !rng.chance(clamp((2 * (want - busy)) / Math.max(1, want), 0, 1))) return;
    const free = pool.filter((p) => !taken(p.id, role));
    if (!free.length) return;
    const pick = rng.weighted(free, weight);
    book({ personId: pick.id, from, to, filmId: film.record.id, title: film.record.title, studioId: film.record.studioId, role });
  };

  for (const film of films) {
    film0 = film.record.id;
    const planned = play.planned ? ctx.db.planned_films[film0] : undefined;
    if (planned) {
      // The film's own people, whatever other rivals have them doing. Someone who is working for you has to be replaced.
      const r3 = new Rng(`${play.saveSeed}:castplanned:${film0}`);
      for (const credit of planned.credits) {
        const role = credit.role;
        const person = credit.personId ? (role === 'director' ? ctx.db.directors[credit.personId] : ctx.db.actors[credit.personId]) : undefined;
        // Somebody who died after the cameras stopped is still in the film.
        if (!person || (!isWorking(ctx.cfg, person, rel.year, role === 'director' ? 0 : undefined) && !finishedBefore(person, absWeek(rel)))) continue;
        const until = Math.min(to, shortBooking(ctx, role, now) ?? to);
        const yours = play.bookings.filter((b) => b.personId === person.id && b.studioId === play.studioId);
        let id = person.id;
        if (roleClash(ctx, { ...play, bookings: yours }, id, from, until, role, draw.get(id))) {
          if (role !== 'lead' && role !== 'voice' && role !== 'director') continue;
          const pool: (Actor | Director)[] = role === 'director' ? directors : actors;
          const free = pool.filter((p) => !taken(p.id, role));
          if (!free.length) continue;
          const want = draw.get(id) ?? 50;
          id = r3.weighted(free, (p) => (role === 'director' ? 1 : Math.exp(-((((draw.get(p.id) ?? 40) - want) / rc.drawSpread) ** 2)) + 1e-6)).id;
        }
        if (!out.some((b) => b.filmId === film0 && b.personId === id)) book({ personId: id, from, to: until, filmId: film0, title: film.record.title, studioId: film.record.studioId, role });
      }
      continue;
    }
    const target = clamp(50 + rc.drawSpread * Math.log2(Math.max(film.strength, 0.05)), 15, 95);
    const suits = (a: Actor, t: number) => {
      const d = draw.get(a.id)!;
      const genre = a.genres[film.record.genre] ?? 0;
      return Math.exp(-(((d - t) / rc.drawSpread) ** 2)) * (0.5 + d / 100) * Math.max(0.2, 1 + genre / 50) + 1e-6;
    };
    // Their own studio has first call on people it has signed.
    const own = play.rivalDeals?.length ? (id: string) => (rivalDeal(play, id)?.studioId === film.record.studioId ? ctx.cfg.contracts.rivals.ownPull : 1) : () => 1;
    // A film made to be admired looks for the right people first. Rivals' share of people at work stays what it was: others hire fewer.
    const admired = !!film.prestige && ctx.cfg.boxOffice.rivalPrestige.people;
    const actsWell = (a: Actor) => Math.exp((castFit(ctx, a, ctx.db.genres[film.record.genre]!, { shootDate: date }) - 60) / 8);
    hire(actors, rc.actorBusyShare, (a) => (admired ? actsWell(a) : suits(a, target)) * own(a.id), film, 'lead', admired);
    if (rng.chance(rc.supportingChance)) hire(actors, rc.actorBusyShare, (a) => suits(a, target - 10), film, 'supporting');
    if (c.rivalCasts) {
      // The rest of a full cast, from people who aren't stars, in its own stream so the leads above are hired as before.
      const r2 = new Rng(`${play.saveSeed}:castfull:${film.record.id}`);
      const g0 = ctx.db.genres[film.record.genre]!;
      const shape = castShape(ctx, film.record.genre, impliedScope(film.record.budget, budgetNeeded(ctx, g0, 1, film.record.year)), r2);
      const got = out.filter((b) => b.filmId === film.record.id && b.role === 'supporting').length;
      const rest = shape.slice(1).filter((x) => x !== 'voice');
      for (let k = 0; k < got; k++) rest.splice(rest.indexOf('supporting'), 1);
      const people = actors.filter((a) => draw.get(a.id)! < c.starDraw);
      for (const role of rest) {
        const until = Math.min(to, shortBooking(ctx, role, now) ?? to);
        const free = people.filter((a) => !taken(a.id, role, until));
        if (!free.length) continue;
        const pick = r2.weighted(free, (a) => suits(a, target - (role === 'co_lead' ? 10 : 20)));
        book({ personId: pick.id, from, to: until, filmId: film.record.id, title: film.record.title, studioId: film.record.studioId, role, extra: true });
      }
    }
    hire(directors, rc.directorBusyShare, (d) => {
      const s = personStatsAt(ctx.cfg, d, date, ctx.statChanges).stats;
      return admired ? Math.exp((((s.vision ?? 50) + (s.craft ?? 50)) / 2 + (d.genres[film.record.genre] ?? 0) / 2 - 60) / 8) : (0.5 + (s.craft ?? 50) / 100) * (rc.directorGenre ? Math.exp((d.genres[film.record.genre] ?? 0) / 12) : 1);
    }, film, 'director', admired);
  }
  return out;
}

// ─── Starting a game ────────────────────────────────────────────────────────

const ledgerYear = (play: PlaySave, year: number): LedgerYear => {
  let y = play.ledger.find((l) => l.year === year);
  if (!y) {
    y = { year, spent: 0, marketing: 0, overhead: 0, theatrical: 0, ancillary: 0 };
    play.ledger.push(y);
    play.ledger.sort((a, b) => a.year - b.year);
  }
  return y;
};

export const ledgerProfit = (l: LedgerYear) => l.theatrical + l.ancillary - l.spent - l.marketing - l.overhead - (l.interest ?? 0) + (l.tvIn ?? 0) - (l.tvOut ?? 0);

/**
 * Board memos take ids from their own range so they never shift the shared counter that also names
 * productions (and so seeds each film): the board is information only.
 */
const BOARD_IDS = 1_000_000_000;
/** Agents' letters likewise; the newest AGENT_MEMOS are kept beside the rest of the tray. */
const AGENT_IDS = 2_000_000_000;
const AGENT_MEMOS = 12;
/** Rights memos too. */
const RIGHTS_IDS = 1_500_000_000;
function boardInbox(play: PlaySave, date: GameDate, title: string, body: string, attention: boolean, strike?: boolean): InboxItem {
  const base = BOARD_IDS + absWeek(date) * 10;
  let id = base;
  while (play.inbox.some((i) => i.id === id)) id++;
  const item: InboxItem = { id, date, kind: 'board', title, body, attention, ...(strike ? { boardStrike: true } : {}) };
  play.inbox.push(item);
  return item;
}

function inbox(play: PlaySave, date: GameDate, kind: InboxKind, title: string, body: string, attention: boolean, filmId?: string): InboxItem {
  const item: InboxItem = { id: play.nextId++, date, kind, title, body, attention, ...(filmId ? { filmId } : {}) };
  play.inbox.push(item);
  return item;
}

/**
 * A new game: the studio, a desk of scripts, rivals already shooting, and a welcome memo.
 * For a start after 1985, pass the world built by createWorldBuilder (engine/play/worldBuild.ts).
 */
export function startGame(
  packBase: SimContext, studioId: string, startYear: number, saveSeed: string,
  past: { world: SaveWorld; statChanges: StatChange[] } = { world: emptyGameWorld(), statChanges: [] },
  opts: { submissions?: Submissions; difficulty?: Difficulty; scenarios?: readonly string[]; history?: WorldHistory; characterRights?: 'on' | 'off'; publicDomain?: 'follow' | 'freeze'; player?: Omit<PlayerCharacter, 'since' | 'succeeded'> } = {},
): Game {
  let world = past.world;
  const decided = applyScenarios(packBase, opts.scenarios ?? [], startYear, saveSeed);
  if (decided) world = { ...world, whatIf: decided.whatIf };
  // Rivals' own changes of mind, in games that use the planned films.
  const canDrift = packBase.cfg.boxOffice.plannedFilms?.enabled && packBase.cfg.boxOffice.plannedFilms.drift.enabled;
  const drift = canDrift ? driftRivals(whatIfContext(packBase, world.whatIf), opts.history ?? 'realistic', studioId, startYear, saveSeed, new Set(Object.keys(world.whatIf?.planned ?? {}))) : undefined;
  if (drift?.log.length) world = { ...world, whatIf: { scenarios: world.whatIf?.scenarios ?? [], films: world.whatIf?.films ?? {}, planned: { ...world.whatIf?.planned, ...drift.planned } } };
  const base = gameContext(packBase, world);
  let play = newPlaySave(base, studioId, startYear, saveSeed);
  play.statChanges = [...past.statChanges, ...(decided?.fame ?? [])];
  if (opts.player) {
    const head = headOf(base.db, studioId, startYear)?.person;
    play.player = { ...opts.player, since: play.date, ...(head && head.id !== opts.player.personId ? { succeeded: anyName(base.db, undefined, head.id) } : {}) };
  }
  if (decided) play.decisions = decided.log;
  if (decided?.owners) play.owners = decided.owners;
  if (drift) logDecisions(play, drift.log.map((d) => ({ ...d, by: 'rival' as const })));
  if (opts.submissions || opts.difficulty) play.settings = { ...(opts.submissions ? { submissions: opts.submissions } : {}), ...(opts.difficulty ? { difficulty: opts.difficulty } : {}) };
  if (opts.publicDomain === 'freeze') play.settings = { ...play.settings, publicDomain: 'freeze' };
  if (opts.characterRights === 'off') play.settings = { ...play.settings, characterRights: 'off' };
  if (canDrift) play.settings = { ...play.settings, history: opts.history ?? 'realistic' };
  if (opts.difficulty && opts.difficulty.cash !== 1) play.cash = Math.round(play.cash * opts.difficulty.cash);
  let ctx = playContext(base, play);
  // Your own planned films: the people who come with them join first, so everyone else sees them.
  if (play.planned) {
    const extra = attachedPeople(ctx, play);
    if (extra.actors.length || extra.directors.length) world = { ...world, people: { actors: [...world.people.actors, ...extra.actors], directors: [...world.people.directors, ...extra.directors] } };
    ctx = playContext(gameContext(packBase, world), play);
  }
  const offered = submissionsSetting(ctx, play) === 'off' || slateCovers(ctx, play) ? { offers: [], save: play } : offerPitches(ctx, play);
  play = { ...offered.save, desk: { offers: offered.offers, arrived: play.date } };
  if (play.planned) {
    const kept = inheritedFilms(ctx, play);
    const sold = madeAlready(ctx, play).filter((f) => !kept.some((x) => x.project.planId === f.id)).flatMap((f) => soldFilm(ctx, play, f) ?? []);
    if (sold.length) play.moved = sold;
    for (const x of kept) inherit(ctx, play, x);
    play.projects = firstProjects(ctx, play);
  }
  // Your studio's shows already on the air. The cast of a season still running is busy with it.
  if (rivalTvOn(ctx) && ctx.cfg.tv.rivals.renewals) play.rivalRenewals = 0;
  const tv = inheritShows(ctx, play);
  if (tv) {
    play.tv = tv;
    const now = absWeek(play.date);
    for (const s of tv.shows) if (s.state !== 'waiting') s.regulars.forEach((personId, i) => play.bookings.push({ personId, from: now, to: Math.max(now, s.seasons[0]!.start) + s.seasons[0]!.order - s.seasons[0]!.level.length + 2, filmId: s.id, title: s.title, studioId, role: i ? 'supporting' : 'lead' }));
  }
  rivalSignings(ctx, play, world);
  // Rival shoots that started before day one are already under way.
  const now = absWeek(play.date);
  for (let w = now - ctx.cfg.studioSim.personBusyWeeks; w <= now; w++) play.bookings.push(...castRivals(ctx, play, w));
  // The start year's releases up to day one go into the history book, so the first chart matches it.
  const early = rivalSlate(ctx, play, startYear).filter((f) => f.record.week <= play.date.week).map((f) => f.record);
  if (early.length) world = { ...world, films: [...world.films, ...(early as SaveWorld['films'])] };
  const studio = ctx.db.studios[studioId]!;
  const best = [...offered.offers].sort(byGrade)[0];
  inbox(play, play.date, 'welcome', `Welcome to ${studio.name}`, !offered.offers.length ? `The keys to the lot are yours, with ${moneyText(play.cash)} in the bank and a board that expects results by the end of ${startYear}.` : freshHeadline(ctx.db, new Rng(`${saveSeed}:welcome`), 'memo_welcome', {
    studio: studio.name, year: startYear, cash: moneyText(play.cash), count: offered.offers.length,
    best: best?.pitch.script.title ?? 'nothing yet', grade: best?.pitch.coverage ?? '—',
  }, new Set()), false);
  if (decided) inbox(play, play.date, 'welcome', 'The world as it stands', `${decided.whatIf.scenarios.map((x) => x.name).join('. ')}. ${decided.log.map((d) => decisionLine(d)).join(' ')}`, false);
  if (play.slate.length || play.projects?.length) {
    const made = play.slate.map((p) => p.pitch.script.title);
    const next = (play.projects ?? []).map((p) => p.pitch.script.title);
    const paidForMade = play.ledger.reduce((s, l) => s + l.spent, 0);
    inbox(play, play.date, 'scripts', 'The slate you inherit', [
      made.length ? `${made.length === 1 ? 'One film is' : `${made.length} films are`} already made: ${listTitles(made)}. We paid what was still owed on ${made.length === 1 ? 'it' : 'them'}, ${moneyText(paidForMade)}. You can move them, change their campaigns or shelve them.` : '',
      play.moved?.length ? `The studio couldn't carry everything it had made, so ${listTitles(play.moved.map((m) => ctx.db.planned_films[m.planId]!.title))} went to other studios.` : '',
      next.length ? `Next in line, with people attached: ${listTitles(next)}. Greenlight them as they are, change them, or pass.` : '',
    ].filter(Boolean).join(' '), false);
  }
  // The board's first goals: for the start year if it is early enough, else from next January.
  if (boardEnabled(ctx)) {
    play.board = { ...newBoard(ctx, startYear), cushion: { cash: play.cash, year: startYear } };
    if (play.date.week <= 26) {
      const step: BoardStep = { memos: [] };
      openBoardYear(ctx, play, play.board, play.date, step);
      for (const m of step.memos) boardInbox(play, play.date, m.title, m.body, m.attention, m.strike);
    } else play.board.year = startYear;
  }
  if (play.player) world = { ...world, chronicle: { ...world.chronicle, weekly: [...world.chronicle.weekly, { date: play.date, kind: 'headline', text: appointed(ctx, play) }] } };
  return { play, world };
}

/** Who plays whom in a rival's planned film. Whoever got the lead plays the lead's character, whether or not they were the plan. */
function plannedParts(plan: PlannedFilm | undefined, credits: FilmRecord['credits']): FilmRecord['credits'] {
  if (!plan?.credits.some((c) => c.characterId)) return credits;
  const lead = (r: string) => r === 'lead' || r === 'voice', first = plan.credits.find((c) => lead(c.role));
  const by = new Map(plan.credits.flatMap((c) => (c.personId && c.characterId ? [[c.personId, c.characterId] as const] : [])));
  const taken = new Set(credits.flatMap((c) => by.get(c.personId) ?? []));
  let open = first?.characterId && !taken.has(first.characterId) ? first.characterId : undefined;
  return credits.map((c) => {
    let characterId = by.get(c.personId);
    if (!characterId && open && lead(c.role)) { characterId = open; open = undefined; }
    return characterId ? { ...c, characterId } : c;
  });
}

// ─── Greenlight ─────────────────────────────────────────────────────────────

export interface GreenlightCosts {
  script: number;
  /** The script was bought earlier (held in development), so it isn't due again. */
  scriptPaid: boolean;
  production: number;
  fees: number;
  marketing: number;
  /** What a partner pays in, and who it is. */
  partner: number;
  partnerIs?: FilmPartner;
  /** What the choices before the shoot add. */
  prep: number;
  /** Paid now: script, production budget and fees. */
  upfront: number;
  total: number;
}

export function greenlightCosts(ctx: SimContext, play: PlaySave, c: Pick<FilmChoices, 'pitch' | 'directorId' | 'cast' | 'budget' | 'marketing' | 'prep' | 'partner'>): GreenlightCosts {
  const held: { price: number; director?: { id: string; fee: number } } | undefined = heldScript(play, c.pitch.script.id) ?? play.projects?.find((p) => p.paid && p.pitch.script.id === c.pitch.script.id);
  const script = held ? held.price : scriptPrice(ctx, c.pitch.script, c.pitch.coverage, play.date.year);
  const d = ctx.db.directors[c.directorId];
  // A script developed with a director comes with their fee locked when it was ordered.
  const dFee = held?.director?.id === c.directorId ? held.director.fee : d ? directorFee(ctx, d, play.date) : 0;
  const roles = c.cast.map((x) => x.role);
  const fees = Math.round(c.cast.reduce((s, x) => s + actorFee(ctx, ctx.db.actors[x.personId]!, x.role, play.date, feeScaleOf(ctx, ctx.db.actors[x.personId], x.role, roles, play.date)), 0) + dFee);
  const production = Math.round(c.budget);
  const prep = prepCost(ctx, c.prep, production, fees);
  const co = coProducer(ctx, play, c.cast);
  const partnerIs: FilmPartner | undefined = co ? { ...co, paid: Math.round(co.share * (script + production + prep + fees + c.marketing)), co: true } : cofinanceOn(ctx) ? c.partner : undefined;
  const partner = partnerIs?.paid ?? 0;
  const dueScript = held ? 0 : script;
  const advance = ctx.deals ? advanceFor(play, [c.directorId, ...c.cast.map((x) => x.personId)]) : 0;
  return { script, scriptPaid: !!held, production, fees, marketing: c.marketing, prep, partner, ...(partnerIs ? { partnerIs } : {}), upfront: dueScript + production + prep + fees - advance - partner, total: script + production + prep + fees + c.marketing - partner };
}

/** The earliest week this film could open if greenlit today: the week its post-production ends. */
export const earliestRelease = (ctx: SimContext, play: PlaySave, script: Pick<Script, 'genre' | 'scope' | 'length'>, prep?: Prep) =>
  fromAbsWeek(scheduleFor(ctx, script, absWeek(play.date), prep).ready);

/** How long each person on a film greenlit today is booked: actors to wrap (at least personBusyWeeks), the director to the end of post. */
export function bookingSpans(ctx: SimContext, play: PlaySave, script: Pick<Script, 'genre' | 'scope' | 'length'>, prep?: Prep): { actors: [number, number]; director: [number, number] } {
  const now = absWeek(play.date);
  const sc = scheduleFor(ctx, script, now, prep);
  return { actors: [now, actorsFreeAt(ctx, sc, now)], director: [now, sc.ready] };
}

/** Is this script held in development (already paid for)? */
export const heldScript = (play: PlaySave, scriptId: string) => play.development.find((h) => h.pitch.script.id === scriptId);

/** Reasons the film can't be greenlit as planned (empty = it can). */
export function greenlightProblems(base: SimContext, play: PlaySave, c: FilmChoices): string[] {
  const ctx = playContext(base, play);
  const out: string[] = [];
  const costs = greenlightCosts(ctx, play, c);
  const plan = c.pitch.script.planId;
  if (sourOn(play, c.directorId)) out.push(`${personName(ctx, c.directorId)} won’t work with us yet: we took their last film away.`);
  if (plan && !play.projects?.some((x) => x.planId === plan)) out.push('That project is no longer yours to make.');
  if (heldScript(play, c.pitch.script.id)?.work) out.push('The script is still being worked on.');
  if (c.partner && cofinanceOn(ctx) && !costs.partnerIs?.co) {
    const p = c.partner;
    if (!partnerOffers(ctx, play, c, costs.total + costs.partner, rightsCut(ctx, play, c.cast)).some((o) => o.studioId === p.studioId && o.share === p.share && o.paid === p.paid)) out.push(`${ctx.db.studios[p.studioId]?.name ?? 'The partner'}’s terms have changed.`);
  }
  if (costs.upfront > play.cash) out.push(`Not enough cash: ${moneyText(costs.upfront)} is due now and you have ${moneyText(play.cash)}.`);
  if (absWeek(c.release) < absWeek(earliestRelease(ctx, play, c.pitch.script, c.prep))) out.push('That release date is too soon to finish the film.');
  const studio = ctx.db.studios[play.studioId];
  if (play.over) out.push('The game is over.');
  if (filmsInProgress(play.slate) >= filmCap(ctx, studio)) out.push(`The studio already has ${filmCap(ctx, studio)} films between greenlight and release, its limit; one must open first.`);
  if (!ctx.db.directors[c.directorId]) out.push('No director.');
  if (!c.cast.length) out.push('No cast.');
  out.push(...characterProblems(ctx, play, c.cast), ...loanProblems(ctx, play, c.cast), ...deadProblems(ctx, play, c.cast, c.story).map((x) => x.text));
  const spans = bookingSpans(ctx, play, c.pitch.script, c.prep);
  const mine = ownView(play);
  const people = [c.directorId, ...c.cast.map((x) => x.personId)];
  if (new Set(people).size !== people.length) out.push('Someone is booked twice.');
  for (const id of people) {
    if (id === play.player?.personId) { out.push('You run the studio now: you can’t hire yourself.'); continue; }
    const tied = (ctx.db.actors[id] ?? ctx.db.directors[id])?.attachedTo;
    if (tied && !(plan && tied.includes(plan))) { out.push(`${personName(ctx, id)} only comes with another film.`); continue; }
    const [from, to] = id === c.directorId ? spans.director : spans.actors;
    const role = c.cast.find((x) => x.personId === id)?.role;
    const b = id === c.directorId || !role ? bookingClash(mine, id, from, to) : roleClash(ctx, mine, id, from, bookedUntil(ctx, role, from, to), role);
    if (!b) continue;
    const p = ctx.db.actors[id] ?? ctx.db.directors[id];
    out.push(`${p ? `${p.name.first} ${p.name.last}` : id} is busy on ‘${b.title}’.`);
  }
  return out;
}

/** Commit to a film: pay the upfront costs, book the people, schedule the campaign. */
export function greenlight(base: SimContext, game: Game, c: FilmChoices): { game: Game; production: Production } {
  const problems = greenlightProblems(base, game.play, c);
  if (problems.length) throw new Error(problems.join(' '));
  const ctx = playContext(base, game.play);
  const play: PlaySave = { ...game.play, slate: [...game.play.slate], bookings: [...game.play.bookings], flows: [...game.play.flows], ledger: game.play.ledger.map((l) => ({ ...l })) };
  const costs = greenlightCosts(ctx, play, c);
  const production = setUp(ctx, play, c, costs, play.date);
  const fans = fansOnCast(ctx, play, game.world, c.pitch.script, c.cast);
  if (fans) production.fans = fans;
  const fanCast = fanCastOf(ctx, game.play, game.world, c.pitch.script, c.cast);
  if (fanCast) production.fanCast = fanCast;
  if (ctx.deals || ctx.loans) useDeals(ctx, play, production);
  useGrants(ctx, play, production);
  if (ctx.cfg.characters.pull.enabled) play.slate = knownSlate(ctx, play, game.world);
  play.slate = versionSlate(ctx, play, game.world);
  play.development = play.development.filter((h) => h.pitch.script.id !== c.pitch.script.id);
  if (play.projects) play.projects = play.projects.filter((x) => x.planId !== c.pitch.script.planId);
  const learned = learnFocus(ctx, play, c.pitch.script.genre);
  if (learned) play.focusLearned = learned;
  if (heldScript(game.play, c.pitch.script.id)?.about?.kind === 'reboot') production.homework = 'alone';
  logDecisions(play, playedDifferently(ctx, c, play.date));
  // The script leaves the desk.
  play.desk = { ...play.desk, offers: play.desk.offers.filter((o) => o.pitch.script.id !== c.pitch.script.id) };
  agentsAtGreenlight(play, [c.directorId, ...c.cast.map((x) => x.personId)]);
  return { game: { ...game, play }, production };
}

/** A film made before the game began: it goes on the slate as if greenlit back then, and what is still owed on it is paid now. */
function inherit(ctx: SimContext, play: PlaySave, x: { project: StudioProject; release: number; greenlit: number }): void {
  const p = x.project;
  const genre = ctx.db.genres[p.pitch.script.genre]!;
  const release = fromAbsWeek(x.release);
  const c: FilmChoices = {
    pitch: p.pitch, directorId: p.directorId!, cast: p.cast, budget: p.budgetNeeded, beatIds: [], release,
    marketing: suggestedMarketing(ctx, genre, p.pitch.script.scope, release.year),
  };
  const now = absWeek(play.date);
  const film = setUp(ctx, play, c, greenlightCosts(ctx, play, c), fromAbsWeek(x.greenlit));
  // The film keeps its full cost, so its profit and its people's careers read true; the old regime paid its share.
  const paid = Math.round((film.costs.script + film.costs.production + film.costs.fees) * (1 - ctx.cfg.boxOffice.plannedFilms!.own.madeShare));
  play.cash += paid;
  ledgerYear(play, play.date.year).spent -= paid;
  // Whatever went wrong before today is in the budget already.
  if (film.incidents) film.incidents = film.incidents.filter((i) => i.week > now);
  if (film.contingency && film.schedule.ready <= now) film.contingency = { held: film.contingency.held, used: film.contingency.held, refunded: 0 };
}

/** Put a film on the slate: its problems rolled, its people booked, its costs paid and its campaign scheduled. Changes `play`. */
function setUp(ctx: SimContext, play: PlaySave, c: FilmChoices, costs: GreenlightCosts, greenlit: GameDate): Production {
  const id = `p${play.nextId++}`;
  const production: Production = {
    id, pitch: c.pitch, directorId: c.directorId, cast: c.cast, budget: costs.production, beatIds: c.beatIds, ...(c.story ? { story: c.story } : {}), ...(c.content ? { content: c.content } : {}), marketing: c.marketing,
    greenlit, release: c.release, schedule: scheduleFor(ctx, c.pitch.script, absWeek(greenlit), c.prep),
    costs: { script: costs.script, production: costs.production + costs.prep, fees: costs.fees, marketing: costs.marketing },
    ...(costs.partnerIs ? { partner: costs.partnerIs } : {}),
    ...(c.prep && prepOn(ctx) ? { prep: c.prep, prepCost: costs.prep } : {}),
  };
  if (incidentsEnabled(ctx)) {
    const plan: FilmPlan = { script: c.pitch.script, studioId: play.studioId, directorId: c.directorId, cast: c.cast, budget: production.budget, shootDate: play.date };
    production.incidents = rollIncidents(ctx, plan, production.schedule, new Rng(`${play.saveSeed}:incidents:${id}`), `${play.saveSeed}.${id}`);
    production.contingency = { held: contingencyFor(ctx, production.budget), used: 0 };
    production.log = [];
  }
  if (postEnabled(ctx)) {
    // Step 3: delays and the test screening, in their own stream so the shoot's problems roll as before.
    const plan: FilmPlan = { script: c.pitch.script, studioId: play.studioId, directorId: c.directorId, cast: c.cast, budget: production.budget, shootDate: play.date };
    const post = rollPostEvents(ctx, plan, production.schedule, new Rng(`${play.saveSeed}:post:${id}`), `${play.saveSeed}.${id}`);
    production.incidents = [...(production.incidents ?? []), ...post].sort((a, b) => a.week - b.week);
    production.contingency ??= { held: 0, used: 0 };
    production.log ??= [];
  }
  if (production.prep && production.incidents) {
    production.incidents = [...production.incidents, ...prepTrouble(ctx, production, new Rng(`${play.saveSeed}:prep:${id}`), `${play.saveSeed}.${id}`)].sort((a, b) => a.week - b.week);
  }
  if (hypeEnabled(ctx)) {
    production.campaign = newCampaign(c.trailer);
    const fans = castingReaction(ctx, { script: c.pitch.script, studioId: play.studioId, directorId: c.directorId, cast: c.cast, budget: production.budget, shootDate: play.date });
    if (fans.personId) {
      const who = personName(ctx, fans.personId);
      production.campaign.lines.push({ week: absWeek(play.date), kind: 'casting', points: fans.points, text: {
        love: `Fans love the idea of ${who}.`, warm: `${who}'s casting went down well enough.`, cool: `Fans aren't sure about ${who}.`, backlash: `Fans are up in arms about ${who}.`,
      }[fans.mood] });
    }
    production.campaign.history.push(hypeMeter(ctx, play, production));
  }
  play.slate.push(production);
  const now = absWeek(play.date);
  const s = ctx.cfg.studioSim;
  const sc = production.schedule;
  // Actors are needed through the shoot (and at least personBusyWeeks); the director stays through post.
  play.bookings.push({ personId: c.directorId, role: 'director', from: now, to: sc.ready, filmId: id, title: c.pitch.script.title, studioId: play.studioId });
  const actorsFree = actorsFreeAt(ctx, sc, now);
  for (const x of c.cast) play.bookings.push({ personId: x.personId, role: x.role, from: now, to: bookedUntil(ctx, x.role, now, actorsFree), filmId: id, title: c.pitch.script.title, studioId: play.studioId });
  play.cash -= costs.upfront;
  ledgerYear(play, play.date.year).spent += costs.upfront;
  const r = absWeek(c.release);
  play.flows.push({ week: Math.max(now + 1, r - s.marketingWeeksBefore), amount: -c.marketing, kind: 'marketing', filmId: id });
  return production;
}

/** Another studio may take a film we let go. Changes `play`; returns what to tell the player. */
function letGo(ctx: SimContext, play: PlaySave, planId: string): string {
  const m = pickUp(ctx, play, planId);
  if (!m) return 'Nobody else wants it, so it won\'t be made.';
  play.moved = [...(play.moved ?? []), m];
  return `${ctx.db.studios[m.studioId]!.name} ${play.taken?.includes(planId) || ctx.db.planned_films[planId]!.studioId === m.studioId ? 'will make it without us' : 'has picked it up'}, for ${monthOf(m)}.`;
}

/** The log's line for a film we let go, with whoever makes it now. */
const passed = (ctx: SimContext, play: PlaySave, planId: string, title: string): Decision => {
  const to = play.moved?.find((m) => m.planId === planId)?.studioId;
  return { week: absWeek(play.date), by: 'you', do: 'pass', filmId: planId, title, ...(to ? { now: ctx.db.studios[to]?.shortName ?? ctx.db.studios[to]?.name } : {}) };
};

/** Pass on one of the studio's own projects. A rival may make it instead. */
export function passProject(base: SimContext, game: Game, planId: string): Game {
  const p = game.play.projects?.find((x) => x.planId === planId);
  if (!p) return game;
  const play: PlaySave = { ...game.play, projects: game.play.projects!.filter((x) => x !== p), inbox: [...game.play.inbox] };
  inbox(play, play.date, 'scripts', `We pass on ‘${p.pitch.script.title}’`, letGo(playContext(base, play), play, planId), false);
  logDecisions(play, [passed(base, play, planId, p.pitch.script.title)]);
  return { ...game, play };
}

/** Offer for a rival's film that is open to bids. The answer comes next week; a new offer replaces the last. */
export function bidFor(base: SimContext, game: Game, planId: string, level: BidLevel): Game {
  const ctx = playContext(base, game.play);
  const problems = bidProblems(ctx, game.play, planId, level);
  if (problems.length) throw new Error(problems.join(' '));
  const film = openFilms(ctx, game.play).find((x) => x.film.id === planId)!;
  const bid = { planId, level, price: film.prices[level], week: absWeek(game.play.date) };
  return { ...game, play: { ...game.play, bids: [...(game.play.bids ?? []).filter((b) => b.planId !== planId), bid] } };
}
export const withdrawBid = (game: Game, planId: string): Game => ({ ...game, play: { ...game.play, bids: (game.play.bids ?? []).filter((b) => b.planId !== planId) } });

/** Why a film can't be shelved (empty = it can). */
export function shelveProblems(play: PlaySave, filmId: string): string[] {
  const p = play.slate.find((x) => x.id === filmId);
  if (!p) return ['That film is not on the slate.'];
  return p.result ? ['It has already opened.'] : play.over ? ['The game is over.'] : [];
}

/**
 * Cancel a film before it opens. What has been spent is gone; unspent contingency and campaign money stay with the studio,
 * everyone is free again, and the production slot opens up.
 */
export function shelveFilm(base: SimContext, game: Game, filmId: string): Game {
  const problems = shelveProblems(game.play, filmId);
  if (problems.length) throw new Error(problems.join(' '));
  const src = game.play;
  const p = src.slate.find((x) => x.id === filmId)!;
  const now = absWeek(src.date);
  const back = p.contingency && p.contingency.refunded === undefined ? Math.max(0, p.contingency.held - p.contingency.used) : 0;
  const play: PlaySave = {
    ...src, cash: src.cash + back - (p.partner?.paid ?? 0), ledger: src.ledger.map((l) => ({ ...l })),
    slate: src.slate.filter((x) => x !== p),
    bookings: src.bookings.filter((b) => b.filmId !== filmId || b.to <= now),
    flows: src.flows.filter((f) => f.filmId !== filmId),
    inbox: src.inbox.map((m) => (m.filmId === filmId && m.attention ? { ...m, attention: false } : m)),
  };
  if (back || p.partner) ledgerYear(play, play.date.year).spent -= back - (p.partner?.paid ?? 0);
  if (p.pitch.script.planId) logDecisions(play, [{ week: now, by: 'you', do: 'cancel', filmId: p.pitch.script.planId, title: p.pitch.script.title }]);
  const lost = p.costs.script + p.costs.production + p.costs.fees - back;
  inbox(play, play.date, 'production', `‘${p.pitch.script.title}’ is shelved`, `We won't finish or release it. ${moneyText(lost)} already spent is gone${back ? `; ${moneyText(back)} of contingency comes back` : ''}${p.partner ? `, and ${playContext(base, play).db.studios[p.partner.studioId]?.name ?? 'our partner'} wants its ${moneyText(p.partner.paid)} back` : ''}. Everyone on it is free again.${p.pitch.script.planId && now < p.schedule.shootStart ? ` ${letGo(playContext(base, play), play, p.pitch.script.planId)}` : ''}`, false);
  return { ...game, play };
}

/** Replace someone on a film before it wraps: the money, the weeks, the news. */
export function replacePerson(base: SimContext, game: Game, filmId: string, oldId: string, newId: string): Game {
  const ctx = playContext(base, game.play);
  const old = game.play.slate.find((x) => x.id === filmId);
  if (!old) throw new Error('That film is not on the slate.');
  const q = replaceQuote(ctx, game.play, old, oldId, newId);
  if (q.problems.length) throw new Error(q.problems.join(' '));
  const now = absWeek(game.play.date);
  const p: Production = { ...old, incidents: [...(old.incidents ?? [])], log: [...(old.log ?? [])] };
  if (!old.incidents) delete p.incidents;
  const play: PlaySave = { ...game.play, slate: game.play.slate.map((x) => (x === old ? p : x)) };
  const [was, is, title] = [personName(ctx, oldId), personName(ctx, newId), p.pitch.script.title];
  swapPerson(ctx, play, p, oldId, newId, q);
  // Trouble that was about whoever left goes with them.
  const gone = new Set((p.incidents ?? []).filter((i) => !i.choice && i.people.includes(oldId)).map((i) => i.id));
  if (gone.size) {
    p.incidents = p.incidents!.filter((i) => !gone.has(i.id));
    play.inbox = play.inbox.map((m) => (m.incidentId && gone.has(m.incidentId) ? { ...m, attention: false } : m));
  }
  const fans = fansOnCast(ctx, play, game.world, p.pitch.script, p.cast);
  if (fans) p.fans = fans; else delete p.fans;
  const argued = p.fanCast && fanCastOf(ctx, play, game.world, p.pitch.script, p.cast, p.fanCast);
  if (argued) p.fanCast = argued;
  p.log!.push({ week: now, text: `${is} replaced ${was}${q.done > 0 ? `, with ${Math.round(q.done * 100)}% of the film shot` : ' before the cameras rolled'}.`, people: [newId, oldId], known: 'press' });
  if (p.incidents) { delaySchedule(ctx, play, p, q.weeks, 'shoot', now); checkLate(ctx, play, p, now); }
  else p.schedule = { ...p.schedule, wrap: p.schedule.wrap + q.weeks, ready: p.schedule.ready + q.weeks };
  play.inbox = [...play.inbox, { id: RIGHTS_IDS + now * 100 + 95, date: play.date, kind: 'deal', personId: newId, title: `${is} takes over from ${was}`, body: `On ‘${title}’. It cost ${moneyText(q.due)} now and ${q.weeks} week${q.weeks === 1 ? '' : 's'}. ${was} won't forget it.`, attention: false }];
  const world = { ...game.world, chronicle: { ...game.world.chronicle, weekly: [...game.world.chronicle.weekly, { date: play.date, kind: 'headline' as const, refs: [p.id],
    text: freshHeadline(ctx.db, new Rng(`${play.saveSeed}:replace:${p.id}:${now}:${oldId}`), 'replaced', { star: is, before: was, title, studio: ctx.db.studios[play.studioId]!.name }, new Set(), '', monthOf(play.date)) }] } };
  return { ...game, play, world };
}

/** Why the studio can't buy this script now (empty = it can). */
export function buyProblems(base: SimContext, play: PlaySave, scriptId: string): string[] {
  const ctx = playContext(base, play);
  const offer = play.desk.offers.find((o) => o.pitch.script.id === scriptId);
  if (!offer) return ['That script is no longer on the desk.'];
  const out: string[] = [];
  const cap = developmentCap(ctx, ctx.db.studios[play.studioId]);
  if (developmentUsed(play) >= cap) out.push(`The studio already holds ${cap} scripts in development or being written, its limit.`);
  if (offer.price > play.cash) out.push(`Not enough cash: the script costs ${moneyText(offer.price)} and you have ${moneyText(play.cash)}.`);
  return out;
}

/** Buy a script off the desk and hold it in development. It's paid now and not again at greenlight. */
export function buyScript(base: SimContext, game: Game, scriptId: string): Game {
  const problems = buyProblems(base, game.play, scriptId);
  if (problems.length) throw new Error(problems.join(' '));
  const offer = game.play.desk.offers.find((o) => o.pitch.script.id === scriptId)!;
  const play: PlaySave = {
    ...game.play, cash: game.play.cash - offer.price, ledger: game.play.ledger.map((l) => ({ ...l })),
    desk: { ...game.play.desk, offers: game.play.desk.offers.filter((o) => o !== offer) },
    development: [...game.play.development, { ...offer, bought: game.play.date }],
  };
  ledgerYear(play, play.date.year).spent += offer.price;
  return { ...game, play };
}

/** Send a held script to a reader or back to the writers. Paid now. */
export function workOnScript(base: SimContext, game: Game, scriptId: string, kind: ScriptWork): Game {
  const ctx = playContext(base, game.play), h = heldScript(game.play, scriptId);
  if (!h) throw new Error('We no longer have that script.');
  const problem = scriptWorkProblem(ctx, game.play, h, kind);
  if (problem) throw new Error(problem);
  const cost = scriptWorkCost(ctx, h, kind);
  const play: PlaySave = { ...game.play, cash: game.play.cash - cost, ledger: game.play.ledger.map((l) => ({ ...l })), development: game.play.development.map((x) => (x === h ? sendScript(ctx, game.play, h, kind) : x)) };
  ledgerYear(play, play.date.year).spent += cost;
  return { ...game, play };
}

const joined = (l: readonly string[]) => (l.length < 2 ? l[0] ?? '' : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
/** What is being written, in a sentence. */
export function commissionLine(ctx: SimContext, play: PlaySave, c: Pick<Commission, 'genre' | 'scope' | 'about' | 'rush' | 'director'>): string {
  const genre = (ctx.db.genres[c.genre]?.name ?? '').toLowerCase(), size = { small: 'small', standard: 'standard-size', big: 'big' }[c.scope];
  const names = (c.about?.characters ?? []).flatMap((id) => poolCharacter(ctx, play, id)?.name ?? []);
  const what = c.about && names.length ? `${{ solo: 'A solo film', sequel: 'A sequel', reboot: 'A reboot', team_up: 'A team up', crossover: 'A crossover' }[c.about.kind]} with ${joined(names)}: a ${size} ${genre} script` : `An original ${size} ${genre} script`;
  return `${what}${c.director ? `, written for ${personName(ctx, c.director.id)}` : ''}${c.rush === 'paid' ? ', rushed with extra writers' : c.rush === 'fast' ? ', rushed, so expect it rougher' : ''}.`;
}

/** Order a script written to genre and scope (optionally with a director). The fee is paid now. */
export function commissionScript(base: SimContext, game: Game, req: CommissionRequest): Game {
  const ctx = playContext(base, game.play);
  const ordered = orderCommission(ctx, game.play, req), c = ordered.commissions!.at(-1)!;
  const play: PlaySave = { ...ordered, inbox: [...ordered.inbox] };
  inbox(play, play.date, 'scripts', `Writing starts on ${c.title ? `‘${c.title}’` : 'a new script'}`, `${commissionLine(ctx, play, c)} We paid ${moneyText(c.fee)}. It lands in development around ${monthOf(fromAbsWeek(c.due))}, and we'll send word.`, false);
  return { ...game, play };
}

/** Change the submissions setting for this game. Turning them off clears the desk. */
export function setSubmissions(game: Game, submissions: Submissions): Game {
  const play: PlaySave = { ...game.play, settings: { ...game.play.settings, submissions } };
  if (submissions === 'off') play.desk = { ...play.desk, offers: [] };
  return { ...game, play };
}

/** Say yes or no to an agent's offer. */
export function answerAgent(base: SimContext, game: Game, offerId: string, yes: boolean): Game {
  return { ...game, play: answerOffer(playContext(base, game.play), game.play, offerId, yes) };
}

/** Change how often agents write in this game. */
export function setAgentLetters(game: Game, agents: AgentLetters): Game {
  return { ...game, play: { ...game.play, settings: { ...game.play.settings, agents } } };
}

// ─── Live production: problems during the shoot ──────────────────────────────

const incidentFilm = (p: Production): IncidentFilm => ({ budget: p.budget, directorId: p.directorId, cast: p.cast, greenlit: p.greenlit, ...(p.dealFees ? { dealFees: p.dealFees } : {}) });

/** Problems on this film that have surfaced and wait for a decision. */
export const openIncidents = (play: PlaySave, p: Production): Incident[] =>
  (p.incidents ?? []).filter((i) => !i.choice && i.week <= absWeek(play.date));

/** Change a greenlit film's campaign or release date (step 8c). Extra spend after the campaign starts is paid now. */
export function changeCampaign(base: SimContext, game: Game, filmId: string, x: CampaignChange): Game {
  const play: PlaySave = {
    ...game.play, flows: [...game.play.flows], ledger: game.play.ledger.map((l) => ({ ...l })),
    slate: game.play.slate.map((p) => (p.id === filmId ? { ...p } : p)),
  };
  const ctx = playContext(gameContext(base, game.world), play);
  const p = play.slate.find((s) => s.id === filmId);
  if (!p) throw new Error('No such film on the slate.');
  const q = applyCampaignChange(ctx, play, p, x);
  if (q.dueNow > 0) {
    play.cash -= q.dueNow;
    ledgerYear(play, play.date.year).marketing += q.dueNow;
  }
  return { ...game, play };
}

/** Buy a share of a rival's film. Paid now; its income comes as theirs does. */
export function buyStake(base: SimContext, game: Game, filmId: string): Game {
  const ctx = playContext(base, game.play), o = stakeOffers(ctx, game.play).find((x) => x.filmId === filmId);
  if (!o) throw new Error('They are no longer looking for a partner.');
  if (o.price > game.play.cash) throw new Error('Not enough cash.');
  const play: PlaySave = { ...game.play, cash: game.play.cash - o.price, ledger: game.play.ledger.map((l) => ({ ...l })), stakes: [...(game.play.stakes ?? []), { filmId, title: o.title, studioId: o.studioId, share: o.share, paid: o.price, week: o.week }] };
  ledgerYear(play, play.date.year).spent += o.price;
  return { ...game, play };
}

/** Decide whose cut opens, or cut scenes for a milder rating. */
export function editFilm(base: SimContext, game: Game, filmId: string, x: { cut?: Cut; trim?: boolean }): Game {
  const ctx = playContext(base, game.play), p = game.play.slate.find((f) => f.id === filmId);
  if (!p) throw new Error('That film is no longer on the slate.');
  const problem = editProblem(ctx, p, absWeek(game.play.date));
  if (problem) throw new Error(problem);
  const play = { ...game.play }, next = decideEdit(ctx, play, p, x);
  play.slate = play.slate.map((f) => (f === p ? next : f));
  return { ...game, play };
}

/** Start or stop paying to keep a playing film's screens. */
export function holdScreens(game: Game, filmId: string, on: boolean): Game {
  return { ...game, play: { ...game.play, slate: game.play.slate.map((p) => (p.id === filmId && p.result ? { ...p, holding: on } : p)) } };
}

/** Pay for a decided problem: from the contingency first, past it from cash. */
function settleIncident(play: PlaySave, p: Production, inc: Incident) {
  const c = p.contingency;
  if (!c || !inc.cost) return;
  const overBefore = Math.max(0, c.used - c.held);
  c.used += inc.cost;
  const extra = Math.max(0, c.used - c.held) - overBefore;
  if (extra > 0) {
    play.cash -= extra;
    ledgerYear(play, play.date.year).spent += extra;
  }
}

function logLine(ctx: SimContext, play: PlaySave, p: Production, inc: Incident, text: string, leakable: boolean): LogLine {
  let known: LogLine['known'] = 'studio';
  if (leakable) {
    const risk = Math.max(0, ...inc.people.map((id) => {
      const a = ctx.db.actors[id];
      return a ? personStatsAt(ctx.cfg, a, play.date, ctx.statChanges).hidden.leakRisk ?? 0 : 20;
    }));
    const quiet = inc.choice === 'mediator' ? 0.5 : 1;
    if (new Rng(`${play.saveSeed}:leak:${inc.id}:${text.length}`).chance(ctx.cfg.production.incidents.leakScale * quiet * risk / 100)) known = 'press';
  }
  const line: LogLine = { week: absWeek(play.date), text, people: inc.people, known };
  (p.log ??= []).push(line);
  if (known === 'press') leakTalk(ctx, p, line.week, inc.kind === 'dailies' || (inc.reading ?? 0) >= 60, `Word from the set: ${text}`);
  return line;
}

/** Choose how to handle a problem on one of the studio's films. */
export function decideIncident(base: SimContext, game: Game, filmId: string, incidentId: string, choiceId: string): Game {
  const play: PlaySave = {
    ...game.play, ledger: game.play.ledger.map((l) => ({ ...l })), bookings: [...game.play.bookings], flows: [...game.play.flows], inbox: [...game.play.inbox],
    slate: game.play.slate.map((x) => (x.id === filmId ? { ...x, schedule: { ...x.schedule }, incidents: x.incidents?.map((i) => ({ ...i })), contingency: x.contingency && { ...x.contingency }, log: [...(x.log ?? [])] } : x)),
  };
  const ctx = playContext(gameContext(base, game.world), play);
  const p = play.slate.find((x) => x.id === filmId);
  const at = p?.incidents?.findIndex((i) => i.id === incidentId) ?? -1;
  if (!p || at < 0) throw new Error('No such problem on that film.');
  const inc = p.incidents![at]!;
  if (inc.choice) throw new Error('That has already been decided.');
  if (inc.week > absWeek(play.date)) throw new Error('That hasn\'t happened yet.');
  if (!incidentChoices(ctx, inc, incidentFilm(p)).some((x) => x.id === choiceId)) throw new Error('Not one of the choices.');
  const done = resolveIncident(ctx, inc, choiceId, incidentFilm(p), absWeek(play.date));
  p.incidents![at] = done;
  settleIncident(play, p, done);
  logLine(ctx, play, p, done, decisionText(ctx, p, done), done.choice !== 'mediator');
  play.inbox = play.inbox.map((m) => (m.incidentId === incidentId ? { ...m, attention: false } : m));
  const before = new Set((p.incidents ?? []).map((i) => i.id));
  applyDecision(ctx, play, p, done, absWeek(play.date));
  // A reshoot can make the film miss its date: that decision lands in the in-tray now.
  for (const inc of (p.incidents ?? []).filter((i) => !before.has(i.id))) {
    const v = memoVars(ctx, play, p, inc);
    const used = new Set(play.inbox.map((m) => m.body));
    const item = inbox(play, play.date, 'production', incidentStory(ctx.db, inc.kind, v).title,
      freshHeadline(ctx.db, new Rng(`${play.saveSeed}:memo:${inc.id}`), `memo_incident_${inc.kind}`, v, used, '', monthOf(play.date)), true, p.id);
    item.incidentId = inc.id;
    logLine(ctx, play, p, inc, incidentStory(ctx.db, inc.kind, v).log, false);
  }
  return { ...game, play };
}

/** Memo title and log line for a problem as it surfaces. */
function incidentStory(db: Database, kind: Incident['kind'], v: { title: string; star: string; director: string; amount: string; weeks: number; reading: number }): { title: string; log: string } {
  switch (kind) {
    case 'clash': return { title: phrase(db, 'clash_title', `Trouble on the set of ‘${v.title}’`, v), log: phrase(db, 'clash_log', `${v.director} and ${v.star} clashed on set.`, v) };
    case 'injury': return { title: phrase(db, 'injury_title', `${v.star} hurt on ‘${v.title}’`, v), log: phrase(db, 'injury_log', `${v.star} was injured during a stunt.`, v) };
    case 'walkout': return { title: phrase(db, 'walkout_title', `${v.star} walks off ‘${v.title}’`, v), log: phrase(db, 'walkout_log', `${v.star} walked off the set.`, v) };
    case 'overage': return { title: `‘${v.title}’ is running over`, log: `The shoot fell behind: ${v.amount} over.` };
    case 'dailies': return { title: `The dailies on ‘${v.title}’ are special`, log: 'The dailies came back better than anyone hoped.' };
    case 'overrun': return { title: `‘${v.title}’ is running long`, log: `The shoot ran ${v.weeks} week(s) long.` };
    case 'postdelay': return { title: `Post on ‘${v.title}’ is behind`, log: `Post-production fell ${v.weeks} week(s) behind.` };
    case 'screening': return { title: `Test screening: ‘${v.title}’`, log: `The test audience scored it about ${v.reading}.` };
    case 'late': return { title: `‘${v.title}’ won't make its date`, log: `The film won't be ready for its date: ${v.weeks} week(s) short.` };
    case 'conflict': return { title: `${v.star} has another job waiting`, log: `${v.star}'s next job clashes with the longer shoot.` };
  }
}

/** A problem shows the player something about the people in it. */
function revealFromIncident(ctx: SimContext, play: PlaySave, inc: Incident) {
  const r = ctx.cfg.results;
  const stat = inc.kind === 'overage' ? 'budgetDiscipline' : inc.kind === 'injury' || inc.kind === 'overrun' ? 'professionalism' : inc.kind === 'dailies' ? 'consistency' : 'ego';
  const factor = inc.kind === 'clash' || inc.kind === 'walkout' ? r.revealTroubled : r.revealProfessionalism;
  const rng = new Rng(`${play.saveSeed}:reveal:${inc.id}`);
  for (const id of inc.people) {
    const person = ctx.db.actors[id] ?? ctx.db.directors[id];
    const truth = person ? (personStatsAt(ctx.cfg, person, play.date, ctx.statChanges).hidden as Record<string, number | undefined>)[stat] : undefined;
    if (truth === undefined) continue;
    const cur = knownRange(ctx.cfg, play.discovered, play.saveSeed, id, stat, truth);
    play.discovered = { ...play.discovered, [id]: { ...play.discovered[id] } };
    reveal(ctx.cfg, play.discovered, rng, play.saveSeed, id, stat, truth, Math.floor((cur.hi - cur.lo) * factor));
  }
}

function decisionText(ctx: SimContext, p: Production, inc: Incident): string {
  const label = incidentChoices(ctx, inc, incidentFilm(p)).find((x) => x.id === inc.choice)?.label ?? inc.choice;
  const how = inc.byDefault ? 'The line producer\'s call' : 'Decision';
  const money = inc.cost ? `, ${moneyText(inc.cost)}` : '';
  return `${how}: ${label}${money}.${inc.outcome && inc.outcome !== label ? ` ${inc.outcome}` : ''}`;
}

// ─── Live production, step 3: delays, the screening, missed dates, conflicts ──

/** Push a film's schedule back: a shoot delay moves the wrap and the end of post, a post delay only the end of post. */
function delaySchedule(ctx: SimContext, play: PlaySave, p: Production, weeks: number, part: 'shoot' | 'post', now: number) {
  p.schedule = { ...p.schedule, wrap: part === 'shoot' ? p.schedule.wrap + weeks : p.schedule.wrap, ready: p.schedule.ready + weeks };
  // Later problems and the screening move with the schedule.
  p.incidents = (p.incidents ?? []).map((i) => (!i.choice && i.week > now ? { ...i, week: i.week + weeks } : i));
  const wrap = p.schedule.wrap;
  const n0 = p.incidents.filter((i) => i.kind === 'conflict').length;
  const conflicts: Incident[] = [];
  play.bookings = play.bookings.map((b) => {
    if (b.filmId !== p.id) return b;
    if (b.role === 'director') return { ...b, to: Math.max(b.to, p.schedule.ready) };
    if (part !== 'shoot' || b.to >= wrap || (ctx.cfg.casting.overlap && (b.role === 'ensemble' || b.role === 'cameo'))) return b;
    // The actor was booked to the old wrap: extend, unless their next job starts before the new one.
    const next = play.bookings.find((x) => x.personId === b.personId && x.filmId !== p.id && x.from < wrap && x.to > b.to && blocks(ctx, x, b.role, isStar(ctx, play, b.personId)));
    if (!next) return { ...b, to: wrap };
    const actor = ctx.db.actors[b.personId];
    const slot = p.cast.find((x) => x.personId === b.personId);
    const fee = actor && slot ? actorFee(filmCtx(ctx, p), actor, slot.role, p.greenlit, feeScaleOf(ctx, actor, slot.role, p.cast.map((x) => x.role), p.greenlit)) : 0;
    conflicts.push({
      id: `${play.saveSeed}.${p.id}-c${n0 + conflicts.length + 1}`, kind: 'conflict', week: now, people: [b.personId],
      amount: Math.round(ctx.cfg.production.post.conflict.buyoutFeeShare * fee), defaultChoice: 'around',
    });
    return b;
  });
  p.incidents.push(...conflicts);
}

/** If the film can no longer make its date, raise that as a decision (once). */
function checkLate(ctx: SimContext, play: PlaySave, p: Production, now: number) {
  const r = absWeek(p.release);
  if (p.schedule.ready <= r) return;
  if ((p.incidents ?? []).some((i) => i.kind === 'late' && !i.choice)) return;
  const n = (p.incidents ?? []).filter((i) => i.kind === 'late').length + 1;
  const campaignStarted = !play.flows.some((f) => f.kind === 'marketing' && f.filmId === p.id);
  (p.incidents ??= []).push(lateIncident(ctx, `${play.saveSeed}.${p.id}`, n, now, p.schedule.ready - r, p.pitch.script.genre, campaignStarted, p.marketing, p.directorId));
}

/** What a decided step 3 problem does to the schedule, the release and the bookings. */
function applyDecision(ctx: SimContext, play: PlaySave, p: Production, inc: Incident, now: number) {
  const s = ctx.cfg.studioSim;
  if (inc.kind === 'screening') {
    const weeks = incidentChoices(ctx, inc, incidentFilm(p)).find((x) => x.id === inc.choice)?.weeks ?? 0;
    if (weeks > 0) {
      delaySchedule(ctx, play, p, weeks, 'post', now);
      checkLate(ctx, play, p, now);
    }
  } else if (inc.kind === 'late') {
    if (inc.choice === 'move') {
      const r = p.schedule.ready;
      p.release = fromAbsWeek(r);
      play.flows = play.flows.map((f) => (f.kind === 'marketing' && f.filmId === p.id ? { ...f, week: Math.max(now + 1, r - s.marketingWeeksBefore) } : f));
      if (inc.waste) p.marketingWaste = (p.marketingWaste ?? 0) + inc.waste;
    } else {
      // Rushed or paid for: the film is ready on its date.
      p.schedule = { ...p.schedule, ready: absWeek(p.release) };
    }
  } else if (inc.kind === 'conflict' && inc.choice === 'buyout') {
    const who = inc.people[0];
    play.bookings = play.bookings.map((b) => (b.filmId === p.id && b.personId === who ? { ...b, to: Math.max(b.to, p.schedule.wrap) } : b));
  }
}

/** Template values for a film's memos. */
function memoVars(ctx: SimContext, play: PlaySave, p: Production, inc: Incident) {
  const studio = ctx.db.studios[play.studioId];
  const lead = p.cast[0] ? personName(ctx, p.cast[0].personId) : 'the cast';
  const who = inc.people.find((x) => x !== p.directorId) ?? inc.people[0];
  return {
    title: p.pitch.script.title, studio: studio?.name ?? '', director: personName(ctx, p.directorId), star: who && who !== p.directorId ? personName(ctx, who) : lead,
    date: monthOf(p.release), amount: moneyText(inc.amount ?? 0), weeks: inc.weeks ?? 0, reading: inc.reading ?? 0,
    genre: (ctx.db.genres[p.pitch.script.genre]?.name ?? 'picture').toLowerCase(),
  };
}

/** Money already promised to future weeks (marketing not yet spent). */
export const committedSpend = (play: PlaySave) => play.flows.filter((f) => f.amount < 0).reduce((s, f) => s - f.amount, 0);
/** Money owed to the studio (rentals and home video not yet paid). */
/** The next payment on its way to us. */
export function nextPayment(play: PlaySave): { week: number; amount: number } | undefined {
  const coming = play.flows.filter((f) => f.amount > 0);
  if (!coming.length) return undefined;
  const week = Math.min(...coming.map((f) => f.week));
  return { week, amount: coming.filter((f) => f.week === week).reduce((s, f) => s + f.amount, 0) };
}
const nextMoney = (play: PlaySave) => { const n = nextPayment(play); return n ? ` The next payment is ${moneyText(n.amount)}, in ${monthOf(fromAbsWeek(n.week))}.` : ''; };
/** Round figures people talk about: $100M, not $102M. */
const roundMark = (v: number) => { const step = v >= 250e6 ? 50e6 : v >= 90e6 ? 25e6 : 10e6; return Math.round(v / step) * step; };

export const moneyOwed = (play: PlaySave) => play.flows.filter((f) => f.amount > 0).reduce((s, f) => s + f.amount, 0);

// ─── The week ───────────────────────────────────────────────────────────────

export interface WeekReport {
  game: Game;
  /** Inbox items that arrived this week. */
  events: InboxItem[];
  /** Productions that opened this week. */
  opened: string[];
  /** Productions whose run finished this week (now in play.films). */
  finished: string[];
}

const personName = (ctx: SimContext, id: string) => {
  const p = ctx.db.actors[id] ?? ctx.db.directors[id];
  return p ? (p.name.billing ?? `${p.name.first} ${p.name.last}`) : 'someone';
};

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthOf = (d: GameDate) => `${MONTHS[Math.min(11, Math.floor(((d.week - 1) * 7 + 4) / 30.5))]} ${d.year}`;

function stripResult(r: FilmResult): StoredResult {
  const { competitors: _c, ...rest } = r;
  return rest;
}

/** Play one week: running costs, money due, shoots, releases, rivals, the chart, the desk. */
export function advanceWeek(base: SimContext, game: Game): WeekReport {
  const src = game.play;
  // The game is over: nothing more happens.
  if (src.over) return { game, events: [], opened: [], finished: [] };
  const play: PlaySave = {
    ...src,
    slate: src.slate.map((p) => ({ ...p })), bookings: [...src.bookings], flows: [...src.flows], inbox: [...src.inbox],
    ledger: src.ledger.map((l) => ({ ...l })), films: [...src.films], discovered: { ...src.discovered },
  };
  const world: SaveWorld = { ...game.world, chronicle: { weekly: [...game.world.chronicle.weekly], years: [...game.world.chronicle.years] } };
  const now = absWeek(src.date) + 1;
  const date = fromAbsWeek(now);
  play.date = date;
  let ctx = playContext(base, play);
  const cfg = ctx.cfg;
  const s = cfg.studioSim;
  const studio = ctx.db.studios[play.studioId]!;
  play.slate = linkedSlate(ctx, play, world);
  play.slate = knownSlate(ctx, play, world);
  play.slate = versionSlate(ctx, play, world);
  // A game begun before rivals had these rules: the past stays as it was, next season follows them.
  if (play.rivalRenewals === undefined && rivalTvOn(ctx) && cfg.tv.rivals.renewals) play.rivalRenewals = date.year + 1;
  const rng = new Rng(`${play.saveSeed}:week:${now}`);
  const firstItem = play.nextId;
  // Never the same text twice: memos against the whole in-tray, headlines against the last two months.
  const usedMemo = new Set(play.inbox.filter((i) => i.kind !== 'agent' && i.kind !== 'rights' && i.kind !== 'story' && i.kind !== 'deal' && i.kind !== 'tv' && i.kind !== 'awards').map((i) => i.body));
  const usedNews = new Set(world.chronicle.weekly.filter((e) => now - absWeek(e.date) < 8).map((e) => e.text));
  const memo = (key: string, vars: Record<string, string | number>) => freshHeadline(ctx.db, rng, key, vars, usedMemo, '', monthOf(date));
  const news = (key: string, vars: Record<string, string | number>) => freshHeadline(ctx.db, rng, key, vars, usedNews, '', monthOf(date));
  const studioOf = (id: string) => ctx.db.studios[id]?.name ?? 'an independent';
  const leadOf = (filmId: string) => {
    const b = play.bookings.find((x) => x.filmId === filmId && x.role === 'lead');
    // Bookings end when a film has opened; its credits stay. Empty when nobody is known: templates that need a name are then skipped.
    const id = b?.personId ?? world.films.find((f) => f.id === filmId)?.credits.find((c) => c.role === 'lead' || c.role === 'voice')?.personId;
    return id ? personName(ctx, id) : '';
  };
  const opened: string[] = [];
  const finished: string[] = [];
  const newRecords: FilmRecord[] = [];
  // The history book as it stood before this week, for record-breaking news.
  const pastFilms = historyFilms(ctx.db, game.world, play.startYear);
  const headlines: string[] = [];
  const say = (text: string, refs?: string[]) => {
    headlines.push(text);
    world.chronicle.weekly.push({ date, kind: 'headline', text, ...(refs ? { refs } : {}) });
  };

  // The gossip column (information only). Old saves start one on their first week.
  const gossip = gossipEnabled(ctx) ? (src.gossip ? copyGossip(src.gossip) : newGossip(ctx)) : undefined;
  if (gossip) play.gossip = gossip;
  // Hype headlines have their own dice, so a campaign never moves anything else.
  const hypeRng = new Rng(`${play.saveSeed}:hype:${now}`);
  const hypeNews = (key: string, vars: Record<string, string | number>) => freshHeadline(ctx.db, hypeRng, key, vars, new Set(usedNews), '', monthOf(date));
  const festivalWon = new Set<string>();
  const usedGossip = new Set(gossip?.rumors.filter((r) => now - r.week < 26).map((r) => r.text) ?? []);
  const rumorCtx = (): RumorContext => ({
    ctx, play, now, rng: new Rng(`${play.saveSeed}:gossip:${now}`), used: usedGossip,
    // Project rival hiring week by week, as the loop will run it, so a true tip names who really signs
    // (unless the player's own greenlight takes that person first).
    predictCast: (w) => {
      let bookings = play.bookings;
      let hired: Booking[] = [];
      for (let x = now + 1; x <= w; x++) {
        bookings = bookings.filter((b) => x < b.to || x <= b.from + s.leadTimeWeeks);
        hired = castRivals(ctx, { ...play, bookings }, x);
        bookings = [...bookings, ...hired];
      }
      return hired;
    },
  });

  // 1. The year turns: the board reads the books.
  if (date.week === 1) {
    if (gossip) driftReliability(ctx, gossip, date.year, play.saveSeed);
    const fame = fameReview(ctx, world.films, date.year, play.saveSeed);
    if (fame.length) { play.statChanges = [...play.statChanges, ...fame]; ctx = playContext(ctx, play); }
    const last = play.ledger.find((l) => l.year === date.year - 1);
    if (last) {
      const releases = play.films.filter((f) => f.release.year === date.year - 1).length + play.slate.filter((p) => p.release.year === date.year - 1 && p.result).length;
      const profit = ledgerProfit(last);
      const mine = play.films.filter((f) => f.release.year === date.year - 1).sort((a, b) => b.worldwide - a.worldwide);
      const yearTop = world.films.filter((f) => f.year === date.year - 1).sort((a, b) => b.domestic + b.international - a.domestic - a.international)[0];
      inbox(play, date, 'board', `${date.year - 1}: ${profit >= 0 ? 'in the black' : 'in the red'}`,
        memo(profit >= 0 ? 'memo_year_good' : 'memo_year_bad', {
          year: date.year - 1, count: releases, profit: moneyText(profit), loss: moneyText(-profit), cash: moneyText(play.cash),
          best: mine[0]?.title ?? 'nothing', bestGross: moneyText(mine[0]?.worldwide ?? 0),
          worst: mine.at(-1)?.title ?? 'nothing', top: yearTop?.title ?? 'nobody’s film', topStudio: yearTop ? studioOf(yearTop.studioId) : 'nobody',
        }), true);
    }
    compactChronicle(cfg, world.chronicle, date.year);
    // New faces arrive.
    // Newcomers top up the year's intake: people the packs already debut this year count toward it.
    const packDebuts = (people: Record<string, { debutYear: number }>, made: readonly { id: string }[]) => {
      const generated = new Set(made.map((p) => p.id));
      return Object.entries(people).filter(([id, p]) => p.debutYear === date.year && !generated.has(id)).length;
    };
    // A universe of real people invents nobody: only the pack's own debuts arrive.
    const invent = ctx.universe && !ctx.universe.inventNewcomers ? 0 : 1;
    const fresh = generateTalent(ctx, new Rng(`${play.saveSeed}:talent:${date.year}`), {
      year: date.year, minAge: 18, maxAge: 26, batch: `y${date.year}`, debutNow: true,
      actors: invent * Math.max(0, cfg.pipeline.newActorsPerYear - packDebuts(ctx.db.actors, world.people.actors)),
      directors: invent * Math.max(0, cfg.pipeline.newDirectorsPerYear - packDebuts(ctx.db.directors, world.people.directors)),
    });
    // Real people arriving get the same welcome, the most promising first.
    if (!invent) {
      const arrivals = Object.values(ctx.db.actors).filter((a) => a.debutYear === date.year).sort((a, b) => b.stats.draw - a.stats.draw || a.id.localeCompare(b.id));
      for (const a of arrivals.slice(0, 2)) news('newcomer', { name: `${a.name.first} ${a.name.last}`, age: date.year - a.birthYear, first: a.name.first });
    }
    if (fresh.actors.length || fresh.directors.length) {
      world.people = { actors: [...world.people.actors, ...fresh.actors], directors: [...world.people.directors, ...fresh.directors] };
      for (const a of fresh.actors.slice(0, 2)) {
        news('newcomer', { name: `${a.name.first} ${a.name.last}`, age: date.year - a.birthYear, first: a.name.first });
      }
      ctx = playContext(withTalent(ctx, fresh), play);
    }
  }

  // 2. Running costs, and money due this week.
  const overhead = convertMoney(cfg, s.overheadPerYear[studio.tier], cfg.economy.baseYear, date.year, 'productionCost') / 52;
  play.cash -= overhead;
  const ledger = ledgerYear(play, date.year);
  ledger.overhead += overhead;
  play.flows = play.flows.filter((f) => {
    if (f.week > now) return true;
    play.cash += f.amount;
    if (f.kind === 'marketing') {
      ledger.marketing -= f.amount;
      const p = play.slate.find((x) => x.id === f.filmId);
      if (p) {
        const rival = rivalFor(ctx, play, p);
        const t = trackingFor(ctx, play, p);
        inbox(play, date, 'campaign', `The campaign for ‘${p.pitch.script.title}’ starts`, memo(rival ? 'memo_campaign_rival' : 'memo_campaign', {
          title: p.pitch.script.title, cash: moneyText(-f.amount), date: monthOf(p.release), tracking: moneyText(t.opening),
          star: p.cast[0] ? personName(ctx, p.cast[0].personId) : 'the cast', director: personName(ctx, p.directorId),
          rival: rival?.film.title ?? '', rivalStudio: rival ? studioOf(rival.film.studioId) : '', rivalTracking: rival ? moneyText(rival.tracking) : '',
        }), true, p.id);
      }
    } else ledger[f.kind] += f.amount;
    return false;
  });

  // 3. Rivals hire for the shoots starting now; old bookings fall away once their film is out.
  // Rival credits are read from bookings on release day (from + leadTimeWeeks); ours from the production.
  play.bookings = play.bookings.filter((b) => now < b.to || now <= b.from + s.leadTimeWeeks);
  const hired = castRivals(ctx, play, now);
  for (const f of rivalSlate(ctx, play, fromAbsWeek(now + s.leadTimeWeeks).year)) {
    const lead = hired.find((b) => b.filmId === f.record.id && (b.role === 'lead' || b.role === 'voice'));
    const use = lead && planRivalUse(ctx, play, f.record, lead.personId, world);
    if (use) for (const b of hired) if (b.filmId === use.filmId) b.title = use.title;
  }
  play.bookings.push(...hired);
  {
    const leads = hired.filter((b) => b.role === 'lead').map((b) => ({ b, a: ctx.db.actors[b.personId]! })).filter((x) => x.a)
      .map((x) => ({ ...x, draw: personStatsAt(cfg, x.a, date, ctx.statChanges).stats.draw ?? 0 })).sort((a, b) => b.draw - a.draw);
    const top = leads[0];
    if (top && top.draw >= 45 && rng.chance(0.7)) {
      const dir = hired.find((b) => b.filmId === top.b.filmId && b.role === 'director');
      const film = rivalSlate(ctx, play, fromAbsWeek(now + s.leadTimeWeeks).year).find((f) => f.record.id === top.b.filmId);
      say(news(top.draw >= 65 ? 'rival_cast_star' : 'rival_cast', {
        star: personName(ctx, top.b.personId), studio: studioOf(top.b.studioId), title: top.b.title,
        director: dir ? personName(ctx, dir.personId) : '',
        genre: film ? (ctx.db.genres[film.record.genre]?.name ?? 'picture').toLowerCase() : 'picture', date: monthOf(fromAbsWeek(now + s.leadTimeWeeks)),
      }), [top.b.filmId]);
    }
  }

  // 4. The slate: shoots start and wrap, films open, runs end.
  const tracked = new Map<string, number>();
  for (const p of [...play.slate]) {
    const g = absWeek(p.greenlit);
    let r = absWeek(p.release);
    const title = p.pitch.script.title;
    const lead = p.cast[0] ? personName(ctx, p.cast[0].personId) : 'the cast';
    const support = p.cast.find((c, i) => i > 0 && c.role !== 'cameo');
    const vars = {
      title, studio: studio.name, director: personName(ctx, p.directorId), star: lead, date: monthOf(p.release),
      costar: support ? personName(ctx, support.personId) : lead, genre: (ctx.db.genres[p.pitch.script.genre]?.name ?? 'picture').toLowerCase(),
      budget: moneyText(p.budget), wrap: monthOf(fromAbsWeek(p.schedule.wrap)), weeks: p.schedule.wrap - p.schedule.shootStart,
    };
    if (now === p.schedule.shootStart) {
      noteRightsUse(ctx, play, p);
      inbox(play, date, 'production', `Cameras roll on ‘${title}’`, memo('memo_cameras', vars), false, p.id);
      say(news('cameras_roll', vars), [p.id]);
    }
    // Live production: problems surface during the shoot; one left a week gets the line producer's call.
    if (p.incidents) {
      p.incidents = [...p.incidents];
      if (p.contingency) p.contingency = { ...p.contingency };
      p.log = [...(p.log ?? [])];
      for (let k = 0; k < p.incidents.length; k++) {
        let inc = p.incidents[k]!;
        if (!inc.choice && inc.week < now) {
          inc = resolveIncident(ctx, inc, inc.defaultChoice, incidentFilm(p), now, true);
          p.incidents[k] = inc;
          settleIncident(play, p, inc);
          logLine(ctx, play, p, inc, decisionText(ctx, p, inc), true);
          const done = inc.id;
          play.inbox = play.inbox.map((m) => (m.incidentId === done ? { ...m, attention: false } : m));
          applyDecision(ctx, play, p, inc, now);
        }
        if (inc.week !== now) continue;
        if (inc.kind === 'screening' && inc.reading === undefined) {
          // The test audience sees the film as it stands now (exact, from the film's own stream), read with noise.
          const plan: FilmPlan = { script: p.pitch.script, studioId: play.studioId, directorId: p.directorId, cast: p.cast, budget: p.budget, shootDate: p.greenlit, ...(p.prep ? { prep: p.prep } : {}), ...castMatches(ctx, play, p.pitch.script, p.cast) };
          const told = bookedStory(ctx, play, p, plan);
          const truth = previewQuality(ctx, { plan, beatIds: p.beatIds, ...(told ? { story: told } : {}), production: { ...productionEffect(p.incidents.filter((i) => i.choice)), costAdjust: 0 } }, new Rng(`${play.saveSeed}:film:${p.id}`));
          const reading = Math.round(clamp(truth + new Rng(`${play.saveSeed}:screening:${inc.id}`).normal(0, ctx.cfg.production.post.screening.readingSd), 1, 100));
          inc = { ...inc, reading, gap: screeningGap(ctx, p.incidents) };
          p.incidents[k] = inc;
        }
        const who = inc.people.find((x) => x !== p.directorId) ?? inc.people[0];
        const v = { ...vars, star: who ? personName(ctx, who) : lead, amount: moneyText(inc.amount ?? 0), weeks: inc.weeks ?? 0, reading: inc.reading ?? 0 };
        const story = incidentStory(ctx.db, inc.kind, v);
        const noted = inc.kind === 'dailies' || inc.kind === 'overrun' || inc.kind === 'postdelay';
        const item = inbox(play, date, 'production', story.title, memo(`memo_incident_${inc.kind}`, v), !noted, p.id);
        item.incidentId = inc.id;
        revealFromIncident(ctx, play, inc);
        const line = logLine(ctx, play, p, inc, story.log, true);
        if (line.known === 'press') {
          // Leaks go to the gossip column when it runs, credited to a source who covers sets.
          const leaked = gossip ? leakRumor(rumorCtx(), gossip, p, inc, `${news(`leak_${inc.kind}`, v)}${storyLeak(ctx, play, p)}`) : undefined;
          if (!leaked) say(news(`leak_${inc.kind}`, v), [p.id]);
        }
        if (inc.kind === 'dailies') {
          // Nothing to decide: the good news is simply noted.
          p.incidents[k] = resolveIncident(ctx, inc, 'noted', incidentFilm(p), now);
          item.attention = false;
        }
        if (inc.kind === 'overrun' || inc.kind === 'postdelay') {
          // Nothing to decide yet: slack absorbs it, or a missed-date decision follows.
          p.incidents[k] = resolveIncident(ctx, inc, 'noted', incidentFilm(p), now);
          delaySchedule(ctx, play, p, inc.weeks ?? 0, inc.kind === 'overrun' ? 'shoot' : 'post', now);
          checkLate(ctx, play, p, now);
        }
      }
      r = absWeek(p.release);
    }
    // A pool character's casting: its own dice, so the rest of the week's news is the same with or without it.
    if (p.fans && !p.result && now === g + 1) {
      const f = p.fans;
      const a = p.fanCast?.characterId === f.characterId ? p.fanCast : undefined;
      const key = a && a.answer !== 'shrug' ? `fancast_${a.answer}` : f.mood === 'backlash' ? 'fans_backlash' : f.instead ? 'fans_recast' : f.mood === 'love' ? 'fans_love' : f.mood === 'split' ? 'fans_split' : undefined;
      const character = poolCharacter(ctx, play, f.characterId)?.name;
      if (key && character) say(freshHeadline(ctx.db, new Rng(`${play.saveSeed}:fans:${p.id}`), key, { ...vars, star: personName(ctx, f.personId), character, other: a ? personName(ctx, a.picks[0]!.personId) : '', before: f.instead ? personName(ctx, f.instead) : '' }, usedNews, '', monthOf(date)), [p.id]);
    }
    // The campaign (step 8c): fans react to the casting, the trailer runs, the tour goes out, the meter moves.
    if (hypeEnabled(ctx) && !p.result && now < r) {
      if (now === g + 1) {
        const c = p.campaign?.lines.find((l) => l.kind === 'casting');
        if (c && Math.abs(c.points) >= 5) say(hypeNews(c.points > 0 ? 'hype_cast_love' : 'hype_cast_backlash', vars), [p.id]);
      }
      const plan: FilmPlan = { script: p.pitch.script, studioId: play.studioId, directorId: p.directorId, cast: p.cast, budget: p.budget, shootDate: p.greenlit, ...(p.prep ? { prep: p.prep } : {}), ...castMatches(ctx, play, p.pitch.script, p.cast) };
      const before = p.campaign?.tourSpent ?? 0;
      const events = campaignWeek(ctx, play, p, now, () => previewQuality(ctx, {
        plan, beatIds: p.beatIds, ...((told) => (told ? { story: told } : {}))(bookedStory(ctx, play, p, plan)), ...(p.incidents ? { production: { ...productionEffect(p.incidents.filter((i) => i.choice)), costAdjust: 0 } } : {}),
      }, new Rng(`${play.saveSeed}:film:${p.id}`)));
      for (const e of events) say(hypeNews(e.key, { ...vars, star: e.personId ? personName(ctx, e.personId) : lead }), [p.id]);
      const spent = p.campaign!.tourSpent - before;
      if (spent > 0) {
        play.cash -= spent;
        ledger.marketing += spent;
        inbox(play, date, 'campaign', `The press tour for ‘${title}’`, `${p.campaign!.lines.filter((l) => l.kind === 'tour' && l.week === now).map((l) => l.text).join(' ')} The tour cost ${moneyText(spent)}.`, false, p.id);
      }
      p.campaign!.history.push(hypeMeter(ctx, play, p, now));
    }
    if (now === (postEnabled(ctx) ? p.schedule.ready : p.schedule.wrap) && p.contingency && p.contingency.refunded === undefined) {
      const refund = Math.max(0, p.contingency.held - p.contingency.used);
      p.contingency = { ...p.contingency, refunded: refund };
      if (refund > 0) {
        play.cash += refund;
        ledgerYear(play, play.date.year).spent -= refund;
        (p.log ??= []).push({ week: now, text: `${postEnabled(ctx) ? 'Finished' : 'Wrapped'} with ${moneyText(refund)} of the contingency unspent; it comes back to the studio.`, people: [], known: 'studio' });
      } else if (p.contingency.used > p.contingency.held) {
        (p.log ??= []).push({ week: now, text: `${postEnabled(ctx) ? 'Finished' : 'Wrapped'} ${moneyText(p.contingency.used - p.contingency.held)} over budget, past the contingency.`, people: [], known: 'studio' });
      }
    }
    if (now === p.schedule.wrap) {
      inbox(play, date, 'production', `‘${title}’ wraps`, memo('memo_wrap', vars), false, p.id);
      say(news('wrap', vars), [p.id]);
    }

    // The film as it will be judged. `ready`: how it opens, once that is settled.
    const judge = (ready: Partial<Parameters<typeof simulateFilm>[1]>) => {
      const plan: FilmPlan = { script: p.pitch.script, studioId: play.studioId, directorId: p.directorId, cast: p.cast, budget: p.budget, shootDate: p.greenlit, ...(p.prep ? { prep: p.prep } : {}), ...castMatches(ctx, play, p.pitch.script, p.cast) };
      const waste = p.marketingWaste ?? 0;
      const live = p.incidents ? { ...productionEffect(p.incidents), costAdjust: (p.contingency ? p.contingency.used - p.contingency.held : 0) + waste + (p.replaceCost ?? 0) + (p.prepCost ?? 0) } : p.replaceCost ? { event: null, effect: 0, costAdjust: p.replaceCost } : undefined;
      const told = bookedStory(ctx, play, p, plan);
      const points = openingPoints(ctx, play, p);
      const result = simulateFilm(filmCtx(ctx, p), {
        plan, beatIds: p.beatIds, ...(told ? { story: told } : {}), release: { date: p.release, marketing: p.marketing - waste }, ...(live ? { production: live } : {}), ...(p.content ? { content: p.content } : {}),
        ...(knownMultiplier(ctx, p) !== 1 ? { known: knownMultiplier(ctx, p) } : {}),
        ...(p.version ? { version: p.version } : {}),
        ...(othersShare(p) ? { rightsCut: othersShare(p) } : {}), ...(p.partner ? { partnerPaid: p.partner.paid } : {}),
        ...(points || p.campaign?.tourSpent ? { campaign: { points, tourCost: p.campaign?.tourSpent ?? 0 } } : {}),
        saveSeed: play.saveSeed, discovered: play.discovered, scriptCost: p.costs.script,
        competitors: competitorsAround(ctx, play, p.release), filmId: `${studioPack(play.studioId)}:film.${play.saveSeed}-${p.id}`, ...((e) => (e ? { edit: e } : {}))(editEffect(ctx, p)), ...ready,
      }, new Rng(`${play.saveSeed}:film:${p.id}`));
      return { plan, told, result };
    };
    // The festival it is entered in is on: picked or not, how the premiere went, and whether it won.
    if (p.festival?.state === 'entered' && now < r) {
      const o = festivalWeek(ctx, play, p, now, () => { const { criticScore, audienceScore, reviews } = judge({}).result; return { criticScore, audienceScore, reviews }; });
      if (o) {
        const fest = o.festival.name, dice = new Rng(`${play.saveSeed}:festnews:${p.id}`);
        if (o.prize) festivalWon.add(o.festival.id);
        inbox(play, date, 'campaign', o.picked ? `‘${title}’ at the ${fest}` : `The ${fest} passes on ‘${title}’`,
          o.picked ? `Critics ${o.notices.criticScore}, audiences ${o.notices.audienceScore}, and everyone can read the reviews now. ${o.prize ? `It won the ${o.festival.prize}. ` : ''}${o.hype >= 0 ? 'People are talking about it.' : 'The talk is not kind.'}`
            : 'They were polite about it. The entry fee is gone; nothing else is lost, and no reviews are out.', o.picked, p.id);
        if (o.picked) say(freshHeadline(ctx.db, dice, o.prize ? 'festival_prize' : o.hype >= 0 ? 'festival_good' : 'festival_bad', { ...vars, festival: fest, prize: o.festival.prize, critic: o.notices.criticScore }, usedNews, '', monthOf(date)), [p.id]);
      }
    }
    // A platform release opens in its first cities: the reviews are out, and there are weeks left to decide.
    if (patternsOn(ctx) && p.pattern === 'platform' && !p.platform && !p.result && now >= citiesWeek(ctx, p) && now < r) {
      if (now < p.schedule.ready) {
        delete p.pattern;
        inbox(play, date, 'campaign', `‘${title}’ will open wide after all`, 'It isn’t finished in time for its weeks in a few cities. The booked date stands.', false, p.id);
      } else {
        const { criticScore, audienceScore, reviews } = judge({}).result;
        p.platform = { criticScore, audienceScore, reviews };
        const desk = choiceOf(ctx, p.platform), good = desk === 'wide';
        inbox(play, date, 'campaign', `‘${title}’ opens in its first cities`, `Critics ${criticScore}, audiences ${audienceScore}. ${{ wide: 'The distribution desk wants to go wide as booked', small: 'The distribution desk would keep it small', stop: 'The distribution desk would stop here and save the rest of the campaign' }[desk]}. That is what happens on ${monthOf(p.release)} unless you say otherwise on the campaign page.`, true, p.id);
        say(freshHeadline(ctx.db, new Rng(`${play.saveSeed}:cities:${p.id}`), good ? 'cities_good' : 'cities_bad', { ...vars, critic: criticScore }, usedNews, '', monthOf(date)), [p.id]);
      }
    }

    if (now === r && !p.result) {
      const genre = ctx.db.genres[p.pitch.script.genre]!, pattern = patternEffect(ctx, p, genre, bigName(ctx, starPower(ctx, p.cast, p.release).draw, p.release.year));
      tracked.set(p.id, trackingFor(ctx, play, p).opening);
      if (pattern && p.platform && pattern.marketing < 1) {
        // The rest of the campaign was never spent.
        const kept = Math.round((p.marketing - (p.marketingWaste ?? 0)) * (1 - pattern.marketing));
        play.cash += kept;
        ledgerYear(play, date.year).marketing -= kept;
        p.marketing -= kept;
        p.costs = { ...p.costs, marketing: p.marketing };
      }
      const later = opensLater(ctx, p), expected = tracked.get(p.id)!;
      const { plan, told, result } = judge({ ...(pattern ? { pattern } : {}), ...(later ? { overseas: (opening: number, audience: number) => overseasEffect(ctx, opening / Math.max(1, expected), audience) } : {}), ...((n) => (n ? { notices: { criticScore: n.criticScore, audienceScore: n.audienceScore, reviews: n.reviews } } : {}))(p.platform ?? p.notices) });
      if (p.festival?.prize) { result.legacy += cfg.festivals.prizeLegacy; result.record.legacy = result.legacy; }
      p.result = stripResult(result);
      p.told = storyReport(ctx, play, p, plan, told);
      const back = p.cast.flatMap((c) => (p.story && c.characterId && characterStatus(ctx, play, c.characterId).status === 'dead' ? [c.characterId] : []));
      noteCharacterFates(ctx, play, p);
      const kept = noteCanon(ctx, play, p);
      const turned = noteVerdicts(play, p, result);
      const call = settleFanCast(ctx, play, p, result), settled = call && callKey(call);
      noteHolders(ctx, play, p, result);
      const storyDice = new Rng(`${play.saveSeed}:canon:${p.id}`);
      const canonNews = (key: string, v: Record<string, string>) => say(freshHeadline(ctx.db, storyDice, key, { ...vars, ...v }, usedNews, '', monthOf(date)), [p.id]);
      for (const id of back) if (characterStatus(ctx, play, id).status === 'alive') canonNews('character_returns', { character: poolCharacter(ctx, play, id)!.name });
      if (call && settled) say(freshHeadline(ctx.db, new Rng(`${play.saveSeed}:fancall:${p.id}`), settled, { ...vars, star: personName(ctx, call.castId), other: personName(ctx, call.picks[0]!.personId), character: poolCharacter(ctx, play, call.characterId)?.name ?? '' }, usedNews, '', monthOf(date)), [p.id]);
      else for (const x of turned) canonNews(x.turn === 'won' ? 'fans_won' : 'fans_lost', { star: personName(ctx, x.personId), character: poolCharacter(ctx, play, x.characterId)!.name });
      for (const x of kept.slice(0, 1)) canonNews('promise_kept', { before: x.title });
      const worlds = crossoverSources(ctx, play, p.cast.map((c) => c.characterId));
      // Its own dice, so the rest of the week's news is the same with or without it.
      if (worlds.length) say(freshHeadline(ctx.db, new Rng(`${play.saveSeed}:crossover:${p.id}`), 'crossover', { ...vars, worlds: worlds.slice(0, 3).join(' and ') }, usedNews, '', monthOf(date)), [p.id]);
      for (const x of p.told.combos) if (x.found) play.playbook = [...(play.playbook ?? []), x.id];
      play.statChanges = [...play.statChanges, ...result.statChanges];
      const discovered: DiscoveredStats = play.discovered;
      for (const d of result.discoveries) discovered[d.personId] = { ...discovered[d.personId], [d.stat]: d.range };
      // Overseas later: its share of the ticket money comes that much later too.
      const abroad = later ? result.revenueSplit.theatrical - studioRevenue(ctx, result.boxOffice.domestic, 0, p.release.year, bothCuts(distributorCut(ctx, studio), othersShare(p))).theatrical : 0;
      play.flows.push({ week: r + s.theatricalPayoutWeeks, amount: result.revenueSplit.theatrical - abroad, kind: 'theatrical', filmId: p.id });
      if (abroad > 0) play.flows.push({ week: r + s.theatricalPayoutWeeks + cfg.run.overseas.weeks, amount: abroad, kind: 'theatrical', filmId: p.id });
      play.flows.push({ week: r + s.ancillaryPayoutWeeks, amount: result.revenueSplit.ancillary, kind: 'ancillary', filmId: p.id });
      newRecords.push({ ...result.record, credits: result.record.credits.map((c) => ({ ...c, fee: result.costs.fees.find((f) => f.personId === c.personId && f.role === c.role)?.fee ?? 0 })), ...(p.pitch.script.planId ? { planId: p.pitch.script.planId } : {}) });
      opened.push(p.id);
    }

    const hold = p.result && now > r ? holdWeek(ctx, play, p, now) : undefined;
    if (hold) {
      play.cash -= hold.cost;
      ledgerYear(play, date.year).marketing += hold.cost;
      play.flows.push({ week: now + s.theatricalPayoutWeeks, amount: hold.theatrical, kind: 'theatrical', filmId: p.id }, { week: Math.max(now + 1, r + s.ancillaryPayoutWeeks), amount: hold.ancillary, kind: 'ancillary', filmId: p.id });
      world.films = world.films.map((f) => (f.id === p.result!.record.id ? { ...f, domestic: p.result!.boxOffice.domestic } : f));
    }

    if (p.result && now >= r + runWeeks(ctx, p.result)) {
      const res = p.result;
      const made: MadeFilm = {
        id: p.id, title, genre: p.pitch.script.genre, ...(ctx.cfg.story.score.enabled ? { moments: (p.story ?? storyDraft(ctx, p.pitch.script)).flatMap((s) => (s.beatId ? [s.beatId] : [])) } : {}), ...(res.rating ? { rating: res.rating.rating } : {}), ...(res.record.minutes ? { minutes: res.record.minutes } : {}), release: p.release,
        leadIds: p.cast.filter((x) => x.role === 'lead' || x.role === 'voice').map((x) => x.personId), directorId: p.directorId,
        criticScore: res.criticScore, audienceScore: res.audienceScore, openingWeekend: res.boxOffice.openingWeekend, worldwide: res.worldwide,
        cost: res.costs.total, profit: res.profit, roi: res.roi, verdict: res.verdict, legacy: res.legacy,
        weekly: res.boxOffice.weekly, domestic: res.boxOffice.domestic, international: res.boxOffice.international,
        theatrical: Math.round(res.revenueSplit.theatrical), ancillary: Math.round(res.revenueSplit.ancillary),
        why: explainResult(ctx, res).map((x) => ({ text: x.text, tone: x.tone })),
        costs: { script: res.costs.script, production: res.costs.production, fees: res.costs.feesTotal, marketing: res.costs.marketing },
        legs: Math.round(res.boxOffice.legs * 100) / 100, ...((res.boxOffice.factors.front ?? 1) > 1 ? { front: Math.round(res.boxOffice.factors.front! * 100) / 100 } : {}),
        ...(distributorCut(ctx, ctx.db.studios[play.studioId]) ? { cut: distributorCut(ctx, ctx.db.studios[play.studioId]) } : {}),
        ...(p.rightsCut ? { rightsCut: p.rightsCut } : {}), ...(p.partner ? { partner: p.partner } : {}),
        ...(p.festival?.prize ? { prize: `${ctx.db.festivals[p.festival.id]?.prize ?? 'Top prize'}, ${ctx.db.festivals[p.festival.id]?.name ?? 'a festival'}` } : {}),
        reviews: res.reviews.map((v) => ({ criticId: v.criticId, score: v.score, quote: v.quote })),
        notes: behindTheScenes(ctx, res),
        ...(p.told ? { told: p.told } : {}),
        ...(p.log?.length ? { shoot: p.log.map((l) => l.text) } : {}),
      };
      play.films.push(made);
      play.slate = play.slate.filter((x) => x.id !== p.id);
      inbox(play, date, 'results', `Final results: ‘${title}’`,
        memo(res.profit >= 0 ? 'memo_results_profit' : 'memo_results_loss', {
          title, total: moneyText(res.boxOffice.domestic), worldwide: moneyText(res.worldwide), profit: moneyText(res.profit), loss: moneyText(-res.profit),
          verdict: res.verdict.toLowerCase(), roi: res.roi.toFixed(2), weeks: runWeeks(ctx, res), star: lead,
          video: moneyText(res.revenueSplit.ancillary), critic: res.criticScore, audience: res.audienceScore,
        }), true, p.id);
      finished.push(p.id);
    }
  }
  if (opened.length) ctx = playContext(ctx, play);

  // Festivals on this week: when we didn't win, a rival's film did.
  if (festivalsOn(ctx)) for (const f of festivalsIn(ctx, now)) {
    const w = festivalWon.has(f.id) ? undefined : rivalWinner(ctx, play, f, now);
    if (w) say(freshHeadline(ctx.db, new Rng(`${play.saveSeed}:festival:${f.id}:${now}`), 'festival_rival', { title: w.title, studio: studioOf(w.studioId), festival: f.name, prize: f.prize }, usedNews, '', monthOf(date)));
  }

  // 5. Rival films open; their credits come from the bookings made when they started shooting.
  let rivalCareerChanged = false;
  for (const f of rivalSlate(ctx, play, date.year)) {
    if (f.record.week !== date.week) continue;
    const booked = play.bookings.filter((b) => b.filmId === f.record.id);
    // A planned film shot before the game began was never booked: it keeps its own people.
    const own = play.planned && !booked.length ? (ctx.db.planned_films[f.record.id]?.credits ?? []).flatMap((c) => (c.personId ? [{ personId: c.personId, role: c.role, ...(c.characterId ? { characterId: c.characterId } : {}) }] : [])) : [];
    const credits = booked.length ? plannedParts(play.planned ? ctx.db.planned_films[f.record.id] : undefined, booked.map((b) => ({ personId: b.personId, role: b.role }))) : own;
    const used = rivalUse(ctx, play, credits.length ? { ...f.record, credits: withFees(marketCtx(ctx), credits, booked[0]?.from ?? now - s.leadTimeWeeks) } : f.record);
    const free = used.property ? undefined : rivalVersion(ctx, play, world, used.rec);
    newRecords.push(free?.rec ?? used.rec);
    if (free?.property) say(freshHeadline(ctx.db, new Rng(`${play.saveSeed}:versionnews:${f.record.id}`), free.shock ? 'version_shock' : 'version_free', { property: free.property.name, title: free.rec.title, studio: ctx.db.studios[free.rec.studioId]?.name ?? 'A small studio' }, usedNews, '', monthOf(date)));
    if (used.property) say(freshHeadline(ctx.db, new Rng(`${play.saveSeed}:rightsused:${f.record.id}`), used.rushed ? 'rights_rushed' : 'rights_used', { property: used.property.name, title: used.rec.title, studio: ctx.db.studios[used.rec.studioId]?.name ?? 'A rival' }, usedNews, '', monthOf(date)));
    // Whoever had the part was busy, with us or with someone else.
    const plan = play.planned && booked.length ? ctx.db.planned_films[f.record.id] : undefined;
    const planLead = plan?.credits.find((c) => c.role === 'lead' || c.role === 'voice')?.personId;
    const gotLead = booked.find((b) => b.role === 'lead' || b.role === 'voice')?.personId;
    if (planLead && gotLead && planLead !== gotLead) logDecisions(play, [{ week: now, by: 'rival', do: 'cast', filmId: f.record.id, title: f.record.title, was: personName(ctx, planLead), now: personName(ctx, gotLead) }]);
    // Trial switch (off by default): rival hits and flops move their actors' draw too.
    const rcar = cfg.results.rivalCareers;
    if (rcar?.enabled && credits.length && f.record.budget > 0) {
      const roi = ((f.record.domestic + f.record.international) / f.record.budget) * rcar.roiPerGross;
      const cast = credits.filter((c) => c.role === 'lead' || c.role === 'co_lead' || c.role === 'supporting').map((c) => ({ personId: c.personId, role: c.role as 'lead' | 'co_lead' | 'supporting' }));
      const changes = drawChanges(ctx, cast as unknown as CastSlot[], [], roi, date, f.record.id, f.record.title)
        .map((c) => ({ ...c, delta: Math.round(c.delta * (rcar.strength ?? 1)) })).filter((c) => c.delta !== 0);
      if (changes.length) {
        play.statChanges = [...play.statChanges, ...changes];
        rivalCareerChanged = true;
      }
    }
  }
  if (rivalCareerChanged) ctx = playContext(ctx, play);
  for (const s of settleStakes(ctx, play, newRecords, now)) {
    if (s.back) { play.cash += s.paid; ledgerYear(play, date.year).spent -= s.paid; }
    const up = s.income! - s.paid;
    play.inbox.push({ id: RIGHTS_IDS + now * 100 + 85 + play.stakes!.indexOf(s) % 5, date, kind: 'deal', title: s.back ? `‘${s.title}’ never opened` : `Our share of ‘${s.title}’`, attention: false,
      body: s.back ? `${studioOf(s.studioId)} has sent our ${moneyText(s.paid)} back.` : `${studioOf(s.studioId)}’s film has opened. Our ${Math.round(s.share * 100)}% cost ${moneyText(s.paid)} and should bring in about ${moneyText(s.income!)}: ${up >= 0 ? `${moneyText(up)} ahead` : `${moneyText(-up)} down`}.` });
  }
  if (newRecords.length) world.films = [...world.films, ...(newRecords as SaveWorld['films'])];
  // Fans and the parts we haven't cast yet, and the one who got away. Its own dice: other news is the same with or without it.
  for (const n of [...campaignNews(ctx, play, world, now), ...[gotAway(ctx, play, newRecords, now)].filter((x): x is FanNews => !!x)])
    say(freshHeadline(ctx.db, new Rng(`${play.saveSeed}:fancast:${n.seed}`), n.key, n.vars, usedNews, '', monthOf(date)), n.refs);
  // Records that fall on opening weekend: the opening itself, and the reviews.
  const recordNews = (kind: 'opening' | 'critic', key: string, show: (v: number) => string | number) => {
    const best = [...newRecords].sort((a, b) => recordValue(b, kind) - recordValue(a, kind))[0];
    const old = standingRecord(pastFilms, kind);
    if (!best || !old || recordValue(best, kind) <= old.value) return;
    say(news(key, {
      title: best.title, studio: studioOf(best.studioId), value: show(recordValue(best, kind)), star: leadOf(best.id),
      old: old.film.title, oldStudio: studioOf(old.film.studioId), oldValue: show(old.value), oldYear: old.film.year,
      years: Math.max(1, yearsBetween({ year: old.film.year, week: old.film.week }, date)),
    }), [best.id, old.film.id]);
  };

  // 6. The chart, and what the trade writes about it.
  const next: Game = { play, world };
  const chart = weekendChart(ctx, next, date);
  for (const id of opened) {
    const p = play.slate.find((x) => x.id === id)!;
    const row = chart.find((c) => c.productionId === id);
    const rank = row?.rank ?? 99;
    const res = p.result!;
    const track = tracked.get(id) ?? res.boxOffice.openingWeekend;
    const vs = Math.round((res.boxOffice.openingWeekend / Math.max(1, track) - 1) * 100);
    const reviews = [...res.reviews].sort((a, b) => b.score - a.score);
    const rave = reviews[0];
    const pan = reviews.at(-1);
    const rival = rivalFor(ctx, play, p);
    const vars = {
      title: p.pitch.script.title, studio: studio.name, rank: row ? rank : 'n/a', weekend: moneyText(res.boxOffice.openingWeekend),
      star: p.cast[0] ? personName(ctx, p.cast[0].personId) : 'the cast', director: personName(ctx, p.directorId),
      tracking: moneyText(track), vs: `${vs >= 0 ? '+' : '−'}${Math.abs(vs)}%`, criticScore: res.criticScore, audienceScore: res.audienceScore,
      critic: rave?.name ?? 'the critics', outlet: rave?.outlet ?? 'the trades', quote: rave?.quote ?? 'No comment.',
      panCritic: pan?.name ?? 'the critics', panOutlet: pan?.outlet ?? 'the trades', panQuote: pan?.quote ?? 'No comment.',
      rival: rival?.film.title ?? '', rivalWeekend: rival ? moneyText(rival.film.opening) : '',
    };
    const tone = rank === 1 || res.boxOffice.openingWeekend > p.costs.production * 0.35 ? 'hit' : rank <= 5 ? 'ok' : 'soft';
    inbox(play, date, 'opening', `Opening weekend: ‘${p.pitch.script.title}’`, memo(`memo_opening_${tone}`, vars), true, id);
    const loud = res.criticScore >= 50 ? rave : pan;
    if (loud) say(news(res.criticScore >= 50 ? 'review_rave' : 'review_pan', { ...vars, critic: loud.name, outlet: loud.outlet, quote: loud.quote, score: loud.score }), [id]);
  }
  recordNews('opening', 'record_opening', moneyText);
  recordNews('critic', 'record_critic', (v) => v);
  const top = chart[0];
  if (top) {
    const rowVars = (row: (typeof chart)[number]) => {
      const made = row.productionId ? play.slate.find((x) => x.id === row.productionId) : undefined;
      const rec = world.films.find((f) => f.id === row.filmId);
      return {
        title: row.title, studio: studioOf(row.studioId), weekend: moneyText(row.weekend), total: moneyText(row.total), weeks: row.weeks, rank: row.rank,
        star: made?.cast[0] ? personName(ctx, made.cast[0].personId) : leadOf(row.filmId),
        genre: (ctx.db.genres[rec?.genre ?? row.genre]?.name ?? 'picture').toLowerCase(),
        drop: row.change === null ? '' : `${Math.round(Math.abs(row.change) * 100)}%`,
        second: chart[1]?.title ?? 'the pack', secondWeekend: chart[1] ? moneyText(chart[1].weekend) : '',
      };
    };
    say(news(top.isNew ? 'number_one_new' : 'number_one', rowVars(top)), [top.filmId]);
    for (const row of chart.slice(1)) {
      // A weekend that is small for what the film cost isn't good news, wherever it landed.
      if (row.isNew && row.rank <= 3) say(news(row.weekend < 0.2 * (world.films.find((f) => f.id === row.filmId)?.budget ?? 0) ? 'soft_opening' : 'big_opening', rowVars(row)), [row.filmId]);
      else if (!row.isNew && row.weeks >= 7 && row.rank <= 4) say(news('legs', rowVars(row)), [row.filmId]);
    }
    // Milestones: a film's running total crosses a round number this weekend.
    const marks = [50e6, 100e6, 150e6, 200e6, 300e6, 400e6, 500e6].map((m) => roundMark(convertMoney(cfg, m, 1985, date.year, 'ticketPrice')));
    // The domestic record, against films whose runs are over (a film still in release has no final total yet).
    const settled = historyFilms(ctx.db, world, play.startYear).filter((f) => absWeek({ year: f.year, week: f.week }) + cfg.pipeline.maxRunWeeks <= now);
    for (const row of chart) {
      const old = standingRecord(settled, 'domestic', row.filmId);
      if (old && row.total >= old.value && row.total - row.weekend < old.value) {
        say(news('record_domestic', {
          ...rowVars(row), old: old.film.title, oldStudio: studioOf(old.film.studioId), oldValue: moneyText(old.value), oldYear: old.film.year,
          years: Math.max(1, yearsBetween({ year: old.film.year, week: old.film.week }, date)),
        }), [row.filmId, old.film.id]);
      }
    }
    for (const row of chart) {
      const crossed = marks.filter((m) => row.total >= m && row.total - row.weekend < m).at(-1);
      if (crossed) say(news('milestone', { ...rowVars(row), mark: `$${Math.round(crossed / 1e6)}M` }), [row.filmId]);
    }
  } else say(news('slow_week', { month: monthOf(date) }));
  // Rivals changing their minds about a planned film: the biggest two this week. Their own dice, as for hype.
  const turns = (play.decisions ?? []).filter((d) => d.week === now && d.by === 'rival' && !newRecords.some((r) => r.id === d.filmId)).sort((a, b) => (ctx.db.planned_films[b.filmId]?.budget ?? 0) - (ctx.db.planned_films[a.filmId]?.budget ?? 0)).slice(0, 2);
  const turnRng = new Rng(`${play.saveSeed}:turns:${now}`);
  for (const d of turns) say(freshHeadline(ctx.db, turnRng, `turn_${d.do}`, { title: d.title, was: d.was ?? '', now: d.now ?? '', studio: studioOf(ctx.db.planned_films[d.filmId]?.studioId ?? '') }, new Set(usedNews), '', monthOf(date)), [d.filmId]);
  // Records held by people and studios. The words have their own dice, so nothing else moves.
  if (cfg.pipeline.peopleRecords) for (const n of peopleRecordNews(ctx, { play, world }, game.world, usedNews)) say(n.text, n.refs);
  for (const rec of newRecords) {
    if (rec.source !== 'background' || rec.budget <= 0) continue;
    if (rec.opening < rec.budget * 0.06 && rec.budget > convertMoney(cfg, 10e6, 1985, date.year, 'productionCost')) {
      say(news('bomb', { title: rec.title, studio: studioOf(rec.studioId), weekend: moneyText(rec.opening), budget: moneyText(rec.budget), star: leadOf(rec.id) }), [rec.id]);
    }
  }

  // 6½. The column: settle what the week proved, then print this week's whispers.
  if (gossip) {
    settleRumors(ctx, play, gossip, now, src.discovered);
    makeRumors(rumorCtx(), gossip);
    compactGossip(ctx, gossip, now);
  }

  // The studio head's own name in the paper, on its own dice.
  if (play.player) {
    for (const f of play.films) if (!src.films.some((x) => x.id === f.id)) { const t = runNews(ctx, play, f); if (t) say(t, f.id ? [f.id] : undefined); }
    if (date.week === 1) { const l = play.ledger.find((x) => x.year === date.year - 1), t = l && yearNews(ctx, play, ledgerProfit(l), l.year); if (t) say(t); }
  }

  // 6¾. The board: goals, the midyear check, the January verdict (information only until step 8).
  if (boardEnabled(ctx)) {
    const board = src.board ? { ...src.board, history: [...src.board.history] } : newBoard(ctx, date.week <= 26 ? date.year - 1 : date.year);
    if (!src.board && date.week > 1 && date.week <= 26) {
      const step: BoardStep = { memos: [] };
      openBoardYear(ctx, play, board, date, step);
      for (const m of step.memos) boardInbox(play, date, m.title, m.body, m.attention, m.strike);
    }
    const step = boardWeek(ctx, play, world, board, date);
    for (const m of step.memos) boardInbox(play, date, m.title, m.body, m.attention, m.strike);
    if (step.fired) {
      const c = board.confidence;
      play.over = { reason: 'fired', date, text: `The board has let you go. Confidence stood at ${c} after the verdict on ${date.year - 1}${ctx.cfg.board.firing === 'warned' ? ', a second year on thin ice' : ''}.` };
      boardInbox(play, date, 'The board has let you go', `${play.over.text} Your desk is being cleared.`, true);
    }
    play.board = board;
  }

  // Scripts back from the reader or the writers.
  if (play.development.some((h) => h.work)) {
    const { development, done } = finishScriptWork(ctx, play, now);
    play.development = development;
    for (const d of done) {
      const t = d.script.pitch.script.title, g = d.script.pitch.coverage;
      if (d.kind === 'notes') inbox(play, date, 'scripts', `Reader’s notes on ‘${t}’`, `A close read of the same draft: it was graded ${d.before}, and the notes say ${g}. This grade is a much better guide.`, true);
      else inbox(play, date, 'scripts', `The new draft of ‘${t}’ is in`, `The last draft was graded ${d.before}. This one comes back ${g}. A grade is still only a reader’s first opinion.`, true);
    }
  }

  // 6⅞. Scripts written to order arrive in development.
  if (play.commissions?.length) {
    const { delivered, waiting } = deliverCommissions(ctx, play, date);
    if (delivered.length) {
      play.commissions = waiting;
      play.development = [...play.development, ...delivered];
      for (const h of delivered) {
        const g = (ctx.db.genres[h.pitch.script.genre]?.name ?? '').toLowerCase();
        const d = h.director ? ctx.db.directors[h.director.id] : undefined;
        inbox(play, date, 'scripts', `Writers' room: ‘${h.pitch.script.title}’ is in`,
          `${h.about ? `The ${g} script about ${joined(h.about.characters.flatMap((id) => poolCharacter(ctx, play, id)?.name ?? []))}` : `The ${g} script`} we commissioned is on your desk, graded ${h.pitch.coverage} by the readers. ${h.pitch.script.logline}${d ? ` Written for ${d.name.first} ${d.name.last}, whose fee is locked if we go ahead.` : ''} It's in development; greenlight it or let it sit.`, true);
      }
    }
  }

  // 6⅞. The studio's own planned films: new projects a year ahead, and ones left too long.
  if (play.planned) {
    const { arrived, lapsed } = projectsWeek(ctx, play);
    if (arrived.length || lapsed.length) play.projects = [...(play.projects ?? []).filter((p) => !lapsed.includes(p)), ...arrived];
    for (const p of arrived) {
      inbox(play, date, 'scripts', `On our slate: ‘${p.pitch.script.title}’`,
        `${p.pitch.script.logline} Planned for ${monthOf(p.release)}, script graded ${p.pitch.coverage}, about ${moneyText(p.budgetNeeded)} to shoot. Greenlight it as it is, change what you like, or pass.`, true);
    }
    for (const p of lapsed) inbox(play, date, 'scripts', `‘${p.pitch.script.title}’ falls through`, `It waited too long for a decision. ${letGo(ctx, play, p.planId)}`, false);
    logDecisions(play, lapsed.map((p) => passed(ctx, play, p.planId, p.pitch.script.title)));
    // Answers to last week's offers for rivals' films, then the films newly open to bids.
    const answers = answerBids(ctx, play);
    if (answers.won.length || answers.lost.length) play.bids = [];
    if (answers.won.length) {
      const joined = joinPeople(world, answers.people);
      world.people = joined.people;
      play.taken = [...(play.taken ?? []), ...answers.won.map((w) => w.film.id)];
      play.projects = [...(play.projects ?? []), ...answers.won.map((w) => w.project)];
    }
    for (const { film, project } of answers.won) {
      logDecisions(play, [{ week: now, by: 'you', do: 'studio', filmId: film.id, title: film.title, was: studioOf(film.studioId), now: studio.name }]);
      play.cash -= project.price;
      ledgerYear(play, date.year).spent += project.price;
      inbox(play, date, 'scripts', `‘${film.title}’ is ours`, `${studioOf(film.studioId)} took ${moneyText(project.price)} for it. ${project.pitch.script.logline} Planned for ${monthOf(project.release)}. It's with our own pictures now.`, true);
    }
    for (const { film, bid } of answers.lost) inbox(play, date, 'scripts', `No deal on ‘${film.title}’`, `${studioOf(film.studioId)} turned down ${moneyText(bid.price)}. It cost us nothing.`, false);
    const before = new Set(openFilms(ctx, src).map((x) => x.film.id));
    const fresh = openFilms(ctx, play).filter((x) => !before.has(x.film.id));
    if (fresh.length) {
      inbox(play, date, 'scripts', fresh.length === 1 ? `‘${fresh[0]!.film.title}’ is open to bids` : `${fresh.length} rival films are open to bids`,
        `${fresh.map((x) => `‘${x.film.title}’ (${studioOf(x.film.studioId)}, script ${x.project.pitch.coverage}, asking ${moneyText(x.ask)})`).join(', ')}. Make an offer on the Projects page.`, !play.slate.some((p) => !p.result) && !play.projects?.length);
    }
  }

  // 7. The desk: a fresh batch of scripts every few weeks (none when submissions are off).
  if (submissionsSetting(ctx, play) === 'off' || slateCovers(ctx, play)) {
    if (play.desk.offers.length) play.desk = { offers: [], arrived: date };
  } else if (now - absWeek(play.desk.arrived) >= cfg.pipeline.pitchDeskEveryWeeks) {
    const offered = offerPitches(ctx, play);
    play.pitchCounter = offered.save.pitchCounter;
    play.desk = { offers: offered.offers, arrived: date };
    const idle = !play.slate.some((p) => !p.result);
    const ranked = [...offered.offers].sort(byGrade);
    inbox(play, date, 'scripts', `${offered.offers.length} new scripts on the desk`, memo('memo_scripts', {
      count: offered.offers.length, titles: listTitles(offered.offers.map((o) => o.pitch.script.title)),
      best: ranked[0]?.pitch.script.title ?? '', grade: ranked[0]?.pitch.coverage ?? '',
      bestGenre: (ctx.db.genres[ranked[0]?.pitch.script.genre ?? '']?.name ?? '').toLowerCase(),
      worst: ranked.at(-1)?.pitch.script.title ?? '', worstGrade: ranked.at(-1)?.pitch.coverage ?? '',
      price: moneyText(ranked[0]?.price ?? 0),
    }), idle);
  }

  // 8. The bank: the credit line, the one bailout, bankruptcy (step 8a; nothing happens while cash stays above zero).
  // Also the first week back above zero, or the weeks below would add up instead of having to run on.
  if (!play.over && (play.cash < 0 || (play.finance?.debt ?? 0) > 0 || (play.finance?.weeksBelow ?? 0) > 0)) {
    const d = difficultyOf(cfg, play.settings);
    const net = netLevel(d);
    const f = financeWeek(cfg, net, studio.tier, date.year, play.cash, play.finance ?? newFinance());
    play.cash = f.cash;
    play.finance = f.state;
    for (const e of f.events) {
      if (e.kind === 'interest') { const l = ledgerYear(play, date.year); l.interest = (l.interest ?? 0) + e.amount; }
      if (e.kind === 'draw' && f.state.debt === e.amount) inbox(play, date, 'money', 'We are drawing on the credit line', `Cash ran short, so the bank covered ${moneyText(e.amount)}. We pay interest on whatever we owe (the line is ${moneyText(creditLimit(cfg, net, studio.tier, date.year))}) and a quarter of any cash we hold goes back to the bank each week until it's cleared.`, true);
      if (e.kind === 'full') inbox(play, date, 'money', 'The credit line is used up', d.net === 'none' || !cfg.difficulty.net[net]!.bailout || f.state.bailoutUsed
        ? `The bank won't lend more. Eight weeks below zero and the studio is finished.` : `The bank won't lend more. If cash stays below zero, the board will have to step in, once.`, true);
      if (e.kind === 'bailout') {
        inbox(play, date, 'money', 'The board bails us out', `The board has put ${moneyText(e.amount)} of fresh capital into the studio. It will not do it twice, and it won't forget it.`, true);
        if (play.board) play.board = { ...play.board, confidence: Math.max(0, Math.round(play.board.confidence - cfg.difficulty.bailoutConfidence * (cfg.board.lossScale ?? 1))) };
      }
      if (e.kind === 'bankrupt') {
        play.over = { reason: 'bankrupt', date, text: `${studio.name} has been below zero for ${cfg.difficulty.bankruptWeeks} weeks with nothing left to borrow. The studio is bankrupt.` };
        inbox(play, date, 'money', 'Bankrupt', `${play.over.text} The receivers arrive on Monday.`, true);
      }
    }
  }
  const left = cfg.difficulty.bankruptWeeks - (play.finance?.weeksBelow ?? 0);
  if (play.cash < 0 && !play.over && left === 4)
    inbox(play, date, 'money', 'Four weeks to save the studio', `We have been below zero for ${cfg.difficulty.bankruptWeeks - left} weeks. Four more and ${studio.name} goes under. Cutting a campaign we have not paid for yet helps, and shelving a film gives back whatever is left of its reserve.${nextMoney(play)}`, true);
  if (play.cash < 0 && !play.over && !play.inbox.some((i) => i.kind === 'money' && now - absWeek(i.date) < 8)) {
    const owed = play.flows.filter((f) => f.amount > 0).reduce((t, f) => t + f.amount, 0);
    inbox(play, date, 'money', 'We are overdrawn', `${memo('memo_broke', { cash: moneyText(-play.cash), owed: moneyText(owed) })}${nextMoney(play)}`, true);
  }

  // 9. Agents write in. Last, with their own dice and memo ids, so an unanswered letter changes nothing.
  const letters = [...play.inbox.filter((i) => i.kind === 'agent').slice(-AGENT_MEMOS), ...play.inbox.filter((i) => i.kind === 'rights' || i.kind === 'story' || i.kind === 'deal' || i.kind === 'awards').slice(-AGENT_MEMOS)];
  play.inbox = play.inbox.filter((i) => i.kind !== 'agent' && i.kind !== 'rights' && i.kind !== 'story' && i.kind !== 'deal' && i.kind !== 'awards');
  if (play.inbox.length > cfg.pipeline.inboxKeep) play.inbox = play.inbox.slice(-cfg.pipeline.inboxKeep);
  play.inbox = [...play.inbox, ...letters].sort((a, b) => absWeek(a.date) - absWeek(b.date));
  if (agentsEnabled(ctx) && !play.over) {
    const s = src.agents ? { ...src.agents, offers: src.agents.offers.map((o) => ({ ...o })), claims: [...src.agents.claims], record: { ...src.agents.record } } : newAgents();
    const letter = agentsWeek(ctx, play, s, date);
    play.agents = s;
    if (letter) {
      play.inbox.push({
        id: AGENT_IDS + now, date, kind: 'agent', title: letter.title, body: letter.body, attention: letter.attention,
        agentId: letter.offer.agentId, offerId: letter.offer.id,
      });
    }
  }
  // 10. Rights: deadlines, lapses and the public domain. Their own dice and memo ids too.
  if (!play.over) {
    holdersYear(ctx, play);
    const dice = new Rng(`${play.saveSeed}:rights:${now}`);
    rightsNews(ctx, play).forEach((n, i) => {
      const memo = rightsMemo(ctx, play, n);
      if (memo) play.inbox.push({ id: RIGHTS_IDS + now * 100 + i, date, kind: 'rights', ...memo });
      const story = rightsHeadline(ctx, play, n);
      if (story) say(freshHeadline(ctx.db, dice, story.key, story.vars, usedNews, '', monthOf(date)));
      if (n.kind === 'lapsed' && n.studioId === play.studioId) dropLapsed(ctx, play, now);
    });
  }
  if (!play.over) marketWeek(ctx, play, world).forEach((n, i) => {
    if (n.title) play.inbox.push({ id: RIGHTS_IDS + now * 100 + 30 + (i % 20), date, kind: 'rights', title: n.title, body: n.body!, attention: !!n.attention });
    if (n.headline) say(freshHeadline(ctx.db, new Rng(`${play.saveSeed}:rightsnews:${now}:${i}`), n.headline.key, n.headline.vars, usedNews, '', monthOf(date)));
  });
  // Deals: reminders, and the ones that end.
  for (const p of diedIn(ctx, now)) {
    const name = personName(ctx, p.id), ours = play.slate.filter((x) => !x.result && x.schedule.wrap > now && (x.directorId === p.id || x.cast.some((c) => c.personId === p.id)));
    const known = 'gender' in p && ctx.db.actors[p.id] ? personStatsAt(ctx.cfg, ctx.db.actors[p.id]!, date, ctx.statChanges).stats.draw ?? 0 : 100;
    if (known >= 40 || ours.length) say(`${name} has died, aged ${date.year - p.birthYear}`, [p.id]);
    for (const x of ours) inbox(play, date, 'production', `${name} has died`, `${name} was ${x.directorId === p.id ? 'directing' : 'in'} ‘${x.pitch.script.title}’, and the shoot isn't finished. Open the film's page to choose who takes over. If you don't, it is finished with what there is.`, true, x.id);
  }
  if (!play.over) contractsWeek(ctx, play).forEach((n, i) => play.inbox.push({ id: RIGHTS_IDS + now * 100 + 80 + i, date, kind: 'deal', personId: n.deal.personId, ...dealMemo(ctx, play, n) }));
  if (!play.over) {
    const signed = rivalSignings(ctx, play, world)[0];
    if (signed) say(freshHeadline(ctx.db, new Rng(`${play.saveSeed}:dealnews:${now}`), 'rival_deal', { star: personName(ctx, signed.personId), studio: ctx.db.studios[signed.studioId]!.name }, usedNews, '', monthOf(date)));
  }
  // Television: this week's episodes, answers and money.
  if (!play.over && tvOn(ctx)) tvWeek(ctx, play, world).forEach((n, i) => {
    if (n.title) play.inbox.push({ id: RIGHTS_IDS + now * 100 + 70 + (i % 10), date, kind: 'tv', title: n.title, body: n.body, attention: n.attention });
    if (n.headline) say(freshHeadline(ctx.db, new Rng(`${play.saveSeed}:tvnews:${now}:${n.showId}`), n.headline.key, { ...n.headline.vars, studio: studio.name }, usedNews, '', monthOf(date)));
  });
  if (!play.over) {
    const news = rivalTvNews(ctx, play);
    for (const n of news) say(freshHeadline(ctx.db, new Rng(`${play.saveSeed}:rivaltvnews:${now}:${n.key}`), n.key, n.vars, usedNews, '', monthOf(date)));
    if (news.length && play.tv?.shows.length) play.inbox.push({ id: RIGHTS_IDS + now * 100 + 68, date, kind: 'tv', title: 'May: the networks have decided', body: 'Who is coming back, who is gone and what is new this autumn is on the Shows page.', attention: false });
  }
  play.slate = linkedSlate(ctx, play, world);
  play.slate = knownSlate(ctx, play, world);
  play.slate = versionSlate(ctx, play, world);
  // 11. Promises to the audience.
  if (!play.over) {
    const dice = new Rng(`${play.saveSeed}:promises:${now}`);
    const { reminded, broken } = promisesWeek(ctx, play);
    const note = (title: string, body: string, attention: boolean, i: number) => play.inbox.push({ id: RIGHTS_IDS + now * 100 + 50 + i, date, kind: 'story', title, body, attention });
    reminded.forEach((x, i) => note(`They are still waiting after ‘${x.title}’`, `We promised more: “${x.text}.” Audiences will wait about another ${Math.round(cfg.story.promises.remindWeeks / 4.33)} months. ${promisePeople(play, x).length ? 'A film with any of its characters keeps the promise.' : 'Keep a character from it on the film’s results page, and put them in a new film.'}`, false, i));
    broken.forEach((x, i) => {
      note(`Nobody is waiting for ‘${x.title}’ any more`, `The story we left open there (“${x.text}”) never went anywhere, and audiences have moved on.`, false, 20 + i);
      say(freshHeadline(ctx.db, dice, 'promise_broken', { title: x.title, studio: studio.name }, usedNews, '', monthOf(date)));
    });
  }
  // 12. Awards season: information only, on its own dice.
  if (!play.over && awardsOn(ctx)) {
    const happened = awardsWeek(ctx, play, world), byId = new Map((happened.length || play.awards?.some((s) => !s.done) ? historyFilms(ctx.db, world, play.startYear) : []).map((f) => [f.id, f]));
    happened.forEach((e, i) => play.inbox.push({ id: RIGHTS_IDS + now * 100 + 90 + (i % 5), date, kind: 'awards', ...awardMemo(ctx, play, byId, e) }));
    if (gossip && byId.size) awardGossip(ctx, play, byId, happened, gossip, { ...rumorCtx(), rng: new Rng(`${play.saveSeed}:awardtalk:${now}`), used: new Set() });
    const dice = new Rng(`${play.saveSeed}:awardnews:${now}`);
    for (const n of [...happened.flatMap((e) => awardStories(ctx, byId, play.saveSeed, e)), ...(byId.size ? raceStories(ctx, play, byId) : [])]) say(freshHeadline(ctx.db, dice, n.key, n.vars, usedNews, '', monthOf(date)), [n.filmId]);
  }
  const events = play.inbox.filter((i) => (i.id >= BOARD_IDS ? absWeek(i.date) === now : i.id >= firstItem));
  void headlines;
  play.cashLog = noteCash(play);
  return { game: next, events, opened, finished };
}

export interface SimReport extends WeekReport {
  weeks: number;
  /** Why it stopped. */
  reason: string;
}

/** Play weeks until something needs the player (or the cap). Reports everything that happened. */
/**
 * Play weeks until something needs the player: an inbox item marked for attention. `stopOn`, when
 * given, narrows which kinds of item stop the sim (the player's Options); it never adds stops.
 */
export function simUntil(base: SimContext, game: Game, maxWeeks = base.cfg.pipeline.simUntilMaxWeeks, stopOn?: ReadonlySet<InboxKind>, also: { /** Stop this many weeks before a film of ours opens. */ before?: number; /** Leave trouble on set to the line producer when no answer costs this much. */ leaveUnder?: number } = {}): SimReport {
  let g = game;
  const events: InboxItem[] = [];
  const opened: string[] = [];
  const finished: string[] = [];
  for (let w = 1; w <= maxWeeks; w++) {
    const r = advanceWeek(base, g);
    g = r.game;
    events.push(...r.events);
    opened.push(...r.opened);
    finished.push(...r.finished);
    if (g.play.over) return { game: g, events, opened, finished, weeks: w, reason: g.play.over.text };
    const small = (e: InboxItem) => {
      const p = also.leaveUnder && e.kind === 'production' ? g.play.slate.find((x) => x.id === e.filmId) : undefined, open = p ? openIncidents(g.play, p) : [];
      return !!p && open.length > 0 && open.every((i) => incidentChoices(playContext(base, g.play), i, incidentFilm(p)).every((c) => c.cost < also.leaveUnder!));
    };
    const stop = r.events.find((e) => e.attention && (!stopOn || stopOn.has(e.kind)) && !small(e));
    if (stop) return { game: g, events, opened, finished, weeks: w, reason: stop.title };
    const soon = also.before ? g.play.slate.find((p) => !p.result && absWeek(p.release) - absWeek(g.play.date) === also.before) : undefined;
    if (soon) return { game: g, events, opened, finished, weeks: w, reason: `‘${soon.pitch.script.title}’ opens in ${also.before === 1 ? 'a week' : `${also.before} weeks`}` };
  }
  return { game: g, events, opened, finished, weeks: maxWeeks, reason: `${maxWeeks} weeks passed` };
}

/**
 * The step-5 film desk on top of the weekly game: greenlight, then play weeks until the film opens.
 * Returns the film's full result for the premiere screen.
 */
export function quickRelease(base: SimContext, game: Game, c: FilmChoices): { game: Game; result: StoredResult; production: Production } {
  const gl = greenlight(base, game, c);
  let g = gl.game;
  const r = absWeek(c.release);
  while (absWeek(g.play.date) < r && !g.play.over) g = advanceWeek(base, g).game;
  const p = g.play.slate.find((x) => x.id === gl.production.id)!;
  return { game: g, result: p.result!, production: p };
}

/** The cast slots of a production that were on the poster (leads, else voices). */
export const billed = (cast: CastSlot[]) => {
  const leads = cast.filter((c) => c.role === 'lead');
  return leads.length ? leads : cast.filter((c) => c.role === 'voice').length ? cast.filter((c) => c.role === 'voice') : cast;
};
