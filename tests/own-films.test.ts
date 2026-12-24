import { beforeAll, describe, expect, it } from 'vitest';
import {
  absWeek, advanceWeek, combinePackSources, contextFor, defaultBalance, directorOptions, draftPlan, filmCap, gameContext, greenlight, greenlightProblems, isWorking, loadPacks,
  memoryPackSource, passProject, offerPitches, bidFor, budgetNeeded, scriptNeeds, openFilms, withdrawBid, playContext, projectRelease, rivalSlate, readSaveFile, shelveFilm, shelveProblems, simplePlan, startGame, toSaveFile, type FilmChoices, type Game,
} from '../engine';
import { fsPackSource } from '../platform/node/fsPackSource';
import { loadBase, PACKS_DIR } from './helpers';

/** An invented universe in 2008 where the player's studio has films of its own. */
const base = await loadBase();
const alt = (v: unknown) => JSON.parse(JSON.stringify(v).replace(/base:(actor|director|studio)\./g, 'alt:$1.')) as Record<string, any>[];
const later = (rows: object) => alt(Object.values(rows)).map((p) => ({ ...p, birthYear: p.birthYear + 23, debutYear: p.debutYear + 23, portrait: undefined }));
const ME = 'alt:studio.ninth_circle';
const RIVAL = 'alt:studio.silver_harbor';
const PARTNER = 'alt:studio.cobblestone';
const LEAD = Object.values(base.db.actors).find((a) => a.debutYear <= 1983 && a.birthYear > 1945)!.id.replace('base:', 'alt:');
const film = (n: number, year: number, week: number, more: object = {}) => ({
  id: `alt:film.own${n}`, title: `Own ${n}`, studioId: ME, year, week, genre: 'base:genre.action', budget: 30e6,
  credits: [{ personId: LEAD, name: 'Known Lead', role: 'lead' }, { name: 'Outside Player', role: 'supporting', gender: 'female', birthYear: 1970 }, { name: 'Outside Helmer', role: 'director', birthYear: 1960 }], ...more,
});
const FIRST = { credits: [{ personId: LEAD, name: 'Known Lead', role: 'lead' }, { name: 'Outside Helmer', role: 'director', birthYear: 1960 }] };
const SECOND = { credits: [{ name: 'Other Lead', role: 'lead', birthYear: 1965 }, { name: 'Outside Player', role: 'supporting', gender: 'female', birthYear: 1970 }, { name: 'Other Helmer', role: 'director', birthYear: 1960 }] };
const plans = [
  film(1, 2008, 1, FIRST), film(2, 2008, 20), film(3, 2008, 48, SECOND), film(4, 2009, 20, SECOND),
  film(5, 2008, 30, { studioId: RIVAL, partners: [PARTNER] }),
  ...Array.from({ length: 12 }, (_, i) => film(10 + i, 2010, 3 + i * 4, { studioId: RIVAL })),
  ...Array.from({ length: 12 }, (_, i) => film(30 + i, 2009, 3 + i * 4, { studioId: RIVAL })),
];
const files = {
  'pack.json': { id: 'alt', name: 'Alt', version: '1.0.0', formatVersion: 1, dependencies: ['base'], currencyYear: 1985, universe: { startYear: 2008, startWeek: 1 } },
  'actors.json': later(base.db.actors), 'directors.json': later(base.db.directors),
  'studios.json': alt(Object.values(base.db.studios)).map((s) => (s.id === PARTNER ? { ...s, producer: { releasedBy: RIVAL } } : s)), 'planned_films.json': plans,
};
const res = await loadPacks(combinePackSources(fsPackSource(PACKS_DIR), memoryPackSource({ alt: files })), { universe: 'alt' });
const cfg = structuredClone(defaultBalance);
cfg.boxOffice.plannedFilms!.enabled = true;
const ctx = contextFor(res, cfg);
const base2 = (g: Game) => gameContext(ctx, g.world);
const play = (g: Game) => playContext(base2(g), g.play);
const week = (g: Game) => advanceWeek(base2(g), g).game;

