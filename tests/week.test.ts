import { describe, expect, it } from 'vitest';
import {
  absWeek, actorOptions, advanceWeek, bookingClash, defaultBalance, draftPlan, earliestRelease, fromAbsWeek, frontPage, gameContext,
  greenlight, greenlightCosts, scheduleFor, greenlightProblems, ledgerProfit, playContext, quickRelease, readSaveFile, restoreSave, simplePlan,
  simUntil, stageOf, startGame, tidyTitle, titleWords, freshHeadline, Rng, toSaveFile, trackingFor, unavailable, weekendChart, type Game, type SimContext,
} from '../engine';
import { loadBase } from './helpers';

const { db, currencyYears } = await loadBase();
// Step 3's delays are tested in post.test.ts; here the film keeps the schedule it was greenlit with.
const packBase: SimContext = { cfg: { ...defaultBalance, production: { ...defaultBalance.production, post: { ...defaultBalance.production.post, enabled: false } } }, db, currencyYears };
const STUDIO = 'base:studio.ninth_circle';
const ctxOf = (g: Game) => playContext(gameContext(packBase, g.world), g.play);

function weeks(g: Game, n: number) {
  for (let i = 0; i < n; i++) g = advanceWeek(gameContext(packBase, g.world), g).game;
  return g;
}

/** A game with one film greenlit on day one. */
function withFilm(seed = 'wk') {
  const g0 = startGame(packBase, STUDIO, 1985, seed);
  const plan = simplePlan(ctxOf(g0), g0.play)!;
  const { game, production } = greenlight(packBase, g0, plan);
  return { g0, plan, game, production };
}

/** Play a game for `years` with the simple bot keeping up to `slate` films in production. */
function playYears(seed: string, years: number, slate = 3) {
  let g = startGame(packBase, STUDIO, 1985, seed);
  const end = absWeek({ year: 1985 + years, week: 10 });
  while (absWeek(g.play.date) < end && !g.play.over) {
    const base = gameContext(packBase, g.world);
    if (g.play.slate.filter((p) => !p.result).length < slate) {
      const plan = simplePlan(playContext(base, g.play), g.play);
      if (plan) g = greenlight(base, g, plan).game;
    }
    g = advanceWeek(base, g).game;
  }
  return g;
}

