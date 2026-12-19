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
import type { Actor, Director } from '../model/entities';
import type { CastSlot, FilmPlan } from '../model/production';
import type { DiscoveredStats, FilmRecord, GameDate } from '../model/world';
import { absWeek, fromAbsWeek } from '../ai/bots';
import { ageAt, personStatsAt } from '../sim/aging';
import { compactChronicle } from '../world/chronicle';
import { convertMoney } from '../sim/economy';
import { simulateFilm, type FilmResult } from '../sim/film';
import { explainResult } from '../sim/explain';
import { scriptPrice } from '../sim/pitch';
import type { SimContext } from '../sim/quality';
import { actorFee, directorFee } from '../sim/salary';
import { clamp } from '../sim/util';
import { Rng } from '../rng/rng';
import type { SaveWorld } from '../save/save';
import { bookingClash, competitorsAround, newPlaySave, offerPitches, playContext, rivalSlate, type FilmChoices } from './desk';
import { headline, moneyText } from './text';
import type { Booking, InboxItem, InboxKind, LedgerYear, MadeFilm, PlaySave, Production, StoredResult } from './state';
import { weekendChart } from './paper';
import { generateTalent, withTalent } from '../world/talent';

/** A running game: the play section and the world section of a save. */
export interface Game {
  play: PlaySave;
  world: SaveWorld;
}

export const emptyGameWorld = (): SaveWorld => ({ people: { actors: [], directors: [] }, films: [], awards: [], chronicle: { weekly: [], years: [] } });

const studioPack = (id: string) => id.split(':')[0]!;

const contexts = new WeakMap<SimContext, WeakMap<object, SimContext>>();
/**
 * The engine context for a game: pack content plus the people who entered the business during it.
 * Every weekly-game function expects this as its `base`. Cached, so calling it every week is cheap.
 */
export function gameContext(packBase: SimContext, world: SaveWorld): SimContext {
  if (!world.people.actors.length && !world.people.directors.length) return packBase;
  let byPeople = contexts.get(packBase);
  if (!byPeople) contexts.set(packBase, (byPeople = new WeakMap()));
  let ctx = byPeople.get(world.people);
  if (!ctx) byPeople.set(world.people, (ctx = withTalent(packBase, world.people as { actors: Actor[]; directors: Director[] })));
  return ctx;
}

// ─── Stages ─────────────────────────────────────────────────────────────────

export type Stage = 'pre-production' | 'shooting' | 'post-production' | 'campaign' | 'in release';

export function stageOf(ctx: SimContext, p: Production, now: GameDate): Stage {
  const n = absWeek(now);
  const g = absWeek(p.greenlit);
  const r = absWeek(p.release);
  if (p.result || n >= r) return 'in release';
  if (n < g + ctx.cfg.pipeline.preProductionWeeks) return 'pre-production';
  if (n < g + ctx.cfg.studioSim.personBusyWeeks) return 'shooting';
  if (n < r - ctx.cfg.studioSim.marketingWeeksBefore) return 'post-production';
  return 'campaign';
}

