import { describe, expect, it } from 'vitest';
import {
  absWeek, advanceWeek, combinePackSources, contextFor, defaultBalance, driftRivals, filmCap, gameContext, loadPacks, memoryPackSource, passProject, playContext, rivalSlate, readSaveFile, startGame, toSaveFile, worldTimeline,
  type Game, type SimContext, type WorldHistory,
} from '../engine';
import { fsPackSource } from '../platform/node/fsPackSource';
import { loadBase, PACKS_DIR } from './helpers';

/** An invented universe in 2008 with sixty planned films of a rival's and one of ours. */
const base = await loadBase();
const alt = (v: unknown) => JSON.parse(JSON.stringify(v).replace(/base:(actor|director|studio)\./g, 'alt:$1.')) as Record<string, any>[];
const later = (rows: object) => alt(Object.values(rows)).map((p) => ({ ...p, birthYear: p.birthYear + 23, debutYear: p.debutYear + 23, portrait: undefined }));
const ME = 'alt:studio.ninth_circle';
const RIVALS = ['alt:studio.silver_harbor', 'alt:studio.sable_finch'].filter((id) => base.db.studios[id.replace('alt:', 'base:')]);
const leads = Object.values(base.db.actors).filter((a) => a.debutYear <= 1983 && a.birthYear > 1940).slice(0, 60).map((a) => a.id.replace('base:', 'alt:'));
const helms = Object.values(base.db.directors).filter((d) => d.debutYear <= 1983).map((d) => d.id.replace('base:', 'alt:'));
const film = (n: string, i: number, more: object = {}) => ({
  id: `alt:film.${n}`, title: `Film ${n}`, studioId: RIVALS[i % RIVALS.length], year: 2009 + Math.floor(i / 40), week: 5 + (i % 40), genre: 'base:genre.action', budget: 60e6,
  credits: [{ personId: leads[i % leads.length], name: 'Known Lead', role: 'lead' }, { personId: helms[i % helms.length], name: 'Known Helmer', role: 'director' }], ...more,
});
const reality = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`alt:film.r${i}`, { opening: 1e6 * (i + 1), gross: 5e6 * (i + 1) }]));
const files = (more: object = {}) => ({
  'pack.json': { id: 'alt', name: 'Alt', version: '1.0.0', formatVersion: 1, dependencies: ['base'], currencyYear: 1985, universe: { startYear: 2008, startWeek: 1 } },
  'actors.json': later(base.db.actors), 'directors.json': later(base.db.directors), 'studios.json': alt(Object.values(base.db.studios)),
  'planned_films.json': [...Array.from({ length: 60 }, (_, i) => film(`r${i}`, i)), film('mine', 3, { studioId: ME })],
  'film_ideas.json': Array.from({ length: 30 }, (_, i) => film(`idea${i}`, i)),
  ...more,
});
const load = (f: object) => loadPacks(combinePackSources(fsPackSource(PACKS_DIR), memoryPackSource({ alt: f as never })), { universe: 'alt' });
const res = await load(files({ 'reality.json': reality }));
const context = (drift: boolean, rate?: number, from = res): SimContext => {
  const c = structuredClone(defaultBalance);
  c.boxOffice.plannedFilms!.enabled = true;
  c.boxOffice.plannedFilms!.drift.enabled = drift;
  if (rate !== undefined) c.boxOffice.plannedFilms!.drift.levels.historical.rate = rate;
  return contextFor(from, c);
};
const off = context(false);
const on = context(true);
const run = (ctx: SimContext, g: Game, weeks: number) => { for (let i = 0; i < weeks; i++) g = advanceWeek(gameContext(ctx, g.world), g).game; return g; };
const changed = (level: WorldHistory, seed: string) => new Set(driftRivals(on, level, ME, 2008, seed, new Set()).log.filter((d) => d.do !== 'make').map((d) => d.filmId)).size;

