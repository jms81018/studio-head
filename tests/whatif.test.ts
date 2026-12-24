import { describe, expect, it } from 'vitest';
import {
  advanceWeek, applyScenarios, combinePackSources, contextFor, defaultBalance, gameContext, greenlight, loadPacks, memoryPackSource, passProject, playContext, readSaveFile, restoreSave, rivalSlate,
  scenarioClashes, scenarioIssues, startGame, toSaveFile, type Game, type SimContext,
} from '../engine';
import { fsPackSource } from '../platform/node/fsPackSource';
import { loadBase, PACKS_DIR } from './helpers';

/** An invented universe in 2008 with planned films, one idea and a few scenarios. */
const base = await loadBase();
const alt = (v: unknown) => JSON.parse(JSON.stringify(v).replace(/base:(actor|director|studio)\./g, 'alt:$1.')) as Record<string, any>[];
const later = (rows: object) => alt(Object.values(rows)).map((p) => ({ ...p, birthYear: p.birthYear + 23, debutYear: p.debutYear + 23, portrait: undefined }));
const ME = 'alt:studio.ninth_circle';
const RIVAL = 'alt:studio.silver_harbor';
const [LEAD, SECOND, THIRD] = Object.values(base.db.actors).filter((a) => a.debutYear <= 1983 && a.birthYear > 1945).map((a) => a.id.replace('base:', 'alt:')) as [string, string, string];
const [HELM, OTHER_HELM] = Object.values(base.db.directors).filter((d) => d.debutYear <= 1983).map((d) => d.id.replace('base:', 'alt:')) as [string, string];
const film = (n: string, week: number, more: object = {}) => ({
  id: `alt:film.${n}`, title: `Film ${n}`, studioId: RIVAL, year: 2008, week, genre: 'base:genre.action', budget: 60e6,
  credits: [{ personId: LEAD, name: 'Known Lead', role: 'lead' }, { personId: HELM, name: 'Known Helmer', role: 'director' }], ...more,
});
const scenario = (n: string, ...changes: object[]) => ({ id: `alt:scenario.${n}`, name: `Scenario ${n}`, changes });
const files = {
  'pack.json': { id: 'alt', name: 'Alt', version: '1.0.0', formatVersion: 1, dependencies: ['base'], currencyYear: 1985, universe: { startYear: 2008, startWeek: 1 } },
  'actors.json': later(base.db.actors), 'directors.json': later(base.db.directors), 'studios.json': alt(Object.values(base.db.studios)),
  'planned_films.json': [film('a', 20), film('b', 30), film('c', 40), film('mine', 45, { studioId: ME })],
  'film_ideas.json': [film('idea', 25)],
  'scenarios.json': [
    scenario('recast', { do: 'cast', film: 'alt:film.a', person: SECOND }),
    scenario('recast2', { do: 'cast', film: 'alt:film.a', replaces: LEAD, person: THIRD }),
    scenario('cancel', { do: 'project', film: 'alt:film.a', to: 'cancel' }),
    scenario('rest', { do: 'project', film: 'alt:film.b', to: 'move', year: 2008, week: 33 }, { do: 'crew', film: 'alt:film.b', person: OTHER_HELM }, { do: 'project', film: 'alt:film.c', to: 'studio', studio: ME }, { do: 'cast', film: 'alt:film.idea', person: SECOND }, { do: 'project', film: 'alt:film.idea', to: 'make', week: 26 }),
  ],
};
const load = (f: object) => loadPacks(combinePackSources(fsPackSource(PACKS_DIR), memoryPackSource({ alt: f as never })), { universe: 'alt' });
const res = await load(files);
const on = structuredClone(defaultBalance);
on.boxOffice.plannedFilms!.enabled = true;
const ctx = contextFor(res, on);
const S = (n: string) => `alt:scenario.${n}`;
const ctxOf = (c: SimContext, g: Game) => playContext(gameContext(c, g.world), g.play);
const slate = (g: Game) => rivalSlate(ctxOf(ctx, g), g.play, 2008).map((f) => `${f.record.id.slice(9)}@${f.record.week}`);