/** How far along the current stage is, 0–1, for progress bars. */
export function stageProgress(ctx: SimContext, p: Production, now: GameDate): number {
  const n = absWeek(now);
  const g = absWeek(p.greenlit);
  const r = absWeek(p.release);
  const pre = g + ctx.cfg.pipeline.preProductionWeeks;
  const wrap = g + ctx.cfg.studioSim.personBusyWeeks;
  const camp = r - ctx.cfg.studioSim.marketingWeeksBefore;
  const span = (a: number, b: number) => clamp((n - a) / Math.max(1, b - a), 0, 1);
  switch (stageOf(ctx, p, now)) {
    case 'pre-production': return span(g, pre);
    case 'shooting': return span(pre, wrap);
    case 'post-production': return span(wrap, camp);
    case 'campaign': return span(camp, r);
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
function castRivals(ctx: SimContext, play: PlaySave, now: number): Booking[] {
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
  const taken = (id: string) => out.some((b) => b.personId === id) || !!bookingClash(play, id, from, to);
  const busyNow = (id: string) => out.some((b) => b.personId === id) || play.bookings.some((b) => b.personId === id && b.from <= now && b.to > now);

  const actors = Object.values(ctx.db.actors).filter((a) => a.debutYear <= rel.year && ageAt(a, rel.year) >= 18 && ageAt(a, rel.year) <= 75);
  const directors = Object.values(ctx.db.directors).filter((d) => d.debutYear <= rel.year && ageAt(d, rel.year) <= 80);
  const draw = new Map(actors.map((a) => [a.id, personStatsAt(ctx.cfg, a, date, ctx.statChanges).stats.draw ?? 40]));

  const hire = <P extends Actor | Director>(pool: P[], share: number, weight: (p: P) => number, film: (typeof films)[number], role: Booking['role']) => {
    if (!pool.length) return;
    const want = share * pool.length;
    const busy = pool.filter((p) => busyNow(p.id)).length;
    if (!rng.chance(clamp((2 * (want - busy)) / Math.max(1, want), 0, 1))) return;
    const free = pool.filter((p) => !taken(p.id));
    if (!free.length) return;
    const pick = rng.weighted(free, weight);
    out.push({ personId: pick.id, from, to, filmId: film.record.id, title: film.record.title, studioId: film.record.studioId, role });
  };

  for (const film of films) {
    const target = clamp(50 + rc.drawSpread * Math.log2(Math.max(film.strength, 0.05)), 15, 95);
    const suits = (a: Actor, t: number) => {
      const d = draw.get(a.id)!;
      const genre = a.genres[film.record.genre] ?? 0;
      return Math.exp(-(((d - t) / rc.drawSpread) ** 2)) * (0.5 + d / 100) * Math.max(0.2, 1 + genre / 50) + 1e-6;
    };
    hire(actors, rc.actorBusyShare, (a) => suits(a, target), film, 'lead');
    if (rng.chance(rc.supportingChance)) hire(actors, rc.actorBusyShare, (a) => suits(a, target - 10), film, 'supporting');
    hire(directors, rc.directorBusyShare, (d) => 0.5 + (personStatsAt(ctx.cfg, d, date, ctx.statChanges).stats.craft ?? 50) / 100, film, 'director');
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

export const ledgerProfit = (l: LedgerYear) => l.theatrical + l.ancillary - l.spent - l.marketing - l.overhead;

function inbox(play: PlaySave, date: GameDate, kind: InboxKind, title: string, body: string, attention: boolean, filmId?: string): InboxItem {
  const item: InboxItem = { id: play.nextId++, date, kind, title, body, attention, ...(filmId ? { filmId } : {}) };
  play.inbox.push(item);
  return item;
}

/** A new game: the studio, a desk of scripts, rivals already shooting, and a welcome memo. */
export function startGame(base: SimContext, studioId: string, startYear: number, saveSeed: string): Game {
  let play = newPlaySave(base, studioId, startYear, saveSeed);
  const ctx = playContext(base, play);
  const offered = offerPitches(ctx, play);
  play = { ...offered.save, desk: { offers: offered.offers, arrived: play.date } };
  // Rival shoots that started before day one are already under way.
  const now = absWeek(play.date);
  for (let w = now - ctx.cfg.studioSim.personBusyWeeks; w <= now; w++) play.bookings.push(...castRivals(ctx, play, w));
  const studio = ctx.db.studios[studioId]!;
  inbox(play, play.date, 'welcome', `Welcome to ${studio.name}`, headline(ctx.db, new Rng(`${saveSeed}:welcome`), 'memo_welcome', {}), false);
  return { play, world: emptyGameWorld() };
}

// ─── Greenlight ─────────────────────────────────────────────────────────────

export interface GreenlightCosts {
  script: number;
  production: number;
  fees: number;
  marketing: number;
  /** Paid now: script, production budget and fees. */
  upfront: number;
  total: number;
}

export function greenlightCosts(ctx: SimContext, play: PlaySave, c: Pick<FilmChoices, 'pitch' | 'directorId' | 'cast' | 'budget' | 'marketing'>): GreenlightCosts {
  const script = scriptPrice(ctx, c.pitch.script, c.pitch.coverage, play.date.year);
  const d = ctx.db.directors[c.directorId];
  const fees = Math.round(c.cast.reduce((s, x) => s + actorFee(ctx, ctx.db.actors[x.personId]!, x.role, play.date), 0) + (d ? directorFee(ctx, d, play.date) : 0));
  const production = Math.round(c.budget);
  return { script, production, fees, marketing: c.marketing, upfront: script + production + fees, total: script + production + fees + c.marketing };
}

/** The earliest week this film could open if greenlit today. */
export const earliestRelease = (ctx: SimContext, play: PlaySave) => fromAbsWeek(absWeek(play.date) + ctx.cfg.studioSim.leadTimeWeeks - 4);

/** Reasons the film can't be greenlit as planned (empty = it can). */
export function greenlightProblems(base: SimContext, play: PlaySave, c: FilmChoices): string[] {
  const ctx = playContext(base, play);
  const out: string[] = [];
  const costs = greenlightCosts(ctx, play, c);
  if (costs.upfront > play.cash) out.push(`Not enough cash: ${moneyText(costs.upfront)} is due now and you have ${moneyText(play.cash)}.`);
  if (absWeek(c.release) < absWeek(earliestRelease(ctx, play))) out.push('That release date is too soon to finish the film.');
  if (!ctx.db.directors[c.directorId]) out.push('No director.');
  if (!c.cast.length) out.push('No cast.');
  const now = absWeek(play.date);
  const to = now + ctx.cfg.studioSim.personBusyWeeks;
  const people = [c.directorId, ...c.cast.map((x) => x.personId)];
  if (new Set(people).size !== people.length) out.push('Someone is booked twice.');
  for (const id of people) {
    const b = bookingClash(play, id, now, to);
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
  const id = `p${play.nextId++}`;
  const production: Production = {
    id, pitch: c.pitch, directorId: c.directorId, cast: c.cast, budget: costs.production, beatIds: c.beatIds, marketing: c.marketing,
    greenlit: play.date, release: c.release,
    costs: { script: costs.script, production: costs.production, fees: costs.fees, marketing: costs.marketing },
  };
  play.slate.push(production);
  const now = absWeek(play.date);
  const s = ctx.cfg.studioSim;
  const people: { personId: string; role: Booking['role'] }[] = [{ personId: c.directorId, role: 'director' }, ...c.cast.map((x) => ({ personId: x.personId, role: x.role }))];
  for (const p of people) play.bookings.push({ ...p, from: now, to: now + s.personBusyWeeks, filmId: id, title: c.pitch.script.title, studioId: play.studioId });
  play.cash -= costs.upfront;
  ledgerYear(play, play.date.year).spent += costs.upfront;
  const r = absWeek(c.release);
  play.flows.push({ week: Math.max(now + 1, r - s.marketingWeeksBefore), amount: -c.marketing, kind: 'marketing', filmId: id });
  // The script leaves the desk.
  play.desk = { ...play.desk, offers: play.desk.offers.filter((o) => o.pitch.script.id !== c.pitch.script.id) };
  return { game: { ...game, play }, production };
}

/** Money already promised to future weeks (marketing not yet spent). */
export const committedSpend = (play: PlaySave) => play.flows.filter((f) => f.amount < 0).reduce((s, f) => s - f.amount, 0);
/** Money owed to the studio (rentals and home video not yet paid). */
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
const monthOf = (d: GameDate) => `${MONTHS[Math.min(11, Math.floor(((d.week - 1) * 7 + 4) / 30.5))]} ${d.year}`;

function stripResult(r: FilmResult): StoredResult {
  const { competitors: _c, ...rest } = r;
  return rest;
}

/** Play one week: running costs, money due, shoots, releases, rivals, the chart, the desk. */
export function advanceWeek(base: SimContext, game: Game): WeekReport {
  const src = game.play;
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
  const rng = new Rng(`${play.saveSeed}:week:${now}`);
  const firstItem = play.nextId;
  const opened: string[] = [];
  const finished: string[] = [];
  const newRecords: FilmRecord[] = [];
  const headlines: string[] = [];
  const say = (text: string, refs?: string[]) => {
    headlines.push(text);
    world.chronicle.weekly.push({ date, kind: 'headline', text, ...(refs ? { refs } : {}) });
  };

  // 1. The year turns: the board reads the books.
  if (date.week === 1) {
    const last = play.ledger.find((l) => l.year === date.year - 1);
    if (last) {
      const releases = play.films.filter((f) => f.release.year === date.year - 1).length + play.slate.filter((p) => p.release.year === date.year - 1 && p.result).length;
      const profit = ledgerProfit(last);
      inbox(play, date, 'board', `${date.year - 1}: ${profit >= 0 ? 'in the black' : 'in the red'}`,
        headline(ctx.db, rng, 'memo_year', { year: date.year - 1, count: releases, profit: moneyText(profit) }), true);
    }
    compactChronicle(cfg, world.chronicle, date.year);
    // New faces arrive.
    const fresh = generateTalent(ctx, new Rng(`${play.saveSeed}:talent:${date.year}`), {
      year: date.year, minAge: 18, maxAge: 26, batch: `y${date.year}`, actors: cfg.pipeline.newActorsPerYear, directors: cfg.pipeline.newDirectorsPerYear,
    });
    if (fresh.actors.length || fresh.directors.length) {
      world.people = { actors: [...world.people.actors, ...fresh.actors], directors: [...world.people.directors, ...fresh.directors] };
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
      if (p) inbox(play, date, 'campaign', `The campaign for ‘${p.pitch.script.title}’ starts`, headline(ctx.db, rng, 'memo_campaign', { title: p.pitch.script.title, cash: moneyText(-f.amount) }), true, p.id);
    } else ledger[f.kind] += f.amount;
    return false;
  });

  // 3. Rivals hire for the shoots starting now; old bookings fall away once their film is out.
  play.bookings = play.bookings.filter((b) => now <= b.from + s.leadTimeWeeks);
  play.bookings.push(...castRivals(ctx, play, now));

  // 4. The slate: shoots start and wrap, films open, runs end.
  for (const p of [...play.slate]) {
    const g = absWeek(p.greenlit);
    const r = absWeek(p.release);
    const title = p.pitch.script.title;
    const lead = p.cast[0] ? personName(ctx, p.cast[0].personId) : 'the cast';
    const vars = { title, studio: studio.name, director: personName(ctx, p.directorId), star: lead, date: monthOf(p.release) };
    if (now === g + cfg.pipeline.preProductionWeeks) {
      inbox(play, date, 'production', `Cameras roll on ‘${title}’`, headline(ctx.db, rng, 'memo_cameras', vars), false, p.id);
      say(headline(ctx.db, rng, 'cameras_roll', vars), [p.id]);
    }
    if (now === g + s.personBusyWeeks) inbox(play, date, 'production', `‘${title}’ wraps`, headline(ctx.db, rng, 'memo_wrap', vars), false, p.id);

    if (now === r && !p.result) {
      const plan: FilmPlan = { script: p.pitch.script, studioId: play.studioId, directorId: p.directorId, cast: p.cast, budget: p.budget, shootDate: p.greenlit };
      const result = simulateFilm(ctx, {
        plan, beatIds: p.beatIds, release: { date: p.release, marketing: p.marketing },
        saveSeed: play.saveSeed, discovered: play.discovered, scriptCost: p.costs.script,
        competitors: competitorsAround(ctx, play, p.release), filmId: `${studioPack(play.studioId)}:film.${play.saveSeed}-${p.id}`,
      }, new Rng(`${play.saveSeed}:film:${p.id}`));
      p.result = stripResult(result);
      play.statChanges = [...play.statChanges, ...result.statChanges];
      const discovered: DiscoveredStats = play.discovered;
      for (const d of result.discoveries) discovered[d.personId] = { ...discovered[d.personId], [d.stat]: d.range };
      play.flows.push({ week: r + s.theatricalPayoutWeeks, amount: result.revenueSplit.theatrical, kind: 'theatrical', filmId: p.id });
      play.flows.push({ week: r + s.ancillaryPayoutWeeks, amount: result.revenueSplit.ancillary, kind: 'ancillary', filmId: p.id });
      newRecords.push(result.record);
      opened.push(p.id);
    }

    if (p.result && now >= r + runWeeks(ctx, p.result)) {
      const res = p.result;
      const made: MadeFilm = {
        id: p.id, title, genre: p.pitch.script.genre, release: p.release,
        leadIds: p.cast.filter((x) => x.role === 'lead' || x.role === 'voice').map((x) => x.personId), directorId: p.directorId,
        criticScore: res.criticScore, audienceScore: res.audienceScore, openingWeekend: res.boxOffice.openingWeekend, worldwide: res.worldwide,
        cost: res.costs.total, profit: res.profit, roi: res.roi, verdict: res.verdict, legacy: res.legacy,
        weekly: res.boxOffice.weekly, domestic: res.boxOffice.domestic, international: res.boxOffice.international,
        theatrical: Math.round(res.revenueSplit.theatrical), ancillary: Math.round(res.revenueSplit.ancillary),
        why: explainResult(ctx, res).map((x) => ({ text: x.text, tone: x.tone })),
      };
      play.films.push(made);
      play.slate = play.slate.filter((x) => x.id !== p.id);
      inbox(play, date, 'results', `Final results: ‘${title}’`,
        headline(ctx.db, rng, 'memo_results', { title, total: moneyText(res.boxOffice.domestic), profit: `${res.profit >= 0 ? 'a profit of' : 'a loss of'} ${moneyText(Math.abs(res.profit))}` }), true, p.id);
      finished.push(p.id);
    }
  }
  if (opened.length) ctx = playContext(ctx, play);

  // 5. Rival films open; their credits come from the bookings made when they started shooting.
  for (const f of rivalSlate(ctx, play, date.year)) {
    if (f.record.week !== date.week) continue;
    const credits = play.bookings.filter((b) => b.filmId === f.record.id).map((b) => ({ personId: b.personId, role: b.role }));
    newRecords.push(credits.length ? { ...f.record, credits } : f.record);
  }
  if (newRecords.length) world.films = [...world.films, ...(newRecords as SaveWorld['films'])];

  // 6. The chart, and what the trade writes about it.
  const next: Game = { play, world };
  const chart = weekendChart(ctx, next, date);
  for (const id of opened) {
    const p = play.slate.find((x) => x.id === id)!;
    const row = chart.find((c) => c.productionId === id);
    const rank = row?.rank ?? 99;
    const res = p.result!;
    const vars = { title: p.pitch.script.title, studio: studio.name, rank: row ? rank : 'n/a', weekend: moneyText(res.boxOffice.openingWeekend) };
    const tone = rank === 1 || res.boxOffice.openingWeekend > p.costs.production * 0.35 ? 'hit' : rank <= 5 ? 'ok' : 'soft';
    inbox(play, date, 'opening', `Opening weekend: ‘${p.pitch.script.title}’`, headline(ctx.db, rng, `memo_opening_${tone}`, vars), true, id);
  }
  const top = chart[0];
  if (top) {
    const vars = { title: top.title, studio: ctx.db.studios[top.studioId]?.name ?? 'an independent', weekend: moneyText(top.weekend), total: moneyText(top.total), weeks: top.weeks };
    say(headline(ctx.db, rng, top.isNew ? 'number_one_new' : 'number_one', vars), [top.filmId]);
    for (const row of chart.slice(1)) {
      const v = { title: row.title, studio: ctx.db.studios[row.studioId]?.name ?? 'an independent', weekend: moneyText(row.weekend), total: moneyText(row.total), weeks: row.weeks };
      if (row.isNew && row.rank <= 3) say(headline(ctx.db, rng, 'big_opening', v), [row.filmId]);
      else if (!row.isNew && row.weeks >= 7 && row.rank <= 4) say(headline(ctx.db, rng, 'legs', v), [row.filmId]);
    }
  } else say(headline(ctx.db, rng, 'slow_week', {}));
  for (const rec of newRecords) {
    if (rec.source !== 'background' || rec.budget <= 0) continue;
    if (rec.opening < rec.budget * 0.06 && rec.budget > convertMoney(cfg, 10e6, 1985, date.year, 'productionCost')) {
      say(headline(ctx.db, rng, 'bomb', { title: rec.title, studio: ctx.db.studios[rec.studioId]?.name ?? 'an independent', weekend: moneyText(rec.opening) }), [rec.id]);
    }
  }

  // 7. The desk: a fresh batch of scripts every few weeks.
  if (now - absWeek(play.desk.arrived) >= cfg.pipeline.pitchDeskEveryWeeks) {
    const offered = offerPitches(ctx, play);
    play.pitchCounter = offered.save.pitchCounter;
    play.desk = { offers: offered.offers, arrived: date };
    const idle = !play.slate.some((p) => !p.result);
    inbox(play, date, 'scripts', `${offered.offers.length} new scripts on the desk`, headline(ctx.db, rng, 'memo_scripts', { count: offered.offers.length }), idle);
  }

  // 8. Money trouble.
  if (play.cash < 0 && !play.inbox.some((i) => i.kind === 'money' && now - absWeek(i.date) < 8)) {
    inbox(play, date, 'money', 'We are overdrawn', headline(ctx.db, rng, 'memo_broke', { cash: moneyText(-play.cash) }), true);
  }

  if (play.inbox.length > cfg.pipeline.inboxKeep) play.inbox = play.inbox.slice(-cfg.pipeline.inboxKeep);
  const events = play.inbox.filter((i) => i.id >= firstItem);
  void headlines;
  return { game: next, events, opened, finished };
}

export interface SimReport extends WeekReport {
  weeks: number;
  /** Why it stopped. */
  reason: string;
}

/** Play weeks until something needs the player (or the cap). Reports everything that happened. */
export function simUntil(base: SimContext, game: Game, maxWeeks = base.cfg.pipeline.simUntilMaxWeeks): SimReport {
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
    const stop = r.events.find((e) => e.attention);
    if (stop) return { game: g, events, opened, finished, weeks: w, reason: stop.title };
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
  while (absWeek(g.play.date) < r) g = advanceWeek(base, g).game;
  const p = g.play.slate.find((x) => x.id === gl.production.id)!;
  return { game: g, result: p.result!, production: p };
}

/** The cast slots of a production that were on the poster (leads, else voices). */
export const billed = (cast: CastSlot[]) => {
  const leads = cast.filter((c) => c.role === 'lead');
  return leads.length ? leads : cast.filter((c) => c.role === 'voice').length ? cast.filter((c) => c.role === 'voice') : cast;
};
