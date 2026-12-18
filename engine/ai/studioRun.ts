import type { Actor, Director } from '../model/entities';
import type { FilmRecord, StatChange } from '../model/world';
import type { Rng } from '../rng/rng';
import { indexStatChanges } from '../sim/aging';
import { generateBackgroundSlate, type BackgroundFilm } from '../sim/background';
import { convertMoney } from '../sim/economy';
import { simulateFilm } from '../sim/film';
import type { SimContext } from '../sim/quality';
import { generateTalent, withTalent } from '../world/talent';
import { absWeek, fromAbsWeek, planFilm, type BotSkill } from './bots';

/**
 * Runs one studio for many years with a bot making every decision.
 * Money moves on the dates it would really move: production and fees at greenlight,
 * marketing just before release, theatrical rentals a few weeks after release,
 * home video and TV months later.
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
  /** Return the world this run built (people, stat changes, every film), e.g. to build a save from it. */
  keepWorld?: boolean;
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
}

export interface StudioRun {
  options: StudioRunOptions;
  startCash: number;
  films: RunFilm[];
  years: RunYear[];
  /** Out of business: cash could not fund a single film for a whole year. */
  broke: boolean;
  brokeYear?: number;
  endCashReal: number;
  /**
   * Everything a save would have to keep from this run: people generated during it, every
   * permanent stat change, and every film released (the studio's and its rivals').
   */
  world?: { actors: Actor[]; directors: Director[]; statChanges: StatChange[]; films: FilmRecord[] };
}

export function runStudio(baseCtx: SimContext, rng: Rng, opts: StudioRunOptions): StudioRun {
  const cfg = baseCtx.cfg;
  const studio = baseCtx.db.studios[opts.studioId];
  if (!studio) throw new Error(`unknown studio ${opts.studioId}`);
  const s = cfg.studioSim;
  const fromYear = baseCtx.currencyYears[opts.studioId.split(':')[0]!] ?? cfg.economy.baseYear;
  const real = (amount: number, year: number) => convertMoney(cfg, amount, year, opts.startYear, 'productionCost');
  const startCash = Math.round(convertMoney(cfg, studio.cash, fromYear, opts.startYear, 'productionCost'));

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
  const films: RunFilm[] = [];
  const released: FilmRecord[] = [];
  const profitByYear = new Map<number, number>();
  const costByYear = new Map<number, number>();
  const revenueByYear = new Map<number, number>();
  const bump = (m: Map<number, number>, y: number, v: number) => m.set(y, (m.get(y) ?? 0) + v);
  const releasesByYear = new Map<number, number>();
  const years: RunYear[] = [];
  let cash = startCash;
  let broke = false;
  let brokeYear: number | undefined;
  let yearsWithoutFilm = 0;
  const slots = s.filmsPerYear[studio.tier];
  const endYear = opts.startYear + opts.years;

  for (let year = opts.startYear; year < endYear + 1 && !broke; year++) {
    if (g && year > opts.startYear) {
      addTalent(year, g.newActorsPerYear, 0, 18, 26, `y${year}a`);
      addTalent(year, 0, g.newDirectorsPerYear, 28, 38, `y${year}d`);
    }
    ctx = { ...ctx, statChanges: indexStatChanges(changes) };
    const greenlightWeeks = year < endYear ? Array.from({ length: slots }, (_, i) => 1 + Math.floor((i * 52) / slots)) : [];
    let greenlit = 0;
    const overhead = year < endYear ? convertMoney(cfg, s.overheadPerYear[studio.tier], cfg.economy.baseYear, year, 'productionCost') : 0;
    bump(profitByYear, year, -overhead);
    bump(costByYear, year, overhead);
    for (let week = 1; week <= 52; week++) {
      const now = absWeek({ year, week });
      cash -= overhead / 52;
      cash += flows.get(now) ?? 0;
      flows.delete(now);
      committed -= commitments.get(now) ?? 0;
      commitments.delete(now);

      for (const gw of greenlightWeeks) {
        if (gw !== week) continue;
        const plan = planFilm({ ctx, studioId: studio.id, date: { year, week }, available: cash - committed, busyUntil, calendar, rng }, opts.skill, rng);
        if (!plan) continue;
        const rel = plan.input.release.date;
        const competitors = calendar(rel.year).filter((c) => Math.abs(c.record.week - rel.week) <= 3);
        const r = simulateFilm(ctx, { ...plan.input, competitors }, rng);
        greenlit++;
        for (const c of plan.input.plan.cast) busyUntil.set(c.personId, now + s.personBusyWeeks);
        busyUntil.set(plan.input.plan.directorId, now + s.personBusyWeeks);
        changes.push(...r.statChanges);
        released.push(r.record);

        const relWeek = absWeek(rel);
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
      }
    }
    if (year < endYear) {
      yearsWithoutFilm = greenlit === 0 ? yearsWithoutFilm + 1 : 0;
      years.push({
        year, releases: releasesByYear.get(year) ?? 0, profit: profitByYear.get(year) ?? 0,
        cost: costByYear.get(year) ?? 0, revenue: revenueByYear.get(year) ?? 0,
        cash: Math.round(cash), cashReal: Math.round(real(cash, year)),
      });
      if (yearsWithoutFilm >= 1) {
        broke = true;
        brokeYear = year;
      }
    }
  }
  // Money still owed after the last year (late releases' revenue) counts toward the final cash.
  for (const [, amount] of flows) cash += amount;
  const lastYear = years.at(-1)?.year ?? opts.startYear;
  if (!opts.keepWorld) return { options: opts, startCash, films, years, broke, brokeYear, endCashReal: Math.round(real(cash, lastYear)) };
  const rivals = [...slates.entries()].filter(([y]) => y >= opts.startYear && y <= lastYear).flatMap(([, x]) => x.map((c) => c.record));
  return {
    options: opts, startCash, films, years, broke, brokeYear, endCashReal: Math.round(real(cash, lastYear)),
    world: { ...generated, statChanges: changes, films: [...released, ...rivals] },
  };
}

export { fromAbsWeek };