describe('scenarios about planned films', () => {
  it('load without complaints, and ideas stay off the calendar', () => {
    expect(res.issues.filter((i) => i.severity !== 'info')).toEqual([]);
    expect(slate(startGame(ctx, ME, 2008, 's'))).toEqual(['a@20', 'b@30', 'c@40']);
  });
  it('change nothing when none is picked', () => {
    const g = startGame(ctx, ME, 2008, 's');
    expect(startGame(ctx, ME, 2008, 's', undefined, { scenarios: [] })).toEqual(g);
    expect(g.world.whatIf).toBeUndefined();
    expect(gameContext(ctx, { ...g.world, people: { actors: [], directors: [] } })).toBe(ctx);
  });
  it('move, recast, hand over and make films', () => {
    const g = startGame(ctx, ME, 2008, 's', undefined, { scenarios: [S('recast'), S('rest')] });
    expect(slate(g)).toEqual(['a@20', 'idea@26', 'b@33']);
    const db = ctxOf(ctx, g).db;
    expect(db.planned_films['alt:film.a']!.credits[0]!.personId).toBe(SECOND);
    expect(db.planned_films['alt:film.b']!.credits[1]!.personId).toBe(OTHER_HELM);
    expect(db.planned_films['alt:film.c']!.studioId).toBe(ME);
    expect(db.planned_films['alt:film.idea']!.credits[0]!.personId).toBe(SECOND);
    expect(g.play.decisions!.map((d) => d.do).sort()).toEqual(['cast', 'cast', 'crew', 'make', 'move', 'studio']);
    expect(g.play.inbox.some((m) => m.title === 'The world as it stands')).toBe(true);
    // The pack itself is untouched.
    expect(ctx.db.planned_films['alt:film.a']!.credits[0]!.personId).toBe(LEAD);
  });
  it('clash when they decide the same thing differently', () => {
    const at = (...n: string[]) => scenarioClashes(ctx.db, n.map((x) => ctx.db.scenarios[S(x)]!)).length;
    expect(at('recast', 'recast2')).toBe(1);
    expect(at('recast', 'cancel')).toBe(1);
    expect(at('recast', 'rest')).toBe(0);
    expect(scenarioIssues(ctx, [S('recast'), S('cancel')])[0]).toMatch(/never made/);
    expect(() => startGame(ctx, ME, 2008, 's', undefined, { scenarios: [S('recast'), S('cancel')] })).toThrow(/clash/);
  });
  it('stay in the save, also when the mod no longer has the scenario', async () => {
    let g = startGame(ctx, ME, 2008, 's', undefined, { scenarios: [S('cancel'), S('rest')] });
    for (let i = 0; i < 3; i++) g = advanceWeek(gameContext(ctx, g.world), g).game;
    const bare = await load({ ...files, 'scenarios.json': [], 'film_ideas.json': [] });
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(g.play, res.packs, 'now', 'x', g.world))), bare.packs).save;
    expect(back.play.decisions).toEqual(g.play.decisions);
    const r = restoreSave(contextFor(bare, on), back);
    expect(rivalSlate(playContext(r.base, r.play), r.play, 2008).map((f) => f.record.id)).toEqual(['alt:film.idea', 'alt:film.b']);
  });
  it('log what the player does differently', () => {
    const g = startGame(ctx, ME, 2008, 's');
    const p = g.play.projects![0]!;
    const passed = passProject(gameContext(ctx, g.world), g, p.planId);
    expect(passed.play.decisions).toMatchObject([{ by: 'you', do: 'pass', filmId: 'alt:film.mine' }]);
    const rich = { ...g, play: { ...g.play, cash: 1e9, bookings: [] } };
    const choice = (lead: string) => ({ pitch: p.pitch, directorId: p.directorId!, cast: p.cast.map((c, i) => (i ? c : { ...c, personId: lead })), budget: p.budgetNeeded, beatIds: [], release: p.release, marketing: 1e6 });
    const c = gameContext(ctx, g.world);
    expect(greenlight(c, rich, choice(LEAD)).game.play.decisions).toBeUndefined();
    const free = Object.keys(c.db.actors).find((id) => id !== LEAD && !g.play.bookings.some((b) => b.personId === id) && c.db.actors[id]!.debutYear < 2005 && !c.db.actors[id]!.attachedTo)!;
    expect(greenlight(c, rich, choice(free)).game.play.decisions).toMatchObject([{ by: 'you', do: 'cast' }]);
  });
});

describe('scenarios about finished films', () => {
  const home = contextFor(base, defaultBalance);
  const id = 'base:scenario.someone_else_hunts';
  const filmId = 'base:film.the_extreme_hunter';
  it('give the film new results and move fame by the difference', () => {
    const a = applyScenarios(home, [id], 1985, 'x')!;
    const now = a.whatIf.films[filmId]!;
    expect(now.credits.find((c) => c.role === 'lead')!.personId).toBe('base:actor.buck_stoddard');
    expect(now.gross).not.toEqual(home.db.films[filmId]!.gross);
    expect(now.budget).toBe(home.db.films[filmId]!.budget);
    expect(applyScenarios(home, [id], 1985, 'x')).toEqual(a);
    expect(applyScenarios(home, [id], 1985, 'y')!.whatIf.films[filmId]!.gross).not.toEqual(now.gross);
    // The old lead loses the hit; everyone else in the business is left alone.
    expect(a.fame.find((f) => f.personId === 'base:actor.cole_brannigan')!.delta).toBeLessThan(0);
    expect(a.fame.every((f) => ['base:actor.cole_brannigan', 'base:actor.buck_stoddard'].includes(f.personId))).toBe(true);
  });
  it('take a film that was never made out of the history book', () => {
    const g = startGame(home, 'base:studio.ninth_circle', 1985, 'x', undefined, { scenarios: ['base:scenario.hunt_called_off'] });
    expect(gameContext(home, g.world).db.films[filmId]).toBeUndefined();
    const r = restoreSave(home, readSaveFile(JSON.parse(JSON.stringify(toSaveFile(g.play, base.packs, 'now', 'x', g.world))), base.packs).save);
    expect(r.history.films.some((f) => f.id === filmId)).toBe(false);
    expect(home.db.films[filmId]).toBeDefined();
  });
});

describe('the checker', () => {
  it('reports missing people, contradictions and changes that do nothing', async () => {
    const r = await load({ ...files, 'scenarios.json': [
      scenario('bad', { do: 'cast', film: 'alt:film.a', person: 'alt:actor.nobody' }, { do: 'project', film: 'alt:film.zzz', to: 'cancel' }),
      scenario('same', { do: 'cast', film: 'alt:film.a', person: LEAD }, { do: 'crew', film: 'alt:film.idea', person: OTHER_HELM }),
      scenario('self', { do: 'project', film: 'alt:film.b', to: 'cancel' }, { do: 'cast', film: 'alt:film.b', person: SECOND }),
    ] });
    const of = (n: string) => r.issues.filter((i) => i.path === S(n)).map((i) => `${i.severity}: ${i.message}`).join('\n');
    expect(of('bad')).toMatch(/unknown actor[^]*unknown film/);
    expect(of('same')).toMatch(/warning: .*already have the job[^]*only an idea/);
    expect(of('self')).toMatch(/error: .*contradict/);
  });
});
