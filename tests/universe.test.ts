import { describe, expect, it } from 'vitest';
import {
  advanceWeek, baseLeaks, combinePackSources, contextFor, createWorldBuilder, defaultBalance, emptyWorld, firstStartYear, gameContext, greenlight, loadPacks, memoryPackSource, newEditMod,
  editModFiles, personStatsAt, playContext, putRecord, readSaveFile, rollPotential, saveUniverse, simplePlan, startGame, toSaveFile, weekendChart, type Game, type SimContext,
} from '../engine';
import { fsPackSource } from '../platform/node/fsPackSource';
import { loadBase, PACKS_DIR } from './helpers';

/**
 * A made-up replacement universe: the base pack's people, studios and history moved to 2008 under plain invented
 * names, with every hidden trait unset.
 */
const base = await loadBase();
const SHIFT = 23;
const alt = (v: unknown) => JSON.parse(JSON.stringify(v).replace(/base:(actor|director|studio|film)\./g, 'alt:$1.')) as Record<string, any>[];
const unset = (h: Record<string, number>) => Object.fromEntries(Object.keys(h).map((k) => [k, 50]));
const people = (rows: object, tag: string): Record<string, any>[] => alt(Object.values(rows)).map((p, i) => ({
  ...p, name: { first: `${tag}`, last: `Number${i}` }, bio: '', portrait: undefined, birthYear: p.birthYear + SHIFT, debutYear: p.debutYear + SHIFT, hidden: unset(p.hidden), ext: {},
}));
const files = {
  'pack.json': { id: 'alt', name: 'Alternative Universe', version: '1.0.0', formatVersion: 1, dependencies: ['base'], currencyYear: 1985, universe: { startYear: 2008, lastStartYear: 2012, rollHidden: true } },
  'actors.json': people(base.db.actors, 'Actora'),
  'directors.json': people(base.db.directors, 'Directa'),
  'studios.json': alt(Object.values(base.db.studios)).map((s, i) => ({ ...s, name: `Altstudio ${i} Pictures`, shortName: `Altstudio ${i}`, bio: '', ext: {} })),
  'films.json': alt(Object.values(base.db.films)).map((f, i) => ({
    id: f.id, title: `Altfilm ${i}`, year: f.year + SHIFT, week: f.week, studioId: f.studioId, genre: f.genre, rating: f.rating, budget: f.budget, gross: f.gross,
    criticScore: f.criticScore, audienceScore: f.audienceScore, credits: f.credits.map((c: { personId: string; role: string }) => ({ personId: c.personId, role: c.role })),
  })),
};
const baseMod = { 'pack.json': { id: 'basemod', name: 'A base mod', version: '1.0.0', formatVersion: 1, dependencies: ['base'] }, 'patches.json': [{ target: 'base:actor.dana_whitlock', set: { 'stats.draw': 99 } }] };
const source = (more: Record<string, Record<string, unknown>> = {}) => combinePackSources(fsPackSource(PACKS_DIR), memoryPackSource({ alt: files, basemod: baseMod, ...more }));
const res = await loadPacks(source(), { universe: 'alt' });
const ctx = contextFor(res, defaultBalance);
const STUDIO = 'alt:studio.ninth_circle';

function play(ctxBase: SimContext, seed: string, weeks: number): Game {
  let g = startGame(ctxBase, STUDIO, 2008, seed);
  for (let i = 0; i < weeks; i++) {
    const b = gameContext(ctxBase, g.world);
    if (g.play.slate.filter((p) => !p.result).length < 3) { const p = simplePlan(playContext(b, g.play), g.play); if (p) g = greenlight(b, g, p).game; }
    g = advanceWeek(gameContext(ctxBase, g.world), g).game;
  }
  return g;
}