describe('weekly game: starting out', () => {
  it('opens with scripts on the desk, a welcome memo, and rivals already shooting', () => {
    const g = startGame(packBase, STUDIO, 1985, 'start');
    expect(g.play.desk.offers.length).toBeGreaterThanOrEqual(3);
    expect(g.play.inbox[0]!.kind).toBe('welcome');
    expect(g.play.bookings.length).toBeGreaterThan(0);
    expect(g.play.bookings.every((b) => b.studioId !== STUDIO)).toBe(true);
  });

  it('is reproducible from the seed', () => {
    const a = weeks(withFilm('same').game, 40);
    const b = weeks(withFilm('same').game, 40);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});

describe('weekly game: several projects at once', () => {
  it('runs three films side by side, in different stages, and releases all of them', () => {
    let g = startGame(packBase, STUDIO, 1985, 'multi');
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      if (i) g = weeks(g, 6); // stagger them so they sit in different stages
      // Some weeks the desk has nothing worth making: wait for a script, but not for long.
      let plan = simplePlan(ctxOf(g), g.play)!;
      for (let k = 0; !plan && k < 6; k++) { g = weeks(g, 1); plan = simplePlan(ctxOf(g), g.play)!; }
      expect(plan, `film ${i + 1} has a plan`).toBeTruthy();
      const r = greenlight(packBase, g, plan);
      g = r.game;
      ids.push(r.production.id);
    }
    const live = g.play.slate.filter((p) => !p.result);
    expect(live.length).toBe(3);
    expect(new Set(live.map((p) => stageOf(ctxOf(g), p, g.play.date))).size).toBeGreaterThan(1);
    // Nobody directs or leads two of them at once (smaller parts may overlap).
    const people = live.flatMap((p) => [p.directorId, ...p.cast.filter((c) => c.role === 'lead' || c.role === 'co_lead' || c.role === 'voice').map((c) => c.personId)]);
    expect(new Set(people).size).toBe(people.length);
    g = weeks(g, 80);
    for (const id of ids) expect(g.play.films.some((f) => f.id === id), `film ${id} released and closed its run`).toBe(true);
  });
});

describe('weekly game: greenlight', () => {
  it('pays script, budget and fees now, books the people, and schedules the campaign', () => {
    const { g0, plan, game, production } = withFilm();
    const costs = greenlightCosts(ctxOf(g0), g0.play, plan);
    expect(game.play.cash).toBeCloseTo(g0.play.cash - costs.upfront, 0);
    expect(game.play.slate).toHaveLength(1);
    const people = [plan.directorId, ...plan.cast.map((c) => c.personId)];
    for (const id of people) expect(game.play.bookings.some((b) => b.personId === id && b.filmId === production.id)).toBe(true);
    const flow = game.play.flows.find((f) => f.filmId === production.id)!;
    expect(flow.kind).toBe('marketing');
    expect(flow.amount).toBe(-plan.marketing);
    expect(flow.week).toBe(absWeek(plan.release) - defaultBalance.studioSim.marketingWeeksBefore);
    expect(game.play.desk.offers.some((o) => o.pitch.script.id === plan.pitch.script.id)).toBe(false);
  });

  it('refuses busy people, too-early dates and films it cannot pay for', () => {
    const { game, plan } = withFilm();
    const ctx = ctxOf(game);
    const other = game.play.desk.offers[0]!;
    // The director is now busy on the first film.
    const second = { ...plan, pitch: other.pitch, budget: other.budgetNeeded };
    expect(greenlightProblems(packBase, game.play, second).join(' ')).toMatch(/busy/);
    const early = { ...plan, release: fromAbsWeek(absWeek(game.play.date) + 5) };
    expect(greenlightProblems(packBase, { ...game.play, bookings: [] }, early).join(' ')).toMatch(/too soon/);
    expect(greenlightProblems(packBase, { ...game.play, bookings: [], cash: 1000 }, plan).join(' ')).toMatch(/Not enough cash/);
    expect(absWeek(earliestRelease(ctx, game.play, plan.pitch.script))).toBe(scheduleFor(ctx, plan.pitch.script, absWeek(game.play.date)).ready);
  });

  it('marks people booked elsewhere as unavailable on the desk', () => {
    const { game, plan } = withFilm();
    const ctx = ctxOf(game);
    const offer = game.play.desk.offers[0]!;
    const opts = actorOptions(ctx, game.play, draftPlan(game.play, offer.pitch, offer.budgetNeeded));
    const lead = opts.find((o) => o.actor.id === plan.cast[0]!.personId)!;
    expect(lead.busy?.title).toBe(plan.pitch.script.title);
    expect(unavailable(ctx, game.play).has(plan.directorId)).toBe(true);
  });
});

describe('weekly game: a film from greenlight to final results', () => {
  it('moves through the stages, opens on its date and finishes its run', () => {
    const { game, production } = withFilm('stages');
    const ctx = ctxOf(game);
    const r = absWeek(production.release);
    const seen = new Set<string>();
    let g = game;
    let opening: string | undefined;
    let results: string | undefined;
    while (g.play.films.length === 0) {
      const rep = advanceWeek(gameContext(packBase, g.world), g);
      g = rep.game;
      const p = g.play.slate.find((x) => x.id === production.id);
      if (p) seen.add(stageOf(ctx, p, g.play.date));
      for (const e of rep.events) {
        if (e.kind === 'opening') { opening = e.title; expect(absWeek(g.play.date)).toBe(r); }
        if (e.kind === 'results') results = e.title;
      }
      expect(absWeek(g.play.date)).toBeLessThan(r + 70);
    }
    // A film finished before its date sits "ready" until the campaign starts.
    const ready = production.schedule.ready < r - defaultBalance.studioSim.marketingWeeksBefore;
    expect([...seen]).toEqual(['pre-production', 'shooting', 'post-production', ...(ready ? ['ready'] : []), 'campaign', 'in release']);
    expect(opening).toContain(production.pitch.script.title);
    expect(results).toContain(production.pitch.script.title);
    const made = g.play.films[0]!;
    expect(made.weekly!.length).toBeGreaterThan(0);
    expect(g.world.films.some((f) => f.source === 'player' && f.title === made.title)).toBe(true);
  });

  it('balances the books: cash = start − costs + revenue − running costs, once all money is in', () => {
    const { g0, game, production } = withFilm('books');
    const g = weeks(game, absWeek(production.release) - absWeek(game.play.date) + defaultBalance.studioSim.ancillaryPayoutWeeks + 2);
    const made = g.play.films.find((f) => f.id === production.id)!;
    const overhead = g.play.ledger.reduce((s, l) => s + l.overhead, 0);
    expect(g.play.flows).toHaveLength(0);
    expect(g.play.cash).toBeCloseTo(g0.play.cash + made.profit - overhead, -1);
    const profit = g.play.ledger.reduce((s, l) => s + ledgerProfit(l), 0);
    expect(profit).toBeCloseTo(made.profit - overhead, -1);
  });

  it('the step 5 desk still works on top of it: greenlight and play to the opening', () => {
    const g0 = startGame(packBase, STUDIO, 1985, 'quick');
    const plan = simplePlan(ctxOf(g0), g0.play)!;
    const out = quickRelease(packBase, g0, plan);
    expect(out.game.play.date).toEqual(plan.release);
    expect(out.result.boxOffice.openingWeekend).toBeGreaterThan(0);
  });
});

describe('weekly game: the world around you', () => {
  it('rivals keep a share of actors busy, and their films carry real credits', () => {
    const g = playYears('busy', 3);
    const ctx = ctxOf(g);
    const share = [...unavailable(ctx, g.play).keys()].filter((id) => ctx.db.actors[id]).length / Object.keys(ctx.db.actors).length;
    expect(share).toBeGreaterThan(0.05);
    expect(share).toBeLessThan(0.7);
    const credited = g.world.films.filter((f) => f.source === 'background' && f.credits.length > 0);
    expect(credited.length).toBeGreaterThan(5);
    // Nobody directs or leads two at once, and nobody holds more jobs at once than the rule allows.
    const top = new Set(['lead', 'co_lead', 'voice', 'director']);
    let doubled = 0;
    for (const b of g.play.bookings) {
      const atStart = g.play.bookings.filter((x) => x.personId === b.personId && x.from <= b.from && x.to > b.from);
      expect(atStart.length).toBeLessThanOrEqual(defaultBalance.casting.maxJobs);
      if (atStart.length > 1) { doubled++; expect(atStart.filter((x) => top.has(x.role)).length).toBeLessThanOrEqual(1); }
    }
    expect(doubled).toBeGreaterThan(0);
    expect(bookingClash(g.play, 'nobody', 0, 1e9)).toBeUndefined();
  });

  it('prints a weekend chart: ranked, at most ten, with last week’s positions', () => {
    const g = playYears('chart', 1);
    const ctx = ctxOf(g);
    const chart = weekendChart(ctx, g);
    expect(chart.length).toBeGreaterThan(3);
    expect(chart.length).toBeLessThanOrEqual(defaultBalance.pipeline.chartSize);
    for (let i = 1; i < chart.length; i++) expect(chart[i]!.weekend).toBeLessThanOrEqual(chart[i - 1]!.weekend);
    const last = weekendChart(ctx, g, fromAbsWeek(absWeek(g.play.date) - 1));
    for (const row of chart) if (row.lastRank) expect(last[row.lastRank - 1]!.filmId).toBe(row.filmId);
    expect(frontPage(ctx, g).headlines.length).toBeGreaterThan(0);
  });

  it('puts the player’s film on the chart the week it opens, and leads the paper with it', () => {
    const { game, production } = withFilm('premiere');
    const before = weeks(game, absWeek(production.release) - absWeek(game.play.date) - 2);
    const ctx = ctxOf(before);
    const page = frontPage(ctx, before);
    expect(page.main?.production.id).toBe(production.id);
    expect(page.main!.weeksAway).toBe(2);
    const g = weeks(before, 2);
    expect(weekendChart(ctxOf(g), g).some((r) => r.productionId === production.id && r.isNew)).toBe(true);
  });

  it('tracking is built from visible factors that add up to the heat', () => {
    const { game, production } = withFilm('heat');
    const t = trackingFor(ctxOf(game), game.play, production);
    expect(t.opening).toBeGreaterThan(0);
    const sum = 50 + t.parts.reduce((s, p) => s + p.value, 0);
    expect(Math.abs(sum - t.heat)).toBeLessThanOrEqual(t.parts.length);
  });

  it('brings new faces into the business every January', () => {
    const g = weeks(startGame(packBase, STUDIO, 1985, 'new'), 45);
    // The yearly intake counts the pack's own debuts that year; generated newcomers top it up.
    const packDebuts = Object.values(packBase.db.actors).filter((a) => a.debutYear === 1986).length;
    expect(g.world.people.actors.length).toBe(Math.max(0, defaultBalance.pipeline.newActorsPerYear - packDebuts));
    expect(g.world.people.actors.length).toBeGreaterThan(0);
    expect(gameContext(packBase, g.world).db.actors[g.world.people.actors[0]!.id]).toBeDefined();
  });

  it('sim until stops when something needs the player', () => {
    const { game } = withFilm('sim');
    const r = simUntil(gameContext(packBase, game.world), game);
    expect(r.events.some((e) => e.attention)).toBe(true);
    expect(r.weeks).toBeLessThanOrEqual(defaultBalance.pipeline.simUntilMaxWeeks);
  });
});

describe('weekly game: saves', () => {
  it('saves mid-production and plays on exactly as if it never stopped', async () => {
    const res = await loadBase();
    const { game } = withFilm('save');
    const mid = weeks(game, 12);
    const file = toSaveFile(mid.play, res.packs, 't', 'label', mid.world);
    const text = JSON.stringify(file);
    const { save } = readSaveFile(JSON.parse(text), res.packs);
    const restored = restoreSave(packBase, save);
    const resumed = weeks({ play: restored.play, world: save.world }, 60);
    const straight = weeks(mid, 60);
    expect(resumed.play).toEqual(straight.play);
    expect(resumed.world.films.length).toBe(straight.world.films.length);
  });
});

describe('text variety', () => {
  it('tidies doubled articles in generated titles', () => {
    expect(tidyTitle('The The Tenant Upstairs')).toBe('The Tenant Upstairs');
    expect(tidyTitle('A The Visitor')).toBe('The Visitor');
    expect(tidyTitle('Return to the Coast')).toBe('Return to the Coast');
  });

  it('never shows the same memo text twice in the in-tray, and headlines do not repeat within two months', () => {
    let g = startGame(packBase, STUDIO, 1985, 'variety');
    const end = absWeek({ year: 1988, week: 1 });
    while (absWeek(g.play.date) < end && !g.play.over) {
      const base = gameContext(packBase, g.world);
      if (g.play.slate.filter((p) => !p.result).length < 3) {
        const plan = simplePlan(playContext(base, g.play), g.play);
        if (plan) g = greenlight(base, g, plan).game;
      }
      g = advanceWeek(base, g).game;
      const bodies = g.play.inbox.map((i) => i.body);
      expect(new Set(bodies).size).toBe(bodies.length);
      const now = absWeek(g.play.date);
      const recent = g.world.chronicle.weekly.filter((e) => e.kind === 'headline' && now - absWeek(e.date) < 8).map((e) => e.text);
      expect(new Set(recent).size).toBe(recent.length);
      if (g.play.desk.arrived.year === g.play.date.year && g.play.desk.arrived.week === g.play.date.week) {
        const words = g.play.desk.offers.flatMap((o) => titleWords(o.pitch.script.title));
        expect(new Set(words).size).toBe(words.length);
      }
    }
    // Memos carry specifics: titles in quotes, money figures.
    expect(g.play.inbox.filter((i) => /‘.+’/.test(i.body)).length).toBeGreaterThan(g.play.inbox.length * 0.7);
  }, 60000);

  it('skips variants that need a value the moment lacks, and makes a repeat different when it must', () => {
    const lists = { ...db.lists, 'headlines.t': ['A {rival} B', 'Plain {title}'] };
    const d = { ...db, lists };
    const used = new Set<string>();
    expect(freshHeadline(d, new Rng('x'), 't', { title: 'X', rival: '' }, used)).toBe('Plain X');
    const again = freshHeadline(d, new Rng('y'), 't', { title: 'X', rival: '' }, used);
    expect(again).not.toBe('Plain X');
    expect(again.startsWith('Plain X')).toBe(true);
  });
});
