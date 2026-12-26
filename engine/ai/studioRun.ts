import { withScarceStars } from '../world/universe';
import { firingDue } from '../sim/board';
import { bookedUntil } from '../play/desk';
import { difficultyConfig, netLevel, type Difficulty } from '../play/difficulty';
import { financeWeek, newFinance } from '../sim/finance';
import type { Actor, Director } from '../model/entities';
import type { FilmRecord, StatChange } from '../model/world';
import { Rng } from '../rng/rng';
import { indexStatChanges } from '../sim/aging';
import { generateBackgroundSlate, type BackgroundFilm } from '../sim/background';
import { convertMoney } from '../sim/economy';
import { simulateFilm } from '../sim/film';
import type { SimContext } from '../sim/quality';
import { generateTalent, withTalent } from '../world/talent';
import { absWeek, fromAbsWeek, planFilm, type BotPlan, type BotSkill } from './bots';
import { judgeYear, newBoard, typicalOpenings, openYear, strikeOne, type BoardYear } from '../sim/board';
import { actorsFreeAt, filmCap, scheduleFor } from '../play/schedule';
import {
  botIncidentChoice, contingencyFor, incidentChoices, incidentsEnabled, lateIncident, postEnabled, productionEffect, resolveIncident, rollIncidents,
  rollPostEvents, screeningGap, type Incident, type IncidentPolicy,
} from '../play/incidents';

/**
 * Runs one studio for many years with a bot making every decision.
 * Money moves on the dates it would really move: production and fees at greenlight,
 * marketing just before release, theatrical rentals a few weeks after release,
 * home video and TV months later.
 *
 * Production runs on the weekly game's schedules (engine/play/schedule.ts): each film opens no
 * earlier than the end of its post-production, actors are booked to the wrap (at least
 * personBusyWeeks), the director to the end of post, and the studio has at most its tier's
 * number of films between greenlight and release. A greenlight slot that finds the studio full
 * is skipped, as a player at the limit would wait.
 */

export interface StudioRunOptions {
  studioId: string;
  skill: BotSkill;
  startYear: number;
  years: number;
  /** Add a generated talent pool plus yearly newcomers (recommended: the sample data alone is too small). */
  generatedTalent?: {
    actors: number; directors: number; newActorsPerYear: number; newDirectorsPerYear: number;
    /** Use only generated people, leaving out the packs' own (keeps eras comparable for balancing). */
    only?: boolean;
  };
  /**
   * Live production problems (when production.incidents.enabled): how the bot handles them. Defaults to
   * its skill (random and beginner take the line producer's call, competent and expert weigh fixes).
   */
  incidentPolicy?: IncidentPolicy;
  /** Return the world this run built (people, stat changes, every film), e.g. to build a save from it. */
  keepWorld?: boolean;
  /**
   * Play under the weekly game's difficulty rules (step 8a): its balance changes, the safety net, the
   * bailout, bankruptcy and firing. A career then ends only by bankruptcy or firing (not by a year
   * without a film). Without it the runner keeps its old rules.
   */
  difficulty?: Difficulty;
}

export interface RunFilm {
  year: number;
  week: number;
  title: string;
  genre: string;
  coverage: string;
  scriptQuality: number;
  quality: number;
  criticScore: number;
  audienceScore: number;
  leadDraw: number;
  /** Production + fees + marketing. */
  cost: number;
  production: number;
  fees: number;
  marketing: number;
  directorExecution: number;
  domestic: number;
  international: number;
  opening: number;
  theatrical: number;
  ancillary: number;
  revenue: number;
  profit: number;
  roi: number;
  verdict: string;
  inspired: boolean;
}

export interface RunYear {
  year: number;
  /** Films released this year. */
  releases: number;
  /** Sum of the profit of films released this year, minus overhead. */
  profit: number;
  /** Costs and revenue of films released this year (overhead is in cost). */
  cost: number;
  revenue: number;
  /** Cash at year end, in that year's dollars and in start-year dollars. */
  cash: number;
  cashReal: number;
  /** Lowest cash during the year. */
  cashLow: number;
}