describe('replacement universes: loading', () => {
  it('without choosing one, the base universe loads exactly as before', async () => {
    const r = await loadPacks(source());
    expect(r.universe?.id).toBe('base');
    expect(r.universes.map((u) => u.id)).toEqual(['base', 'alt']);
    expect(r.packs.find((p) => p.manifest.id === 'alt')!.status).toBe('skipped');
    expect(Object.keys(r.db.actors).length).toBe(Object.keys(base.db.actors).length);
    expect(r.db.actors['base:actor.dana_whitlock']!.stats.draw).toBe(99);
    expect(contextFor(base, defaultBalance).cfg).toBe(defaultBalance);
  });
  it('replaces every person, studio, film and franchise, and keeps the rules', () => {
    expect(res.issues.filter((i) => i.severity !== 'info')).toEqual([]);
    expect(baseLeaks(base.db, JSON.stringify({ ...res.db, lists: {} }))).toEqual([]);
    expect(Object.keys(res.db.genres)).toEqual(Object.keys(base.db.genres));
    expect(Object.keys(res.db.critics).length).toBeGreaterThan(3);
    expect(res.packs.find((p) => p.manifest.id === 'basemod')!.skipReason).toMatch(/another universe/);
  });
  it('an unknown universe is reported and falls back to the base', async () => {
    const r = await loadPacks(source(), { universe: 'nope' });
    expect(r.universe?.id).toBe('base');
    expect(r.hasErrors).toBe(true);
  });
  it('editor changes belong to the universe, load last, and survive a rebuilt pack', async () => {
    const id = 'alt:actor.dana_whitlock';
    let mod = newEditMod('My edits', 'me', [], { id: 'alt', currencyYear: 1985 });
    const rec = JSON.parse(JSON.stringify(res.db.actors[id])) as Record<string, any>;
    rec.stats.draw = 91; rec.hidden.ego = 80;
    mod = putRecord(mod, res.db, 'actors', rec);
    // The importer ran again: the pack's own numbers changed.
    const rebuilt = { ...files, 'actors.json': files['actors.json'].map((a) => (a.id === id ? { ...a, stats: { ...a.stats, draw: 12, range: 33 } } : a)) };
    const src = combinePackSources(fsPackSource(PACKS_DIR), memoryPackSource({ alt: rebuilt, 'my-edits': editModFiles(mod), zz: { 'pack.json': { id: 'zz', name: 'zz', version: '1.0.0', formatVersion: 1, dependencies: ['alt'] }, 'patches.json': [{ target: id, set: { 'stats.draw': 5 } }] } }));
    const r = await loadPacks(src, { universe: 'alt' });
    expect(r.db.actors[id]!.stats).toMatchObject({ draw: 91, range: 33 });
    // A trait set by hand is kept; the others are still rolled.
    const g = startGame(contextFor(r, defaultBalance), STUDIO, 2008, 'edits');
    const p = playContext(contextFor(r, defaultBalance), g.play).db.actors[id]!;
    expect(p.hidden.ego).toBe(80);
    const b = await loadPacks(src);
    expect(b.packs.find((x) => x.manifest.id === 'my_edits')!.status).toBe('skipped');
  });
});

