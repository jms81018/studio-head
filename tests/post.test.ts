/**
 * Live production, step 3: delays, slack, the test screening, missed dates and booking conflicts.
 * On in balance.json (production.post.enabled); the first test switches it off to check the switch.
 */
import { describe, expect, it } from 'vitest';
import {
  absWeek, advanceWeek, botIncidentChoice, decideIncident, defaultBalance, gameContext, generatePitch, greenlight, incidentChoices,
  openIncidents, playContext, postEnabled, readSaveFile, Rng, rollPostEvents, scheduleFor, simplePlan, startGame, SAVE_VERSION,
  type BalanceConfig, type FilmPlan, type Game, type SimContext,
} from '../engine';
import { loadBase } from './helpers';

const { db, currencyYears } = await loadBase();
const base: SimContext = { cfg: defaultBalance, db, currencyYears };
const withPost = (patch: (p: BalanceConfig['production']['post']) => void = () => {}): SimContext => {
  const cfg = structuredClone(defaultBalance);
  cfg.production.post.enabled = true;
  patch(cfg.production.post);
  return { ...base, cfg };
};
const MID = 'base:studio.ninth_circle';
const ctxOf = (c: SimContext, g: Game) => playContext(gameContext(c, g.world), g.play);
const directors = Object.values(db.directors);
const actors = Object.values(db.actors).filter((a) => a.debutYear <= 1985);

function randomPlan(rng: Rng): FilmPlan {
  const pitch = generatePitch(base, rng);
  const cast = [0, 1].map((i) => ({ personId: rng.pick(actors).id, role: (i === 0 ? 'lead' : 'supporting') as 'lead' | 'supporting' }));
  return { script: pitch.script, studioId: MID, directorId: rng.pick(directors).id, cast, budget: 10_000_000, shootDate: { year: 1985, week: 10 } };
}

/** Greenlight the simple bot's film with no slack (release the week post ends). */
function greenlightTight(c: SimContext, seed: string): { g: Game; id: string } {
  let g = startGame(c, MID, 1985, seed);
  for (let i = 0; i < 12; i++) {
    const plan = simplePlan(ctxOf(c, g), g.play);
    if (plan) {
      const ready = scheduleFor(ctxOf(c, g), plan.pitch.script, absWeek(g.play.date)).ready;
      const out = greenlight(c, g, { ...plan, release: { year: Math.floor(ready / 52), week: (ready % 52) + 1 } });
      return { g: out.game, id: out.production.id };
    }
    g = advanceWeek(c, g).game;
  }
  throw new Error('no film');
}

