import { describe, expect, it } from 'vitest';
import {
  absWeek, advanceWeek, combinePackSources, contextFor, defaultBalance, gameContext, leadOnFilm, loadPacks, memoryPackSource, playContext, rivalSlate, soldFilm, startGame, type Game, type SimContext,
} from '../engine';
import { fsPackSource } from '../platform/node/fsPackSource';
import { pickStudios } from '../tools/import/studios';
import type { SourceFilm } from '../tools/import/sources';
import { loadBase, PACKS_DIR } from './helpers';

/** An invented universe in 2008 with its own planned films for that year only. */
const base = await loadBase();
const alt = (v: unknown) => JSON.parse(JSON.stringify(v).replace(/base:(actor|director|studio)\./g, 'alt:$1.')) as Record<string, any>[];
const later = (rows: object) => alt(Object.values(rows)).map((p) => ({ ...p, birthYear: p.birthYear + 23, debutYear: p.debutYear + 23, portrait: undefined }));
const ME = 'alt:studio.ninth_circle';
const RIVAL = 'alt:studio.silver_harbor';
const PARTNER = 'alt:studio.cobblestone';
const [LEAD, SECOND] = Object.values(base.db.actors).filter((a) => a.debutYear <= 1983 && a.birthYear > 1945).map((a) => a.id.replace('base:', 'alt:'));
const DIRECTOR = Object.values(base.db.directors).find((d) => d.debutYear <= 1983)!.id.replace('base:', 'alt:');
const film = (n: number, week: number, more: object = {}) => ({
  id: `alt:film.plan${n}`, title: `Planned ${n}`, studioId: RIVAL, year: 2008, week, genre: 'base:genre.action', budget: 60e6,
  credits: [{ personId: LEAD, name: 'Known Lead', role: 'lead' }, { personId: SECOND, name: 'Known Second', role: 'supporting' }, { name: 'Outside Helmer', role: 'director' }], ...more,
});
const planned = [
  film(1, 2), film(2, 45), film(3, 20, { studioId: ME, credits: [{ name: 'Own Star', role: 'lead' }, { name: 'Own Helmer', role: 'director' }] }), film(4, 21, { partners: [ME, 'A company outside the game'] }), film(5, 40, { partners: [PARTNER, 'A company outside the game'], budget: undefined }),
  film(6, 41, { credits: [{ name: 'Outside Star', role: 'lead' }, { personId: DIRECTOR, name: 'Known Director', role: 'director' }] }),
];
const files = (plans: object[]) => ({
  'pack.json': { id: 'alt', name: 'Alt', version: '1.0.0', formatVersion: 1, dependencies: ['base'], currencyYear: 1985, universe: { startYear: 2008, startWeek: 1 } },
  'actors.json': later(base.db.actors), 'directors.json': later(base.db.directors),
  'studios.json': alt(Object.values(base.db.studios)).map((s) => (s.id === PARTNER ? { ...s, producer: { releasedBy: RIVAL } } : s)), 'planned_films.json': plans,
});
const load = (plans: object[]) => loadPacks(combinePackSources(fsPackSource(PACKS_DIR), memoryPackSource({ alt: files(plans) })), { universe: 'alt' });
const res = await load(planned);
const on = structuredClone(defaultBalance);
on.boxOffice.plannedFilms!.enabled = true;
const ctx = contextFor(res, on);
const titles = (c: SimContext, g: Game, year: number) => rivalSlate(playContext(gameContext(c, g.world), g.play), g.play, year).map((f) => f.record.title);