describe('replacement universes: play', () => {
  const g = play(ctx, 'alt', 110);

  it('opens in its own first year on its own history, with nothing simulated', () => {
    expect(firstStartYear(ctx)).toBe(2008);
    expect(createWorldBuilder(ctx, 2008, 'x').step(0)).toBe(true);
    expect(() => createWorldBuilder(ctx, 1985, 'x')).toThrow();
    expect(() => createWorldBuilder(ctx, 2013, 'x')).toThrow();
    const s = startGame(ctx, STUDIO, 2008, 'x');
    expect(s.world.people.actors).toEqual([]);
    expect(s.world.films.every((f) => f.year === 2008)).toBe(true);
  });
  it('shows nothing of the base universe after two years of play', () => {
    expect(g.play.films.length).toBeGreaterThan(2);
    expect(baseLeaks(base.db, JSON.stringify(g))).toEqual([]);
  });
  it('writes about its people in the neutral voice unless the pack asks for the full one', async () => {
    const full = await loadPacks(source({ alt: { ...files, 'pack.json': { ...files['pack.json'], universe: { ...files['pack.json'].universe, tone: 'full' } } } }), { universe: 'alt' });
    const lines = Object.keys(base.db.lists).filter((k) => k.startsWith('headlines.'));
    expect(lines.some((k) => k.includes('neutral.') || k.includes('fixed.'))).toBe(false);
    for (const k of lines) expect(full.db.lists[k]).toEqual(base.db.lists[k]);
    const neutral = Object.entries(res.db.lists).filter(([k]) => k.startsWith('headlines.'));
    expect(neutral.length).toBeGreaterThan(lines.length);
    // No invented misbehaviour, injuries or private life, and no words put in anyone's mouth.
    const bad = /tantrum|toxic|shouting|poison|walk(s|ed) off|war on|feud|crutches|ligament|rib\b|going through something|turning up late|impossible|haven.t spoken|\{(star|director|costar|client)\} (says|said|swears|called|hates|wants a (raise|bigger))/i;
    // Agents are invented, so their pitches may speak; the staff names are invented too.
    for (const [k, words] of neutral) if (!/agent|staff/.test(k)) for (const w of words) expect(w, k).not.toMatch(bad);
    expect(JSON.stringify(g)).not.toMatch(/tantrum|clashed on set|walked off|injured during|a feud on|difficult to work with/);
  });
  it('can open in the first week of January; everything else still opens in March', () => {
    const jan = { ...ctx, universe: { ...ctx.universe!, startWeek: 1 } };
    let j = startGame(jan, STUDIO, 2008, 'jan');
    expect(j.play.date).toEqual({ year: 2008, week: 1 });
    expect(startGame(ctx, STUDIO, 2008, 'jan').play.date.week).toBe(10);
    expect(startGame(contextFor(base, defaultBalance), 'base:studio.ninth_circle', 1985, 'jan').play.date.week).toBe(10);
    // The holdovers from last year's holidays fill the chart, and the board proposes this year's goals.
    expect(weekendChart(gameContext(jan, j.world), j).length).toBeGreaterThan(5);
    expect(j.play.board!.year).toBe(2008);
    expect(j.play.board!.proposed.length).toBe(4);
    for (let i = 0; i < 52; i++) j = advanceWeek(gameContext(jan, j.world), j).game;
    expect(j.play.date).toEqual({ year: 2009, week: 1 });
    expect(j.play.board!.history.map((h) => h.year)).toEqual([2008]);
    expect(j.play.board!.year).toBe(2009);
  });
  it('invents no newcomers', () => {
    expect(g.world.people).toEqual({ actors: [], directors: [] });
  });
  it('rolls hidden traits once per save, differently in each', () => {
    const traits = (seed: string) => { const s = startGame(ctx, STUDIO, 2008, seed); return Object.values(playContext(ctx, s.play).db.actors).map((a) => a.hidden.ego); };
    const a = traits('one');
    expect(traits('one')).toEqual(a);
    expect(traits('two')).not.toEqual(a);
    const mean = a.reduce((t, x) => t + x, 0) / a.length;
    expect(mean).toBeGreaterThan(41); expect(mean).toBeLessThan(49);
  });
  it('does not mark down stars whose real careers began after 1985', () => {
    const star = Object.values(res.db.actors).find((a) => a.debutYear >= 1990 && a.debutYear <= 1998 && a.stats.draw > 70)!;
    const late = personStatsAt(ctx.cfg, star, { year: star.debutYear + 1, week: 1 }).stats.draw!;
    const asNewcomer = personStatsAt(defaultBalance, star, { year: star.debutYear + 1, week: 1 }).stats.draw!;
    expect(late).toBeGreaterThan(asNewcomer);
  });
  it('is remembered by the save, which refuses to open in another universe', () => {
    const file = JSON.parse(JSON.stringify(toSaveFile(g.play, res.packs, 'now', 'label', g.world)));
    expect(saveUniverse(file)).toBe('alt');
    expect(readSaveFile(file, res.packs).save.universe).toBe('alt');
    expect(() => readSaveFile(file, base.packs)).toThrow(/universe/);
    const old = JSON.parse(JSON.stringify(toSaveFile(startGame(contextFor(base, defaultBalance), 'base:studio.ninth_circle', 1985, 'b').play, base.packs, 'now', 'l', emptyWorld())));
    expect(old.universe).toBeUndefined();
    expect(() => readSaveFile(old, res.packs)).toThrow(/universe/);
  });
});

describe('newcomer potential rolled per save', () => {
  const people = Object.fromEntries(Array.from({ length: 60 }, (_, i) => {
    const a = structuredClone(Object.values(base.db.actors)[i]!);
    return [`x:${i}`, { ...a, id: `x:${i}`, debutYear: 2008 + (i % 6), stats: { ...a.stats, draw: 20 + i } }];
  }));
  const roll = (seed: string) => rollPotential(people, seed, 2008, { luck: 0.3, years: 3 });
  it('is on', () => expect(defaultBalance.aging.newcomerRoll!.enabled).toBe(true));
  it('deals the same peaks out again, differently in each save, leaving skills alone', () => {
    const draws = (r: typeof people) => Object.values(r).map((a) => a.stats.draw);
    expect(draws(roll('a'))).toEqual(draws(roll('a')));
    expect(draws(roll('a'))).not.toEqual(draws(roll('b')));
    expect(draws(roll('a')).sort()).toEqual(draws(people).sort());
    for (const [id, a] of Object.entries(roll('a'))) expect({ ...a.stats, draw: 0 }).toEqual({ ...people[id]!.stats, draw: 0 });
  });
  it('still favours the big names', () => {
    const seeds = Array.from({ length: 40 }, (_, i) => `s${i}`);
    const mean = (id: string) => seeds.reduce((s, x) => s + roll(x)[id]!.stats.draw, 0) / seeds.length;
    expect(mean('x:59')).toBeGreaterThan(mean('x:3') + 20);
    expect(Math.min(...seeds.map((x) => roll(x)['x:59']!.stats.draw))).toBeLessThan(60);
  });
});
