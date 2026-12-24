import { describe, expect, it } from 'vitest';
import {
  buyScript, rerunOutlook, changeRunner, decisionLine, filmOfShow, reviveQuote, reviveShow, scriptConcepts, absWeek, advanceWeek, contextFor, cutPrice, defaultBalance, endShow, gameContext, ledgerProfit, liveShows, makePilot, networksOn, pilotCost, playContext, readSaveFile, regularOptions, seasonOf, shopShow, showCap, showConcepts, showMood, showProblems, showrunners, startGame, toSaveFile, tvOn, viewersOf,
  type Game, type NewShow, type Show,
} from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const on = contextFor(res, { ...defaultBalance, tv: { ...defaultBalance.tv, enabled: true } });
/** Television without anyone else's shows. */
const alone = contextFor(res, { ...defaultBalance, tv: { ...defaultBalance.tv, enabled: true, rivals: { ...defaultBalance.tv.rivals, enabled: false } } });
const STUDIO = 'base:studio.silver_harbor';
const g0 = startGame(on, STUDIO, 1985, 'tv');
const ctxOf = (g: Game) => playContext(gameContext(on, g.world), g.play);
const weeks = (g: Game, n: number, b = on) => { for (let i = 0; i < n; i++) g = advanceWeek(gameContext(b, g.world), g).game; return g; };
const idea = (g: Game, networkId = 'base:network.goldcrown'): NewShow => {
  const c = ctxOf(g), concept = [...showConcepts(c, g.play)].sort((a, b) => b.read - a.read)[0]!;
  return { concept, networkId, runnerId: showrunners(c, g.play)[0]!.person.id, regulars: regularOptions(c, g.play, concept.genre).slice(0, 3).map((o) => o.actor.id), scale: 1 };
};
const start = (g: Game, n = idea(g)): Game => ({ ...g, play: makePilot(ctxOf(g), g.play, n) });
/** Put the only show in a given state, so each rule can be tested on its own. */
const force = (g: Game, over: Partial<Show>): Game => ({ ...g, play: { ...g.play, tv: { ...g.play.tv!, shows: [{ ...g.play.tv!.shows[0]!, ...over }] } } });
const show = (g: Game) => g.play.tv!.shows[0]!;
const season = (quality: number, order = 10, g = g0) => ({ n: 1, order, start: absWeek(g.play.date), quality, level: [], cost: 0, income: 0 });

/** A game that has bought one script off the desk. */
const held = (): Game => buyScript(gameContext(on, g0.world), g0, g0.play.desk.offers[0]!.pitch.script.id);