describe('your own planned films', () => {
  let g: Game;
  beforeAll(() => { g = startGame(ctx, ME, 2008, 'own'); });

  it('ones about to open are made, booked and paid for', () => {
    expect(g.play.slate.map((p) => p.pitch.script.title)).toEqual(['Own 1', 'Own 2']);
    expect(absWeek(g.play.slate[0]!.release)).toBe(absWeek(g.play.date) + 2);
    expect(g.play.slate[1]!.release).toEqual({ year: 2008, week: 20 });
    const without = startGame(contextFor(res, defaultBalance), ME, 2008, 'own');
    const paid = g.play.slate.reduce((s, p) => s + p.costs.script + p.costs.production + p.costs.fees, 0);
    // The old regime paid half; the film still carries its full cost.
    const owed = g.play.slate.reduce((s, p) => s + (p.costs.script + p.costs.production + p.costs.fees) - Math.round((p.costs.script + p.costs.production + p.costs.fees) * (1 - cfg.boxOffice.plannedFilms!.own.madeShare)), 0);
    expect(Math.abs(owed - paid / 2)).toBeLessThan(5);
    expect(without.play.cash - g.play.cash).toBe(owed);
    // The reported budget covers the people on it.
    const c = g.play.slate[1]!.costs;
    expect(c.production).toBeGreaterThanOrEqual(18e6);
    expect(c.production).toBeLessThan(30e6);
    if (c.production > 18e6) expect(Math.abs(c.production + c.fees - 30e6)).toBeLessThan(3e6);
    expect(g.play.ledger.find((l) => l.year === 2008)!.spent).toBe(owed);
  });
  it('are as big as a rival would make them, though part of the budget pays the people', () => {
    const c = play(g);
    const s = g.play.slate[1]!.pitch.script;
    const usual = budgetNeeded(c, c.db.genres[s.genre]!, 1, 2008);
    expect(s.scope).toBeCloseTo(Math.min(2.5, Math.max(0.4, 30e6 / usual)), 2);
    expect(s.needShare).toBeLessThan(1);
    // Spending what it needs is a normal budget, not a thin one.
    expect(scriptNeeds(c, c.db.genres[s.genre]!, s, 2008) / g.play.slate[1]!.budget).toBeCloseTo(1, 1);
  });
  it('open with the people who came with them', () => {
    let x = g;
    for (let i = 0; i < 24; i++) x = week(x);
    const rec = x.world.films.filter((f) => f.title === 'Own 1' || f.title === 'Own 2');
    expect(rec).toHaveLength(2);
    for (const r of rec) {
      expect(r.credits.find((c) => c.role === 'lead')!.personId).toBe(LEAD);
      expect(r.credits.find((c) => c.role === 'director')!.personId).toBe('alt:director.with_outside_helmer');
    }
  });
  it('later ones arrive as projects about a year ahead, and lapse if nobody decides', () => {
    expect(g.play.projects!.map((p) => p.pitch.script.title)).toEqual(['Own 3']);
    let x = g;
    while (absWeek(x.play.date) < absWeek({ year: 2008, week: 20 })) x = week(x);
    expect(x.play.projects!.map((p) => p.planId)).toEqual(['alt:film.own3', 'alt:film.own4']);
    expect(x.play.inbox.some((m) => m.title === 'On our slate: ‘Own 4’' && m.attention)).toBe(true);
    while (absWeek(x.play.date) < absWeek({ year: 2009, week: 22 })) x = week(x);
    expect(x.play.projects!.map((p) => p.planId)).toEqual(['alt:film.own4']);
  });
  it('people who come with a film can only work on it', () => {
    const c = play(g);
    const helm = 'alt:director.with_other_helmer';
    expect(c.db.directors[helm]!.birthYear).toBe(1960);
    expect(c.db.actors['alt:actor.with_outside_player']!.gender).toBe('female');
    expect(isWorking(c.cfg, c.db.directors[helm]!, 2008, 0)).toBe(false);
    const p = g.play.projects![0]!;
    const options = (pitch: typeof p.pitch) => directorOptions(c, g.play, draftPlan(g.play, pitch, p.budgetNeeded)).map((d) => d.director.id);
    expect(options(p.pitch)).toContain(helm);
    const desk = offerPitches(c, g.play).offers[0]!;
    expect(options(desk.pitch)).not.toContain(helm);
    const plan: FilmChoices = { pitch: desk.pitch, directorId: helm, cast: p.cast, budget: 1e6, beatIds: [], marketing: 1e6, release: { year: 2009, week: 30 } };
    expect(greenlightProblems(base2(g), g.play, plan).join(' ')).toContain('only comes with another film');
  });
  it('a project can be greenlit with changes, once', () => {
    const p = g.play.projects![0]!;
    const c = play(g);
    const pitch = { ...p.pitch, script: { ...p.pitch.script, title: 'A New Name' } };
    const other = Object.values(c.db.directors).find((d) => isWorking(c.cfg, d, 2008, 0) && !g.play.bookings.some((b) => b.personId === d.id))!;
    const plan: FilmChoices = { pitch, directorId: other.id, cast: p.cast.slice(0, 1), budget: 20e6, beatIds: [], marketing: 5e6, release: projectRelease(c, g.play, p) };
    const out = greenlight(base2(g), g, plan);
    expect(out.production.pitch.script.title).toBe('A New Name');
    expect(out.production.pitch.script.planId).toBe(p.planId);
    expect(out.game.play.projects).toEqual([]);
    expect(greenlightProblems(base2(g), out.game.play, plan)[0]).toContain('no longer yours');
    expect(passProject(base2(g), g, p.planId).play.projects).toEqual([]);
  });
  it('can be shelved before it opens: the money is gone, the people are free', () => {
    const p = g.play.slate[1]!;
    const out = shelveFilm(base2(g), g, p.id);
    expect(out.play.slate.map((x) => x.id)).not.toContain(p.id);
    expect(out.play.bookings.some((b) => b.filmId === p.id && b.to > absWeek(g.play.date))).toBe(false);
    expect(out.play.flows.some((f) => f.filmId === p.id)).toBe(false);
    const back = p.contingency!.refunded === undefined ? p.contingency!.held - p.contingency!.used : 0;
    expect(out.play.cash - g.play.cash).toBe(back);
    expect(shelveProblems(out.play, p.id)).toHaveLength(1);
    let x = out;
    for (let i = 0; i < 22; i++) x = week(x);
    expect(x.world.films.some((f) => f.title === 'Own 2')).toBe(false);
  });
  it('a financing partner you play makes the films it shares; in other games they stay with the releasing studio', () => {
    const mine = startGame(ctx, PARTNER, 2008, 'own');
    const all = [...mine.play.slate.map((p) => p.pitch.script.title), ...mine.play.projects!.map((p) => p.pitch.script.title)];
    expect(all).toEqual(['Own 5']);
    expect(rivalSlate(play(mine), mine.play, 2008).map((f) => f.record.title)).not.toContain('Own 5');
    expect(rivalSlate(play(g), g.play, 2008).map((f) => f.record.title)).toContain('Own 5');
  });
  it('the limit on films at once grows with a studio\'s own slate', () => {
    // 25 films over three years: about 8 a year, 70% of them at once.
    expect(filmCap(ctx, ctx.db.studios[RIVAL])).toBe(6);
    expect(filmCap(ctx, ctx.db.studios[ME])).toBe(cfg.production.maxInProgress.mini_major);
    const many = structuredClone(cfg); many.boxOffice.plannedFilms!.own.capShare = 1;
    expect(filmCap(contextFor(res, many), ctx.db.studios[RIVAL])).toBe(8);
    const old = { ...g.play, planned: undefined };
    expect(filmCap(playContext(contextFor(res, many), old), ctx.db.studios[RIVAL])).toBe(cfg.production.maxInProgress[ctx.db.studios[RIVAL]!.tier]);
  });
  it('are kept in the save, and roll differently in each game', () => {
    const raw = JSON.parse(JSON.stringify(toSaveFile(g.play, res.packs, 'x', 'x', g.world)));
    const back = readSaveFile(raw, res.packs).save;
    expect(back.play.projects).toEqual(g.play.projects);
    // Nothing a game needs may be dropped on the way through a file.
    expect(back.play).toEqual(JSON.parse(JSON.stringify(g.play)));
    let on = g;
    for (let i = 0; i < 12; i++) on = week(on);
    expect(readSaveFile(JSON.parse(JSON.stringify(toSaveFile(on.play, res.packs, 'x', 'x', on.world))), res.packs).save.play).toEqual(JSON.parse(JSON.stringify(on.play)));
    expect(back.world.people).toEqual(JSON.parse(JSON.stringify(g.world.people)));
    const q = (seed: string) => startGame(ctx, ME, 2008, seed).play.slate.map((p) => p.pitch.script.quality);
    expect(q('own')).toEqual(g.play.slate.map((p) => p.pitch.script.quality));
    expect(q('own')).not.toEqual(q('other'));
  });
  it('the headless player can take one as it stands', () => {
    const only = { ...g.play, desk: { ...g.play.desk, offers: [] }, projects: g.play.projects!.map((p) => ({ ...p, pitch: { ...p.pitch, coverage: 'A' } })) };
    const plan = simplePlan(play(g), only, 1);
    expect(plan?.pitch.script.planId).toBe('alt:film.own3');
    expect(plan!.directorId).toBe('alt:director.with_other_helmer');
  });
  it('a film passed on goes to a rival, months later, and opens there', () => {
    const c = structuredClone(cfg); c.boxOffice.plannedFilms!.market.pickUpChance = 1;
    const sure = contextFor(res, c);
    let x = passProject(gameContext(sure, g.world), g, 'alt:film.own3');
    const m = x.play.moved![0]!;
    expect(m.planId).toBe('alt:film.own3');
    expect(m.studioId).not.toBe(ME);
    expect(absWeek(m)).toBeGreaterThanOrEqual(absWeek({ year: 2008, week: 48 }) + c.boxOffice.plannedFilms!.market.delayWeeks[0]);
    expect(x.play.inbox.at(-1)!.body).toContain('has picked it up');
    const on = rivalSlate(playContext(gameContext(sure, x.world), x.play), x.play, m.year).filter((f) => f.record.id === m.planId);
    expect(on).toHaveLength(1);
    expect(on[0]!.record).toMatchObject({ studioId: m.studioId, week: m.week, year: m.year });
    while (absWeek(x.play.date) <= absWeek(m)) x = advanceWeek(gameContext(sure, x.world), x).game;
    expect(x.world.films.filter((f) => f.id === m.planId)).toHaveLength(1);
  });
  it('a film can move into a year the pack plans nothing for', () => {
    const p = { ...g.play, moved: [{ planId: 'alt:film.own3', studioId: RIVAL, year: 2011, week: 9 }] };
    const films = rivalSlate(play(g), p, 2011);
    expect(films.filter((f) => f.record.id === 'alt:film.own3')).toHaveLength(1);
    expect(films.length).toBeGreaterThan(50);
  });
  it('films the studio can\'t carry at the start go to others on their own dates', () => {
    const c = structuredClone(cfg); c.boxOffice.plannedFilms!.own.maxShareOfCash = 0;
    const x = startGame(contextFor(res, c), ME, 2008, 'own');
    expect(x.play.slate).toEqual([]);
    expect(x.play.moved!.map((m) => [m.planId, m.year, m.week])).toEqual([['alt:film.own1', 2008, 1], ['alt:film.own2', 2008, 20]]);
    expect(x.play.moved!.every((m) => m.studioId !== ME)).toBe(true);
  });
  it('a rival film can be won with a bid: it is paid for, brings its people, and leaves the rival calendar', () => {
    let x = g;
    while (!openFilms(play(x), x.play).length) x = week(x);
    const film = openFilms(play(x), x.play)[0]!;
    expect(film.film.studioId).toBe(RIVAL);
    expect(film.prices.low).toBeLessThan(film.prices.high);
    const c = structuredClone(cfg); c.boxOffice.plannedFilms!.market.offers.ask.chance = 1; c.boxOffice.plannedFilms!.market.offers.low.chance = 0;
    const sure = contextFor(res, c);
    const b = gameContext(sure, x.world);
    expect(withdrawBid(bidFor(b, x, film.film.id, 'low'), film.film.id).play.bids).toEqual([]);
    const no = advanceWeek(b, bidFor(b, x, film.film.id, 'low')).game;
    expect(no.play.taken ?? []).toEqual([]);
    expect(no.play.inbox.some((i) => i.title.startsWith('No deal'))).toBe(true);
    const out = advanceWeek(b, bidFor(b, x, film.film.id, 'ask')).game;
    const won = out.play.projects!.find((p) => p.planId === film.film.id)!;
    expect(won).toMatchObject({ paid: true, price: film.prices.ask });
    expect(no.play.cash - out.play.cash).toBe(film.prices.ask);
    const pc = playContext(gameContext(sure, out.world), out.play);
    expect(pc.db.directors[won.directorId!]!.attachedTo).toContain(film.film.id);
    expect(rivalSlate(pc, out.play, film.film.year).some((f) => f.record.id === film.film.id)).toBe(false);
    // Letting it go gives it back to the studio it came from.
    const back = passProject(gameContext(sure, out.world), out, film.film.id);
    expect(back.play.moved!.at(-1)).toMatchObject({ planId: film.film.id, studioId: RIVAL });
    const save = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(back.play, res.packs, 'x', 'x', back.world))), res.packs).save;
    expect(save.play.moved).toEqual(back.play.moved);
    expect(save.play.taken).toEqual(back.play.taken);
  });
  it('invented scripts stay off the desk while the slate lasts', () => {
    expect(g.play.desk.offers).toEqual([]);
    const later = { ...g, play: { ...g.play, date: { year: 2010, week: 40 } } };
    expect(week(later).play.desk.offers.length).toBeGreaterThan(0);
  });
});