export interface StudioRun {
  options: StudioRunOptions;
  startCash: number;
  films: RunFilm[];
  years: RunYear[];
  /** Board goals and verdicts per year (the bots don't read them; for calibration). */
  board: BoardYear[];
  /** Out of business: cash could not fund a single film for a whole year (or, with difficulty, bankrupt or fired). */
  broke: boolean;
  brokeYear?: number;
  /** With difficulty: the year of the board's bailout, of bankruptcy, of being fired. */
  bailoutYear?: number;
  bankruptYear?: number;
  firedYear?: number;
  endCashReal: number;
  /**
   * Everything a save would have to keep from this run: people generated during it, every
   * permanent stat change, and every film released (the studio's and its rivals').
   */
  world?: { actors: Actor[]; directors: Director[]; statChanges: StatChange[]; films: FilmRecord[] };
}

export function runStudio(packCtx: SimContext, rng: Rng, opts: StudioRunOptions): StudioRun {
  const diff = opts.difficulty;
  const baseCtx: SimContext = diff ? { ...(diff.stars === 'scarce' ? withScarceStars(packCtx) : packCtx), cfg: difficultyConfig(packCtx.cfg, diff) } : packCtx;
  const cfg = baseCtx.cfg;
  const studio = baseCtx.db.studios[opts.studioId];
  if (!studio) throw new Error(`unknown studio ${opts.studioId}`);
  const s = cfg.studioSim;
  const fromYear = baseCtx.currencyYears[opts.studioId.split(':')[0]!] ?? cfg.economy.baseYear;
  const real = (amount: number, year: number) => convertMoney(cfg, amount, year, opts.startYear, 'productionCost');
  const startCash = Math.round(convertMoney(cfg, studio.cash, fromYear, opts.startYear, 'productionCost') * (diff?.cash ?? 1));
  let finance = newFinance();
  let bailoutYear: number | undefined, bankruptYear: number | undefined, firedYear: number | undefined;

  // Talent: generated pool at the start, newcomers each year.
  const g = opts.generatedTalent;
  let ctx: SimContext = g?.only ? { ...baseCtx, db: { ...baseCtx.db, actors: {}, directors: {} } } : baseCtx;
  const generated = { actors: [] as Actor[], directors: [] as Director[] };
  const addTalent = (year: number, actors: number, directors: number, minAge: number, maxAge: number, batch: string) => {
    const people = generateTalent(ctx, rng, { year, minAge, maxAge, batch, actors, directors });
    generated.actors.push(...people.actors);
    generated.directors.push(...people.directors);
    ctx = withTalent(ctx, people);
  };
  if (g) addTalent(opts.startYear, g.actors, g.directors, 18, 70, `y${opts.startYear}`);

  // Rival releases, generated once per year and shared by every film in it.
  const slates = new Map<number, BackgroundFilm[]>();
  const slate = (year: number) => {
    let x = slates.get(year);
    if (!x) {
      x = generateBackgroundSlate(ctx, rng, { year, fromWeek: 1, toWeek: 52, excludeStudioId: studio.id });
      slates.set(year, x);
    }
    return x;
  };
  /** Competitors as seen from a given year: neighbours' films shifted so weeks line up across New Year. */
  const calendar = (year: number): BackgroundFilm[] => [
    ...slate(year - 1).filter((c) => c.record.week > 48).map((c) => ({ ...c, record: { ...c.record, week: c.record.week - 52 } })),
    ...slate(year),
    ...slate(year + 1).filter((c) => c.record.week < 5).map((c) => ({ ...c, record: { ...c.record, week: c.record.week + 52 } })),
  ];

  const flows = new Map<number, number>(); // absolute week → cash in (+) or out (−)
  const addFlow = (week: number, amount: number) => flows.set(week, (flows.get(week) ?? 0) + amount);
  let committed = 0; // future outflows already promised (marketing of greenlit films)
  const commitments = new Map<number, number>();

  const changes: StatChange[] = [];
  const busyUntil = new Map<string, number>();
  const opening: number[] = []; // release weeks of films greenlit and not yet out
  const cap = filmCap(baseCtx, studio);
  const films: RunFilm[] = [];
  const released: FilmRecord[] = [];
  const profitByYear = new Map<number, number>();
  const costByYear = new Map<number, number>();
  const revenueByYear = new Map<number, number>();
  const bump = (m: Map<number, number>, y: number, v: number) => m.set(y, (m.get(y) ?? 0) + v);
  const releasesByYear = new Map<number, number>();
  const years: RunYear[] = [];
  let cash = startCash;
  const board = newBoard(ctx, opts.startYear);
  board.cushion = { cash: startCash, year: opts.startYear };
  let cashLow = cash;
  let broke = false;
  let brokeYear: number | undefined;
  let yearsWithoutFilm = 0;
  const slots = s.filmsPerYear[studio.tier];
  const endYear = opts.startYear + opts.years;

  /** Greenlight a planned film on absolute week `now` and simulate it to its results. */
  const greenlight = (plan: BotPlan, now: number, year: number, week: number) => {
    let rel = plan.input.release.date;
    let production;
    let marketingWaste = 0;
    let readyAt = scheduleFor(ctx, plan.input.plan.script, now).ready;
    if (incidentsEnabled(ctx) || postEnabled(ctx)) {
      // The shoot's problems (and, with step 3, its delays and test screening), decided on the spot by the
      // bot's policy. Their own streams, so the rest of the run is unchanged.
      const p = plan.input.plan;
      const film = { budget: p.budget, directorId: p.directorId, cast: p.cast, greenlit: { year, week } };
      const policy: IncidentPolicy = opts.incidentPolicy ?? (opts.skill === 'competent' || opts.skill === 'expert' ? opts.skill : 'default');
      const sc = scheduleFor(ctx, p.script, now);
      const state = JSON.stringify(rng.state());
      const id = `run.${films.length}`;
      const incidents: Incident[] = incidentsEnabled(ctx)
        ? rollIncidents(ctx, p, sc, new Rng(`${state}:incidents`), id).map((i) => resolveIncident(ctx, i, botIncidentChoice(ctx, i, film, policy), film, i.week))
        : [];
      if (postEnabled(ctx)) {
        const post = rollPostEvents(ctx, p, sc, new Rng(`${state}:post`), id);
        for (const e of post) if (e.kind !== 'screening') { readyAt += e.weeks ?? 0; incidents.push(resolveIncident(ctx, e, 'noted', film, e.week)); }
        const scr = post.find((e) => e.kind === 'screening')!;
        const screening = { ...scr, gap: screeningGap(ctx, incidents) };
        const done = resolveIncident(ctx, screening, botIncidentChoice(ctx, screening, film, policy), film, scr.week);
        incidents.push(done);
        readyAt += incidentChoices(ctx, done, film).find((x) => x.id === done.choice)?.weeks ?? 0;
        const relW = absWeek(rel);
        if (readyAt > relW) {
          // Decided when the screening's fixes are known, near the end of post.
          const decided = Math.max(now, readyAt - ctx.cfg.production.post.screening.weeksBeforeReady);
          const late = lateIncident(ctx, id, 1, decided, readyAt - relW, p.script.genre, decided >= relW - s.marketingWeeksBefore, plan.input.release.marketing, p.directorId);
          const d = resolveIncident(ctx, late, botIncidentChoice(ctx, late, film, policy), film, decided);
          incidents.push(d);
          if (d.choice === 'move') { rel = fromAbsWeek(readyAt); marketingWaste = late.waste ?? 0; }
          else readyAt = relW;
        }
      }
      const used = incidents.reduce((t, i) => t + (i.cost ?? 0), 0);
      const held = incidentsEnabled(ctx) ? contingencyFor(ctx, p.budget) : 0;
      production = { ...productionEffect(incidents), costAdjust: used - held + marketingWaste };
    }
    const competitors = calendar(rel.year).filter((c) => Math.abs(c.record.week - rel.week) <= 3);
    const input = { ...plan.input, release: { date: rel, marketing: plan.input.release.marketing - marketingWaste } };
    const r = simulateFilm(ctx, { ...input, competitors, ...(production ? { production } : {}) }, rng);
    const sc = scheduleFor(ctx, plan.input.plan.script, now);
    for (const c of plan.input.plan.cast) busyUntil.set(c.personId, bookedUntil(ctx, c.role, now, actorsFreeAt(ctx, sc, now)));
    busyUntil.set(plan.input.plan.directorId, Math.max(sc.ready, readyAt));
    changes.push(...r.statChanges);
    released.push(r.record);

    const relWeek = absWeek(rel);
    opening.push(relWeek);
    cash -= r.costs.script + r.costs.production + r.costs.feesTotal;
    const mWeek = Math.max(now + 1, relWeek - s.marketingWeeksBefore);
    addFlow(mWeek, -r.costs.marketing);
    committed += r.costs.marketing;
    commitments.set(mWeek, (commitments.get(mWeek) ?? 0) + r.costs.marketing);
    addFlow(relWeek + s.theatricalPayoutWeeks, r.revenueSplit.theatrical);
    addFlow(relWeek + s.ancillaryPayoutWeeks, r.revenueSplit.ancillary);

    bump(profitByYear, rel.year, r.profit);
    bump(costByYear, rel.year, r.costs.total);
    bump(revenueByYear, rel.year, r.revenue);
    releasesByYear.set(rel.year, (releasesByYear.get(rel.year) ?? 0) + 1);
    films.push({
      year: rel.year, week: rel.week, title: r.title, genre: plan.input.plan.script.genre,
      coverage: plan.pitch.coverage, scriptQuality: plan.input.plan.script.quality, quality: r.finalQuality,
      criticScore: r.criticScore, audienceScore: r.audienceScore,
      leadDraw: r.leadDraw,
      cost: r.costs.total, production: r.costs.production, fees: r.costs.feesTotal, marketing: r.costs.marketing,
      directorExecution: r.quality.directorExecution, domestic: r.boxOffice.domestic, international: r.boxOffice.international,
      opening: r.boxOffice.openingWeekend, theatrical: r.revenueSplit.theatrical, ancillary: r.revenueSplit.ancillary,
      revenue: r.revenue, profit: r.profit, roi: r.roi, verdict: r.verdict,
      inspired: r.quality.performances.some((p) => p.inspired),
    });
  };

  const pending: { plan: BotPlan; at: number }[] = [];
  for (let year = opts.startYear; year < endYear + 1 && !broke; year++) {
    if (g && year > opts.startYear) {
      addTalent(year, g.newActorsPerYear, 0, 18, 26, `y${year}a`);
      addTalent(year, 0, g.newDirectorsPerYear, 28, 38, `y${year}d`);
    }
    ctx = { ...ctx, statChanges: indexStatChanges(changes) };
    const greenlightWeeks = year < endYear ? Array.from({ length: slots }, (_, i) => 1 + Math.floor((i * 52) / slots)) : [];
    let greenlit = 0;
    if (year < endYear) {
      openYear(ctx, board, studio, year, `${opts.studioId}:${opts.startYear}:${opts.skill}:${JSON.stringify(rng.state())}`, cash);
      // The bots don't strike: the board drops its least important goal itself.
      Object.assign(board, strikeOne(board.proposed));
    }
    cashLow = cash;
    const overhead = year < endYear ? convertMoney(cfg, s.overheadPerYear[studio.tier], cfg.economy.baseYear, year, 'productionCost') : 0;
    bump(profitByYear, year, -overhead);
    bump(costByYear, year, overhead);
    for (let week = 1; week <= 52; week++) {
      const now = absWeek({ year, week });
      cash -= overhead / 52;
      cash += flows.get(now) ?? 0;
      flows.delete(now);
      if (diff && !broke && (cash < 0 || finance.debt > 0)) {
        const f = financeWeek(cfg, netLevel(diff), studio.tier, year, cash, finance);
        cash = f.cash;
        finance = f.state;
        for (const e of f.events) {
          if (e.kind === 'interest') { bump(profitByYear, year, -e.amount); bump(costByYear, year, e.amount); }
          if (e.kind === 'bailout') { bailoutYear = year; board.confidence = Math.max(0, Math.round(board.confidence - cfg.difficulty.bailoutConfidence * (cfg.board.lossScale ?? 1))); }
          if (e.kind === 'bankrupt') { broke = true; brokeYear = year; bankruptYear = year; }
        }
        if (broke) break;
      }
      cashLow = Math.min(cashLow, cash);
      committed -= commitments.get(now) ?? 0;
      commitments.delete(now);

      for (let i = pending.length - 1; i >= 0; i--) {
        const h = pending[i]!;
        if (h.at !== now) continue;
        pending.splice(i, 1);
        committed -= h.plan.cost;
        greenlight(h.plan, now, year, week);
      }
      for (const gw of greenlightWeeks) {
        if (gw !== week) continue;
        const inProgress = opening.filter((w) => w > now).length + pending.length;
        if (inProgress >= cap) { greenlit++; continue; } // full: not a pass, the studio is busy
        const plan = planFilm({ ctx, studioId: studio.id, date: { year, week }, available: cash - committed, busyUntil, calendar, rng, holdForTiming: true }, opts.skill, rng);
        if (!plan) continue;
        greenlit++;
        if (plan.greenlightDelay > 0) {
          // Held for timing: the people are attached now and the money set aside until the greenlight.
          const at = now + plan.greenlightDelay;
          pending.push({ plan, at });
          committed += plan.cost;
          const sc = scheduleFor(ctx, plan.input.plan.script, at);
          for (const c of plan.input.plan.cast) busyUntil.set(c.personId, bookedUntil(ctx, c.role, at, actorsFreeAt(ctx, sc, at)));
          busyUntil.set(plan.input.plan.directorId, sc.ready);
        } else greenlight(plan, now, year, week);
      }
    }
    if (year < endYear) {
      yearsWithoutFilm = greenlit === 0 ? yearsWithoutFilm + 1 : 0;
      years.push({
        year, releases: releasesByYear.get(year) ?? 0, profit: profitByYear.get(year) ?? 0,
        cost: costByYear.get(year) ?? 0, revenue: revenueByYear.get(year) ?? 0,
        cash: Math.round(cash), cashReal: Math.round(real(cash, year)), cashLow: Math.round(cashLow),
      });
      const rivalBest = typicalOpenings(slate(year).map((f) => f.record), studio.id);
      judgeYear(ctx, board, {
        profit: profitByYear.get(year) ?? 0, releases: releasesByYear.get(year) ?? 0, cashLow,
        films: films.filter((f) => f.year === year).map((f) => ({ genre: f.genre, profit: f.profit, domestic: f.domestic, opening: f.opening, critic: f.criticScore })),
        rivalBest,
      });
      if (diff) {
        // The weekly game's firing rule.
        const rule = cfg.board.firing;
        if (!broke && cfg.board.enabled && rule !== 'never') {
          const due = firingDue(ctx, board, { cash, year });
          if (due === 'fire') { broke = true; brokeYear = year; firedYear = year; }
          else if (due === 'warn') board.thinIce = true;
          else delete board.thinIce;
        }
      } else if (yearsWithoutFilm >= 1) {
        broke = true;
        brokeYear = year;
      }
    }
  }
  // Money still owed after the last year (late releases' revenue) counts toward the final cash.
  for (const [, amount] of flows) cash += amount;
  const lastYear = years.at(-1)?.year ?? opts.startYear;
  if (!opts.keepWorld) return { options: opts, startCash, films, years, board: board.history, broke, brokeYear, bailoutYear, bankruptYear, firedYear, endCashReal: Math.round(real(cash, lastYear)) };
  const rivals = [...slates.entries()].filter(([y]) => y >= opts.startYear && y <= lastYear).flatMap(([, x]) => x.map((c) => c.record));
  return {
    options: opts, startCash, films, years, board: board.history, broke, brokeYear, bailoutYear, bankruptYear, firedYear, endCashReal: Math.round(real(cash, lastYear)),
    world: { ...generated, statChanges: changes, films: [...released, ...rivals] },
  };
}

export { fromAbsWeek };