describe('television', () => {
  it('shows the rerun money the game will really pay', () => {
    const g = force(start(g0), { state: 'air', made: 80, sold: 0, seasons: [{ ...season(60), level: [1, 1.2] }] }), r = rerunOutlook(ctxOf(g), g.play, show(g), 1985)!;
    expect(r.toGo).toBe(on.cfg.tv.reruns.from - 80);
    expect(r.worth).toBe(Math.round(r.perEpisode * on.cfg.tv.reruns.from));
    expect(r.perEpisode).toBeGreaterThan(rerunOutlook(ctxOf(g), g.play, { ...show(g), seasons: [{ ...season(60), level: [0.6] }] }, 1985)!.perEpisode);
    const stream = Object.values(on.db.networks).find((n) => on.cfg.tv.kinds[n.kind]!.secret);
    if (stream) expect(rerunOutlook(ctxOf(g), g.play, { ...show(g), networkId: stream.id }, 1985)).toBeUndefined();
  });

  it('is on, and a studio that makes no shows plays the same with it on', () => {
    expect(defaultBalance.tv.enabled).toBe(true);
    const off = contextFor(res, { ...defaultBalance, tv: { ...defaultBalance.tv, enabled: false } });
    expect(tvOn(off)).toBe(false);
    const [a, b] = [weeks(startGame(off, STUDIO, 1985, 'same'), 60, off), weeks(startGame(alone, STUDIO, 1985, 'same'), 60, alone)];
    expect(b.play).toEqual(a.play);
    expect(b.world).toEqual(a.world);
  });
  it('a pilot is paid for, books its regulars and gets an answer in May', () => {
    const n = idea(g0), g = start(g0, n), s = show(g);
    expect(g0.play.cash - g.play.cash).toBe(pilotCost(ctxOf(g0), { ...n, minutes: n.concept.minutes }, g0.play.date));
    expect(ledgerProfit(g.play.ledger.at(-1)!)).toBe(g.play.cash - g0.play.cash);
    expect(g.play.bookings.filter((b) => b.filmId === s.id).length).toBe(3);
    expect(s.answer).toBe(absWeek({ year: 1985, week: defaultBalance.tv.may }));
    const later = weeks(g, s.answer! - absWeek(g.play.date) + 1);
    expect(['ordered', 'passed']).toContain(show(later).state);
    expect(later.play.inbox.some((m) => m.kind === 'tv')).toBe(true);
  });
  it('ideas are finished sentences, no two alike', () => {
    for (let w = 1; w < 52; w += 13) for (let y = 1985; y < 1995; y++) {
      const c = showConcepts(ctxOf(g0), { ...g0.play, date: { year: y, week: w } });
      expect(c.map((x) => x.title + x.premise).join(' ')).not.toMatch(/[{}]/);
      expect(new Set(c.map((x) => x.premise)).size).toBe(c.length);
    }
  });
  it('won’t start without a network, a full cast or room', () => {
    const c = ctxOf(g0), n = idea(g0);
    expect(showProblems(c, g0.play, { ...n, networkId: 'base:network.candlewick' }).join()).toMatch(/network/);
    expect(showProblems(c, g0.play, { ...n, regulars: n.regulars.slice(1) }).join()).toMatch(/regulars/);
    const full = { ...g0.play, tv: { next: 9, flows: [], known: [], shows: Array.from({ length: showCap(c, g0.play) }, (_, i) => ({ ...show(start(g0)), id: `x${i}` })) } };
    expect(showProblems(c, full, n).join()).toMatch(/limit/);
  });
  it('airs an episode a week; the books and the cash agree', () => {
    const g = force(start(g0), { state: 'ordered', seasons: [season(75)] });
    const off = weeks(force(start(g0), { state: 'over' }), 5), aired = weeks(g, 5), s = show(aired);
    expect(s.made).toBe(5);
    const x = seasonOf(s)!;
    expect(aired.play.cash - off.play.cash).toBeCloseTo(x.income - x.cost, -1);
    expect(viewersOf(ctxOf(aired), s, x.level[0]!, 1985)).toBeGreaterThan(3);
  });
  it('better shows are watched more and renewed more', () => {
    const run = (q: number, k: number) => { const g = weeks(force({ ...start(g0), play: { ...start(g0).play, saveSeed: `s${k}` } }, { networkId: 'base:network.nightlight', state: 'ordered', seasons: [season(q)] }), 16); const s = show(g); return { renewed: s.seasons.length > 1, level: s.seasons[0]!.level.at(-1)! }; };
    const good = Array.from({ length: 12 }, (_, k) => run(85, k)), bad = Array.from({ length: 12 }, (_, k) => run(45, k));
    expect(good.filter((x) => x.renewed).length).toBeGreaterThan(bad.filter((x) => x.renewed).length + 5);
    expect(good.reduce((t, x) => t + x.level, 0)).toBeGreaterThan(bad.reduce((t, x) => t + x.level, 0) * 1.5);
  });
  it('88 episodes bring rerun money, and a planned ending is ours', () => {
    let g = force(start(g0), { state: 'air', made: 87, networkId: 'base:network.nightlight', seasons: [{ ...season(70, 3) }] });
    g = { ...g, play: endShow(g.play, show(g).id, true) };
    const done = weeks(g, 4);
    expect(show(done)).toMatchObject({ state: 'over', why: 'ended', made: 90, sold: 90 });
    expect(done.play.tv!.flows.filter((f) => f.showId === show(g).id).length).toBe(defaultBalance.tv.reruns.quarters + 1);
    expect(done.play.bookings.some((b) => b.filmId === show(g).id && b.to > absWeek(done.play.date))).toBe(false);
  });
  it('can be shopped to one other network, and its price cut once', () => {
    const g = force(start(g0), { state: 'passed' }), id = show(g).id, other = networksOn(ctxOf(g), 1985).find((n) => n.id !== show(g).networkId)!.id;
    expect(show({ ...g, play: shopShow(ctxOf(g), g.play, id, other) })).toMatchObject({ networkId: other, state: 'pilot', moved: true });
    const cut = cutPrice(g.play, id, 0.1);
    expect(() => cutPrice(cut, id, 0.1)).toThrow(/once/);
  });
  it('survives saving, and streaming keeps its figures', () => {
    const g = weeks(force(start(g0), { state: 'ordered', seasons: [season(75)] }), 3);
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(g.play, res.packs, 't', 'l', g.world))), res.packs).save;
    expect(back.play.tv).toEqual(g.play.tv);
    expect(viewersOf(ctxOf(g), { networkId: 'base:network.candlewick' }, 1, 2015)).toBeUndefined();
    expect(showMood(ctxOf(g), show(g))).toBeTruthy();
    expect(liveShows(g.play).length).toBe(1);
  });

  it('a film script we hold can become a show, and stops being a film', () => {
    const g = held(), c = ctxOf(g), concept = scriptConcepts(g.play)[0]!, script = g.play.development[0]!.pitch.script;
    const regulars = regularOptions(c, g.play, concept.genre).slice(0, 3).map((o) => o.actor.id);
    const play = makePilot(c, g.play, { concept, networkId: 'base:network.goldcrown', regulars, scale: 1 });
    expect(play.tv!.shows[0]).toMatchObject({ title: script.title, state: 'pilot' });
    expect(play.development).toEqual([]);
    expect(g.play.development).toHaveLength(1);
    expect(showProblems(c, play, { concept, networkId: 'base:network.goldcrown', regulars, scale: 1 }).join()).toMatch(/script/);
    // A planned film turned into a show is one of the big differences.
    const planned = { ...g.play, development: [{ ...g.play.development[0]!, pitch: { ...g.play.development[0]!.pitch, script: { ...script, planId: 'x:film.plan' } } }] };
    expect(decisionLine(makePilot(c, planned, { concept, networkId: 'base:network.goldcrown', regulars, scale: 1 }).decisions!.at(-1)!)).toMatch(/becomes a show, for Goldcrown/);
  });
  it('a new showrunner changes the next season, not this one', () => {
    const g = force(start(g0), { state: 'air', made: 3, seasons: [season(60)] }), c = ctxOf(g);
    const next = showrunners(c, g.play).find((r) => !r.busy)!.person.id, play = changeRunner(c, g.play, show(g).id, next);
    expect(play.tv!.shows[0]).toMatchObject({ runnerId: next, seasons: [{ quality: 60 }] });
    expect(play.tv!.shows[0]!.shift).not.toBe(0);
    expect(play.cash).toBeLessThan(g.play.cash);
    // There and back again: nothing gained.
    expect(changeRunner(c, play, show(g).id, show(g).runnerId).tv!.shows[0]!.shift).toBeCloseTo(0);
  });
  it('a dead show can come back once, with whoever is free', () => {
    const g = force(start(g0), { state: 'over', why: 'cancelled', moved: true, made: 10, seasons: [{ ...season(80), level: [2] }] }), c = ctxOf({ ...g, play: { ...g.play, bookings: [] } });
    const src = { ...g.play, bookings: [] }, q = reviveQuote(c, src, show(g));
    expect(q).toMatchObject({ missing: [] });
    const back = reviveShow(c, src, show(g).id, 'base:network.nightlight');
    expect(back.tv!.shows[0]).toMatchObject({ state: 'waiting', networkId: 'base:network.nightlight', revived: true });
    expect(src.cash - back.cash).toBe(q.cost);
    const later = weeks({ ...g, play: back }, 6);
    expect(show(later)).toMatchObject({ state: 'ordered' });
    expect(show(later).seasons).toHaveLength(2);
    expect(reviveQuote(c, { ...src, tv: { ...src.tv!, shows: [{ ...show(g), revived: true }] } }, { ...show(g), revived: true }).problem).toMatch(/once/);
    expect(reviveQuote(c, src, { ...show(g), seasons: [{ ...season(80), start: absWeek(g.play.date) - 700 }] }).problem).toMatch(/too long/);
  });
  it('a show can have its film, written to order under its name', () => {
    const g = force(start(g0), { state: 'air', made: 10, seasons: [season(70)] }), play = filmOfShow(ctxOf(g), g.play, show(g).id, 'small');
    expect(() => filmOfShow(ctxOf(g), play, show(g).id, 'small')).toThrow(/already/);
    const got = weeks({ ...g, play }, 25).play;
    expect(got.development.map((h) => h.pitch.script)).toMatchObject([{ title: `${show(g).title}: The Movie`, genre: show(g).genre }]);
  });
});
