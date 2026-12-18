import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { combinePackSources, loadPacks, memoryPackSource } from '../engine';
import { fsPackSource } from '../platform/node/fsPackSource';
import { PACKS_DIR } from './helpers';

const manifest = (id: string, extra: Record<string, unknown> = {}) => ({
  id, name: id, version: '1.0.0', formatVersion: 1, ...extra,
});

const genre = (id: string) => ({
  id, name: 'Action', color: '#ff0000', audienceSize: 1, internationalAppeal: 1, familyAppeal: 20,
  criticBias: 0, legs: 1, typicalBudget: 1e7, castWeights: { action: 1 },
});

const actor = (id: string, over: Record<string, unknown> = {}) => ({
  id, name: { first: 'Test', last: 'Person' }, gender: 'female', birthYear: 1950, debutYear: 1970,
  career: { curve: 'steady' }, salary: { base: 100000 },
  stats: { range: 50, charisma: 50, draw: 50, action: 50, comedy: 50, drama: 50 },
  hidden: { consistency: 50, ego: 50, leakRisk: 50, professionalism: 50 },
  ...over,
});

const basePack = {
  'pack.json': manifest('base'),
  'genres.json': [genre('base:genre.action')],
  'actors.json': [actor('base:actor.alpha'), actor('base:actor.beta')],
};