describe('planned films', () => {
  const g = startGame(ctx, ME, 2008, 'plan');
  it('fill the rivals\' calendar in the years they cover, without yours', () => {
    expect(res.issues.filter((i) => i.severity !== 'info')).toEqual([]);
    expect(titles(ctx, g, 2008)).toEqual(['Planned 1', 'Planned 4', 'Planned 5', 'Planned 6', 'Planned 2']);
    const after = titles(ctx, g, 2009);
    expect(after.length).toBeGreaterThan(80);
    expect(after.some((t) => t.startsWith('Planned'))).toBe(false);
  });
  it('are for new games: a save without them keeps generated films', () => {
    const old = { ...g, play: { ...g.play, planned: undefined } };
    expect(titles(ctx, old, 2008).some((t) => t.startsWith('Planned'))).toBe(false);
    expect(startGame(contextFor(res, defaultBalance), ME, 2008, 'plan').play.planned).toBe(defaultBalance.boxOffice.plannedFilms!.enabled ? true : undefined);
    expect(startGame(contextFor(base, on), 'base:studio.ninth_circle', 1985, 'plan').play.planned).toBeUndefined();
  });
  it('keep their budget and roll how they turn out, differently in each save', () => {
    const of = (seed: string) => { const x = startGame(ctx, ME, 2008, seed); return rivalSlate(playContext(gameContext(ctx, x.world), x.play), x.play, 2008).find((f) => f.record.title === 'Planned 2')!.record; };
    expect(of('a')).toEqual(of('a'));
    expect(of('a').budget).toBe(60e6);
    expect(of('a').domestic).not.toBe(of('b').domestic);
    const x = rivalSlate(playContext(gameContext(ctx, g.world), g.play), g.play, 2008).find((f) => f.record.title === 'Planned 5')!.record;
    expect(x.budget).toBeGreaterThan(1e6);
  });
  it('go to the studio they were made with when yours has to let them go', () => {
    const play = startGame(ctx, ME, 2008, 'plan').play, f = res.db.planned_films['alt:film.plan3']!;
    const partner = Object.values(ctx.db.studios).find((s) => s.id !== ME && !s.producer)!.id;
    for (const saveSeed of ['a', 'b', 'c', 'd']) expect(soldFilm(ctx, { ...play, saveSeed }, { ...f, partners: ['A company outside the game', partner] })?.studioId).toBe(partner);
  });

  it('book their own cast, and replace someone who is working for you', () => {
    const s = ctx.cfg.studioSim;
    const shoot = absWeek({ year: 2008, week: 45 }) - s.leadTimeWeeks;
    const run = (hired: boolean) => {
      let x = startGame(ctx, ME, 2008, 'plan');
      if (hired) x.play.bookings.push({ personId: LEAD!, from: 0, to: shoot + 52, filmId: 'mine', title: 'Mine', studioId: ME, role: 'lead' });
      while (absWeek(x.play.date) < Math.max(shoot, absWeek({ year: 2008, week: 1 })) + 1) x = advanceWeek(gameContext(ctx, x.world), x).game;
      return x.play.bookings.filter((b) => b.filmId === 'alt:film.plan2');
    };
    expect(run(false).find((b) => b.role === 'lead')?.personId).toBe(LEAD);
    const other = run(true).find((b) => b.role === 'lead');
    expect(other).toBeDefined();
    expect(other!.personId).not.toBe(LEAD);
  });
  it('open with their people, and name a star who isn\'t in the people files', () => {
    let x = startGame(ctx, ME, 2008, 'plan');
    for (let i = 0; i < 50; i++) x = advanceWeek(gameContext(ctx, x.world), x).game;
    const rec = (n: number) => x.world.films.find((f) => f.id === `alt:film.plan${n}`)!;
    expect(rec(2).credits.some((c) => c.personId === LEAD && c.role === 'lead')).toBe(true);
    expect(leadOnFilm(ctx.db, rec(6))).toEqual({ name: 'Outside Star' });
    expect(rec(6).credits.every((c) => c.role === 'director')).toBe(true);
  });
  it('the pack checker finds a plan for an unknown studio or person', async () => {
    const bad = await load([film(1, 2, { studioId: 'alt:studio.nowhere' }), film(2, 3, { credits: [{ personId: 'alt:actor.nobody', name: 'Nobody', role: 'lead' }] })]);
    expect(bad.issues.filter((i) => i.severity === 'error').length).toBeGreaterThanOrEqual(2);
  });
});

describe('importer: producing companies', () => {
  const f = (n: number, distributors: string[], producers: string[]): SourceFilm => ({
    id: `Q${n}`, title: `Film ${n}`, links: 20, year: 2004 + (n % 4), month: 5, day: 2, directors: [], cast: [], billed: 0, genres: [], distributors, producers, domestic: 50e6,
  });
  const films = [f(1, ['Bluebell'], []), f(2, ['Bluebell'], ['Quill House']), f(3, ['Bluebell'], ['Fern Bank']), f(4, ['Bluebell'], []), f(5, ['Bluebell'], [])];
  const r = pickStudios(defaultBalance, films, 2008, [
    { name: 'Bluebell' }, { name: 'Quill House', role: 'producer', owns: true, releasedBy: 'Bluebell', titles: ['Film 4'] }, { name: 'Fern Bank', role: 'producer', releasedBy: 'Bluebell' },
  ], 18);
  it('an owner keeps its films; a partner\'s stay with the releasing studio, which names it', () => {
    expect(films.map((x) => r.studioOf(x)?.choice.name)).toEqual(['Bluebell', 'Quill House', 'Bluebell', 'Quill House', 'Bluebell']);
    expect(r.partnersOf(films[2]!).map((p) => p.choice.name)).toEqual(['Fern Bank', 'Bluebell']);
  });
});