describe('live production step 3', () => {
  it('is on in balance.json; with it off nothing new is rolled', () => {
    expect(postEnabled(base)).toBe(true);
    const offCfg = structuredClone(defaultBalance);
    offCfg.production.post.enabled = false;
    const off: SimContext = { ...base, cfg: offCfg };
    const { g, id } = greenlightTight(off, 'post-off');
    const p = g.play.slate.find((x) => x.id === id)!;
    expect((p.incidents ?? []).some((i) => ['overrun', 'postdelay', 'screening', 'late', 'conflict'].includes(i.kind))).toBe(false);
  });

  it('rolls delays at their configured rates and always a screening near the end of post', () => {
    const c = withPost();
    const rng = new Rng('post-rates');
    let overruns = 0;
    let expectedOverruns = 0;
    let delays = 0;
    let expectedDelays = 0;
    const n = 4000;
    for (let i = 0; i < n; i++) {
      const plan = randomPlan(rng);
      const sc = scheduleFor(c, plan.script, absWeek(plan.shootDate));
      const ev = rollPostEvents(c, plan, sc, new Rng(`r${i}`), `f${i}`);
      const d = db.directors[plan.directorId]!;
      const o = c.cfg.production.post;
      // The test reads the true stat to compute the expected rate.
      const truePro = (d.hidden as Record<string, number>).professionalism ?? 50;
      expectedOverruns += o.overrun.base + o.overrun.professionalismScale * (100 - truePro) / 100;
      expectedDelays += o.postDelay.base + o.postDelay.spectacleScale * (db.genres[plan.script.genre]!.spectacle ?? 0.3);
      const screening = ev.filter((e) => e.kind === 'screening');
      expect(screening.length).toBe(1);
      expect(screening[0]!.week).toBe(Math.max(sc.wrap, sc.ready - o.screening.weeksBeforeReady));
      for (const e of ev) {
        if (e.kind === 'overrun') { overruns++; expect(e.week).toBeGreaterThanOrEqual(sc.shootStart); expect(e.week).toBeLessThan(sc.wrap); }
        if (e.kind === 'postdelay') { delays++; expect(e.week).toBeGreaterThanOrEqual(sc.wrap); expect(e.week).toBeLessThan(sc.ready); }
        if (e.weeks !== undefined && e.kind !== 'screening') expect(e.weeks).toBeGreaterThanOrEqual(1);
      }
    }
    const within = (got: number, exp: number) => Math.abs(got - exp) < 3 * Math.sqrt(exp * (1 - exp / n)) + 1;
    expect(within(overruns, expectedOverruns)).toBe(true);
    expect(within(delays, expectedDelays)).toBe(true);
  });

  it('prices the screening fixes from the gap, and a missed date three ways', () => {
    const c = withPost();
    const film = { budget: 20_000_000, directorId: directors[0]!.id, cast: [], greenlit: { year: 1985, week: 1 } };
    const scr = incidentChoices(c, { id: 's', kind: 'screening', week: 0, people: [], defaultChoice: 'release', gap: 10 }, film);
    expect(scr.map((x) => x.id)).toEqual(['release', 'pickups', 'reshoot']);
    expect(scr[1]!.quality).toBeCloseTo(4, 5);
    expect(scr[2]!.quality).toBeCloseTo(7.5, 5);
    expect(scr[2]!.cost).toBe(2_400_000);
    expect(scr[2]!.weeks).toBe(5);
    const late = incidentChoices(c, { id: 'l', kind: 'late', week: 0, people: [], defaultChoice: 'move', weeks: 3, rush: 6, waste: 900_000 }, film);
    expect(late.map((x) => x.id)).toEqual(['move', 'rush', 'overtime']);
    expect(late[0]!.waste).toBe(900_000);
    expect(late[1]!.quality).toBe(-6);
    expect(late[2]!.cost).toBe(1_200_000);
    // Bots count wasted campaign money against moving.
    expect(botIncidentChoice(c, { id: 'l', kind: 'late', week: 0, people: [], defaultChoice: 'move', weeks: 3, rush: 1, waste: 5_000_000 }, film, 'competent')).toBe('rush');
    expect(botIncidentChoice(c, { id: 'l', kind: 'late', week: 0, people: [], defaultChoice: 'move', weeks: 3, rush: 1, waste: 5_000_000 }, film, 'default')).toBe('move');
  });

  it('in the weekly game: an overrun with no slack misses the date; moving it reschedules the campaign', () => {
    const c = withPost((p) => { p.overrun.base = 1; p.overrun.weeksMin = 2; p.overrun.weeksMax = 2; p.postDelay.base = 0; p.postDelay.spectacleScale = 0; });
    let { g, id } = greenlightTight(c, 'post-move');
    const start = g.play.slate.find((x) => x.id === id)!;
    const ready0 = start.schedule.ready;
    const release0 = absWeek(start.release);
    let moved = false;
    for (let i = 0; i < 80 && !moved; i++) {
      g = advanceWeek(c, g).game;
      const p = g.play.slate.find((x) => x.id === id)!;
      for (const inc of openIncidents(g.play, p)) {
        if (inc.kind === 'late') {
          expect(inc.weeks).toBe(2);
          expect(p.schedule.ready).toBe(ready0 + 2);
          g = decideIncident(c, g, id, inc.id, 'move');
          const q = g.play.slate.find((x) => x.id === id)!;
          expect(absWeek(q.release)).toBe(ready0 + 2);
          const flow = g.play.flows.find((f) => f.kind === 'marketing' && f.filmId === id);
          expect(flow?.week).toBe(Math.max(absWeek(g.play.date) + 1, ready0 + 2 - c.cfg.studioSim.marketingWeeksBefore));
          moved = true;
        }
      }
    }
    expect(moved).toBe(true);
    expect(release0).toBe(ready0);
    // Play it out: the screening surfaces with a reading, its default lands, and the film opens on the new date.
    for (let i = 0; i < 40; i++) {
      g = advanceWeek(c, g).game;
      if (g.play.slate.find((x) => x.id === id)?.result) break;
    }
    const p = g.play.slate.find((x) => x.id === id)!;
    expect(p.result).toBeDefined();
    const screening = p.incidents!.find((i) => i.kind === 'screening')!;
    expect(screening.reading).toBeGreaterThan(0);
    expect(screening.choice).toBe('release');
    const file = JSON.parse(JSON.stringify({ format: 'studio-head-save', version: SAVE_VERSION, savedAt: '2026-01-01', label: 't', packs: [{ id: 'base', version: '0.2.0' }], play: g.play, world: g.world }));
    expect(readSaveFile(file, []).save.play.slate.find((x) => x.id === id)!.incidents).toEqual(p.incidents);
  });

  it('paying for overtime keeps the date; pickups add weeks to post', () => {
    const c = withPost((p) => { p.overrun.base = 1; p.overrun.weeksMin = 3; p.overrun.weeksMax = 3; p.postDelay.base = 0; p.postDelay.spectacleScale = 0; });
    let { g, id } = greenlightTight(c, 'post-overtime');
    const release0 = absWeek(g.play.slate.find((x) => x.id === id)!.release);
    let paid = false;
    let picked = false;
    for (let i = 0; i < 80; i++) {
      g = advanceWeek(c, g).game;
      const p = g.play.slate.find((x) => x.id === id)!;
      if (p.result) break;
      for (const inc of openIncidents(g.play, p)) {
        if (inc.kind === 'late' && !paid) {
          const cost = incidentChoices(c, inc, { budget: p.budget, directorId: p.directorId, cast: p.cast, greenlit: p.greenlit }).find((x) => x.id === 'overtime')!.cost;
          expect(cost).toBe(Math.round(c.cfg.production.post.late.overtimeShare * p.budget * 3));
          g = decideIncident(c, g, id, inc.id, 'overtime');
          const q = g.play.slate.find((x) => x.id === id)!;
          expect(absWeek(q.release)).toBe(release0);
          expect(q.schedule.ready).toBe(release0);
          expect(q.contingency!.used).toBeGreaterThanOrEqual(cost);
          paid = true;
        } else if (inc.kind === 'screening' && !picked) {
          const readyBefore = p.schedule.ready;
          g = decideIncident(c, g, id, inc.id, 'pickups');
          const q = g.play.slate.find((x) => x.id === id)!;
          expect(q.schedule.ready).toBe(readyBefore + c.cfg.production.post.screening.pickups.weeks);
          // With no slack left, the pickups make it miss its date again: that lands in the in-tray now.
          expect(openIncidents(g.play, q).some((x) => x.kind === 'late')).toBe(true);
          picked = true;
        }
      }
    }
    expect(paid).toBe(true);
    expect(picked).toBe(true);
    expect(g.play.slate.find((x) => x.id === id)!.result).toBeDefined();
  });

  it('a long overrun into a cast member\'s next job raises a conflict: shoot around them, or buy them out', () => {
    const c = withPost((p) => { p.overrun.base = 1; p.overrun.weeksMin = 12; p.overrun.weeksMax = 12; p.postDelay.base = 0; p.postDelay.spectacleScale = 0; });
    let { g, id } = greenlightTight(c, 'post-conflict');
    const p0 = g.play.slate.find((x) => x.id === id)!;
    const lead = p0.cast[0]!.personId;
    const mine = g.play.bookings.find((b) => b.filmId === id && b.personId === lead)!;
    // The lead's next job starts the week after their booking with us ends.
    g = { ...g, play: { ...g.play, bookings: [...g.play.bookings, { personId: lead, from: mine.to, to: mine.to + 20, filmId: 'other', title: 'Another Picture', studioId: 'base:studio.silver_harbor', role: 'lead' }] } };
    let seen = false;
    for (let i = 0; i < 40 && !seen; i++) {
      g = advanceWeek(c, g).game;
      const p = g.play.slate.find((x) => x.id === id)!;
      const inc = openIncidents(g.play, p).find((x) => x.kind === 'conflict');
      if (!inc) continue;
      expect(inc.people).toEqual([lead]);
      const choices = incidentChoices(c, inc, { budget: p.budget, directorId: p.directorId, cast: p.cast, greenlit: p.greenlit });
      expect(choices.map((x) => x.id)).toEqual(['around', 'buyout']);
      expect(choices[0]!.quality).toBe(-c.cfg.production.post.conflict.leadQuality);
      expect(choices[1]!.cost).toBeGreaterThan(0);
      g = decideIncident(c, g, id, inc.id, 'buyout');
      expect(g.play.bookings.find((b) => b.filmId === id && b.personId === lead)!.to).toBe(g.play.slate.find((x) => x.id === id)!.schedule.wrap);
      seen = true;
    }
    expect(seen).toBe(true);
  });
});