describe('pack loader', () => {
  it('loads the shipped base pack with no errors or warnings', async () => {
    const res = await loadPacks(fsPackSource(PACKS_DIR));
    const problems = res.issues.filter((i) => i.severity !== 'info');
    expect(problems).toEqual([]);
    expect(res.packs.map((p) => p.manifest.id)).toContain('base');
  });

  it('logs a mod replacing a base record as a non-contested override', async () => {
    const res = await loadPacks(memoryPackSource({
      base: basePack,
      mod_a: { 'pack.json': manifest('mod_a', { dependencies: ['base'] }), 'actors.json': [actor('base:actor.alpha', { bio: 'A' })] },
    }));
    expect(res.db.actors['base:actor.alpha']!.bio).toBe('A');
    expect(res.conflicts).toHaveLength(1);
    expect(res.conflicts[0]).toMatchObject({ kind: 'replaced', id: 'base:actor.alpha', winner: 'mod_a', overridden: ['base'], contested: false });
  });

  it('flags two mods replacing the same record as a contested conflict, naming both', async () => {
    const res = await loadPacks(memoryPackSource({
      base: basePack,
      mod_a: { 'pack.json': manifest('mod_a', { dependencies: ['base'] }), 'actors.json': [actor('base:actor.alpha', { bio: 'A' })] },
      mod_b: { 'pack.json': manifest('mod_b', { dependencies: ['base'] }), 'actors.json': [actor('base:actor.alpha', { bio: 'B' })] },
    }));
    expect(res.db.actors['base:actor.alpha']!.bio).toBe('B'); // alphabetical tie-break: mod_b loads last
    const contested = res.conflicts.filter((c) => c.contested);
    expect(contested).toHaveLength(1);
    expect(contested[0]).toMatchObject({ winner: 'mod_b', id: 'base:actor.alpha' });
    expect(contested[0]!.overridden).toEqual(['base', 'mod_a']);
    expect(res.origins['base:actor.alpha']!.writers).toEqual(['base', 'mod_a', 'mod_b']);
  });

  it('respects loadAfter over alphabetical order', async () => {
    const res = await loadPacks(memoryPackSource({
      base: basePack,
      aaa: { 'pack.json': manifest('aaa', { loadAfter: ['zzz'] }), 'actors.json': [actor('base:actor.alpha', { bio: 'aaa' })] },
      zzz: { 'pack.json': manifest('zzz'), 'actors.json': [actor('base:actor.alpha', { bio: 'zzz' })] },
    }));
    expect(res.packs.filter((p) => p.status === 'loaded').sort((a, b) => a.order - b.order).map((p) => p.manifest.id)).toEqual(['base', 'zzz', 'aaa']);
    expect(res.db.actors['base:actor.alpha']!.bio).toBe('aaa');
  });

  it('applies patches field by field and logs patch-vs-patch conflicts', async () => {
    const res = await loadPacks(memoryPackSource({
      base: basePack,
      mod_a: { 'pack.json': manifest('mod_a'), 'patches.json': [{ target: 'base:actor.alpha', set: { 'hidden.ego': 90, bio: 'diva' } }] },
      mod_b: { 'pack.json': manifest('mod_b'), 'patches.json': [{ target: 'base:actor.alpha', set: { 'hidden.ego': 10 } }, { target: 'base:actor.beta', set: { 'stats.draw': 99 } }] },
    }));
    const alpha = res.db.actors['base:actor.alpha']!;
    expect(alpha.hidden.ego).toBe(10);
    expect(alpha.bio).toBe('diva');
    expect(res.db.actors['base:actor.beta']!.stats.draw).toBe(99);
    const egoFight = res.conflicts.find((c) => c.kind === 'patched' && c.contested);
    expect(egoFight).toMatchObject({ winner: 'mod_b', overridden: ['mod_a'], fields: ['hidden.ego'] });
    // beta was only touched by mod_b: logged, not contested
    expect(res.conflicts.find((c) => c.id === 'base:actor.beta')).toMatchObject({ contested: false });
  });

  it('rejects a patch that would make a record invalid, and keeps the original', async () => {
    const res = await loadPacks(memoryPackSource({
      base: basePack,
      mod_a: { 'pack.json': manifest('mod_a'), 'patches.json': [{ target: 'base:actor.alpha', set: { 'stats.draw': 250 } }] },
    }));
    expect(res.db.actors['base:actor.alpha']!.stats.draw).toBe(50);
    expect(res.issues.some((i) => i.severity === 'error' && i.message.includes('patch not applied'))).toBe(true);
  });

  it('supports removing records via patches and reports dangling references', async () => {
    const res = await loadPacks(memoryPackSource({
      base: {
        ...basePack,
        'studios.json': [{
          id: 'base:studio.s', name: 'S', shortName: 'S', founded: 1950, tier: 'major', colors: { primary: '#000000', secondary: '#ffffff' },
          cash: 1, prestige: 1, distribution: { domestic: 1, international: 1 }, brand: { familyFriendly: 1, prestige: 1, edgy: 1, blockbuster: 1 },
        }],
        'films.json': [{
          id: 'base:film.f', title: 'F', year: 1980, studioId: 'base:studio.s', genre: 'base:genre.action', rating: 'R', budget: 1,
          gross: { domestic: 1, international: 1 }, criticScore: 50, audienceScore: 50, credits: [{ personId: 'base:actor.alpha', role: 'lead' }],
        }],
      },
      mod_a: { 'pack.json': manifest('mod_a'), 'patches.json': [{ target: 'base:actor.alpha', remove: true }] },
    }));
    expect(res.db.actors['base:actor.alpha']).toBeUndefined();
    expect(res.conflicts.some((c) => c.kind === 'removed')).toBe(true);
    expect(res.issues.some((i) => i.path === 'base:film.f' && i.message.includes('unknown actor'))).toBe(true);
  });

  it('reports bad records with a precise path and skips only that record', async () => {
    const res = await loadPacks(memoryPackSource({
      base: { ...basePack, 'actors.json': [actor('base:actor.ok'), actor('base:actor.bad', { stats: { range: 50, charisma: 500, draw: 50, action: 50, comedy: 50, drama: 50 } })] },
    }));
    expect(Object.keys(res.db.actors)).toEqual(['base:actor.ok']);
    const err = res.issues.find((i) => i.severity === 'error')!;
    expect(err.file).toBe('actors.json');
    expect(err.path).toBe('[1].stats.charisma');
  });

  it('rejects ids of the wrong type for the file', async () => {
    const res = await loadPacks(memoryPackSource({ base: { ...basePack, 'actors.json': [actor('base:director.alpha')] } }));
    expect(res.db.actors).toEqual({});
    expect(res.issues.some((i) => i.message.includes('expected "actor"'))).toBe(true);
  });

  it('merges folder-style collections (actors/*.json) and warns on unknown files', async () => {
    const res = await loadPacks(memoryPackSource({
      base: basePack,
      mod_a: {
        'pack.json': manifest('mod_a'),
        'actors/leads.json': [actor('mod_a:actor.one')],
        'actors/single.json': actor('mod_a:actor.two'),
        'weapons.json': [],
        'critics.json': [],
      },
    }));
    expect(res.db.actors['mod_a:actor.one']).toBeDefined();
    expect(res.db.actors['mod_a:actor.two']).toBeDefined();
    expect(res.issues.filter((i) => i.severity === 'warning').map((i) => i.file)).toEqual(['weapons.json']); // critics.json is reserved
  });

  it('skips packs with missing dependencies, and packs that depend on skipped packs', async () => {
    const res = await loadPacks(memoryPackSource({
      base: basePack,
      a: { 'pack.json': manifest('a', { dependencies: ['missing'] }) },
      b: { 'pack.json': manifest('b', { dependencies: ['a'] }) },
    }));
    const status = Object.fromEntries(res.packs.map((p) => [p.manifest.id, p.status]));
    expect(status).toEqual({ base: 'loaded', a: 'skipped', b: 'skipped' });
  });

  it('detects load order cycles', async () => {
    const res = await loadPacks(memoryPackSource({
      base: basePack,
      a: { 'pack.json': manifest('a', { loadAfter: ['b'] }) },
      b: { 'pack.json': manifest('b', { loadAfter: ['a'] }) },
    }));
    expect(res.packs.find((p) => p.manifest.id === 'a')!.status).toBe('skipped');
    expect(res.issues.some((i) => i.message.includes('cycle'))).toBe(true);
  });

  it('only loads enabled packs when a list is given', async () => {
    const res = await loadPacks(memoryPackSource({ base: basePack, mod_a: { 'pack.json': manifest('mod_a') } }), { enabled: ['base'] });
    expect(res.packs.find((p) => p.manifest.id === 'mod_a')!.status).toBe('skipped');
    expect(res.hasErrors).toBe(false);
  });

  it('resolves portraits to pack-relative asset keys and falls back when missing', async () => {
    const res = await loadPacks(memoryPackSource({
      base: {
        ...basePack,
        'images/actors/alpha.png': 'PNG',
        'actors.json': [actor('base:actor.alpha', { portrait: 'images/actors/alpha.png' }), actor('base:actor.beta', { portrait: 'images/actors/nope.png' })],
      },
    }));
    expect(res.db.actors['base:actor.alpha']!.portrait).toBe('base/images/actors/alpha.png');
    expect(res.db.actors['base:actor.beta']!.portrait).toBeUndefined();
    expect(res.issues.some((i) => i.severity === 'warning' && i.message.includes('placeholder'))).toBe(true);
  });

  it('combines several sources (bundled packs + a mods folder)', async () => {
    const mods = memoryPackSource({ mod_a: { 'pack.json': manifest('mod_a', { dependencies: ['base'] }), 'actors.json': [actor('mod_a:actor.new')] } });
    const res = await loadPacks(combinePackSources(fsPackSource(PACKS_DIR), mods));
    expect(res.db.actors['mod_a:actor.new']).toBeDefined();
    expect(res.db.actors['base:actor.dana_whitlock']).toBeDefined();
  });
});

describe('example mods (examples/mods)', () => {
  it('load cleanly on top of base and show their deliberate conflicts', async () => {
    const examples = fileURLToPath(new URL('../examples/mods', import.meta.url));
    const res = await loadPacks(combinePackSources(fsPackSource(PACKS_DIR), fsPackSource(examples)));
    expect(res.issues.filter((i) => i.severity !== 'info')).toEqual([]);
    expect(res.conflicts.filter((c) => c.contested).map((c) => c.id).sort()).toEqual(['base:actor.dana_whitlock', 'base:director.viktor_allard']);
    expect(res.db.directors['base:director.viktor_allard']!.hidden.ego).toBe(70);
    expect(res.db.actors['base:actor.dana_whitlock']!.hidden.leakRisk).toBe(60);
    expect(res.db.actors['base:actor.dana_whitlock']!.career.curve).toBe('late_bloomer');
  });
});