describe('rivals changing their minds', () => {
  it('loads without complaints', () => expect(res.issues.filter((i) => i.severity !== 'info')).toEqual([]));

  it('leaves our film limit alone, whatever they make and move', async () => {
    // Ideas from far later years, all made.
    const many = await load(files({ 'planned_films.json': Array.from({ length: 60 }, (_, i) => film(`r${i}`, i, i % 2 ? { studioId: ME } : {})), 'film_ideas.json': Array.from({ length: 12 }, (_, i) => film(`far${i}`, i, { year: 2014 + i })) }));
    const cfg = structuredClone(defaultBalance);
    cfg.boxOffice.plannedFilms!.enabled = true;
    const before = contextFor(many, cfg), all = structuredClone(cfg);
    all.boxOffice.plannedFilms!.drift.enabled = true;
    all.boxOffice.plannedFilms!.drift.levels.chaos.ideas = 1;
    const ctx = contextFor(many, all), g = startGame(ctx, ME, 2008, 'cap', undefined, { history: 'chaos' });
    const now = playContext(gameContext(ctx, g.world), g.play);
    expect(Object.values(now.db.planned_films).some((f) => f.year > 2020)).toBe(true);
    expect(filmCap(now, now.db.studios[ME])).toBe(filmCap(before, before.db.studios[ME]));
    expect(filmCap(before, before.db.studios[ME])).toBeGreaterThan(cfg.production.maxInProgress[before.db.studios[ME]!.tier]);
  });

  it('at zero is the same game as without it, apart from the setting', () => {
    const a = run(off, startGame(off, ME, 2008, 'z'), 30);
    const b = run(context(true, 0), startGame(context(true, 0), ME, 2008, 'z', undefined, { history: 'historical' }), 30);
    expect(b.play.settings?.history).toBe('historical');
    delete b.play.settings!.history;
    const strip = (g: Game) => ({ ...g, play: { ...g.play, settings: undefined } });
    expect(strip(b)).toEqual(strip(a));
  });

  it('drifts more at each level, about as often as it says', () => {
    const mean = (l: WorldHistory) => Array.from({ length: 30 }, (_, i) => changed(l, `m${i}`)).reduce((a, b) => a + b, 0) / 30 / 60;
    const [h, r, c] = [mean('historical'), mean('realistic'), mean('chaos')];
    expect(h).toBeGreaterThan(0.02); expect(h).toBeLessThan(0.08);
    expect(r).toBeGreaterThan(0.15); expect(r).toBeLessThan(0.25);
    expect(c).toBeGreaterThan(0.5);
  });

  it('leaves our films, scenario films and settled films alone, and picks people who could do it', () => {
    const d = driftRivals(on, 'chaos', ME, 2008, 'x', new Set(['alt:film.r5']));
    expect(d.planned).not.toHaveProperty(['alt:film.mine']);
    expect(d.planned).not.toHaveProperty(['alt:film.r5']);
    expect(d.log.length).toBeGreaterThan(20);
    for (const f of Object.values(d.planned)) if (f) {
      const lead = f.credits[0]!.personId!;
      expect(on.db.actors[lead]).toBeDefined();
      const was = on.db.planned_films[f.id]?.credits[0]!.personId;
      if (was) expect(on.db.actors[lead]!.gender).toBe(on.db.actors[was]!.gender);
    }
    // The same save always drifts the same way; another goes its own.
    expect(driftRivals(on, 'chaos', ME, 2008, 'x', new Set(['alt:film.r5']))).toEqual(d);
    expect(driftRivals(on, 'chaos', ME, 2008, 'y', new Set()).log).not.toEqual(d.log);
  });

  it('keeps the usual releases in years the pack plans nothing', () => {
    const past = (g: Game) => rivalSlate(playContext(gameContext(on, g.world), g.play), g.play, 2011);
    const plain = past(startGame(on, ME, 2008, 'n', undefined, { history: 'historical' })).length;
    const g = startGame(on, ME, 2008, 'n', undefined, { history: 'chaos' });
    const late = { ...on.db.planned_films['alt:film.r7']!, year: 2011, week: 9 };
    const moved = { ...g, world: { ...g.world, whatIf: { scenarios: [], films: {}, planned: { 'alt:film.r7': late } } } };
    expect(plain).toBeGreaterThan(50);
    expect(past(moved).length).toBe(plain + 1);
  });

  it('survives saving, and never tells what is still to come',  () => {
    const g = run(on, startGame(on, ME, 2008, 'k', undefined, { history: 'chaos' }), 30);
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(g.play, res.packs, 'now', 'x', g.world))), res.packs).save;
    expect(back.play.decisions).toEqual(g.play.decisions);
    const t = worldTimeline(on, gameContext(on, g.world), g.play, g.world, res.reality);
    const now = absWeek(g.play.date);
    const ahead = g.play.decisions!.filter((d) => d.week > now);
    expect(ahead.length).toBeGreaterThan(0);
    for (const d of ahead) expect(t.turns).not.toContainEqual(d);
  });
});

describe('the timeline', () => {
  it('real results never touch the simulation', async () => {
    const without = context(false, undefined, await load(files()));
    expect(JSON.stringify(off.db)).not.toContain('gross":5000000,');
    expect(run(off, startGame(off, ME, 2008, 'r'), 40)).toEqual(run(without, startGame(without, ME, 2008, 'r'), 40));
  });

  it('hides real results until their date, unless asked', () => {
    const g = run(off, startGame(off, ME, 2008, 'h'), 60);
    const ctx = gameContext(off, g.world);
    const now = g.play.date.year * 52 + g.play.date.week;
    const shown = worldTimeline(off, ctx, g.play, g.world, res.reality).rows;
    expect(shown.length).toBeGreaterThan(0);
    for (const r of shown) if (r.there && r.there.year * 52 + r.there.week > now) expect(r.there.gross).toBeUndefined();
    const all = worldTimeline(off, ctx, g.play, g.world, res.reality, true).rows;
    expect(all.length).toBe(61);
    expect(all.find((r) => r.id === 'alt:film.r59')!.there!.gross).toBe(300e6);
  });

  it('shows a film we passed on as never made, or with its new studio', () => {
    let g = startGame(off, ME, 2008, 'p');
    while (!g.play.projects?.length) g = run(off, g, 1);
    const id = g.play.projects[0]!.planId;
    g = passProject(gameContext(off, g.world), g, id);
    const row = worldTimeline(off, gameContext(off, g.world), g.play, g.world, res.reality).rows.find((r) => r.id === id)!;
    const taken = g.play.moved?.find((m) => m.planId === id);
    if (taken) expect(row.here!.studioId).toBe(taken.studioId); else expect(row.changes).toEqual(['only_there']);
  });
});
