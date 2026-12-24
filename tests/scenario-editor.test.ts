import { describe, expect, it } from 'vitest';
import { applyScenarios, checkMod, combinePackSources, contextFor, defaultBalance, editedDatabase, editModFiles, EDITABLE, getPath, loadPacks, memoryPackSource, modIssues, newEditMod, newRecordId, putRecord, readEditMod, renameEditMod, scenarioCheck, usesOf, type EditMod } from '../engine';
import { fsPackSource } from '../platform/node/fsPackSource';
import { loadBase, PACKS_DIR } from './helpers';

const res = await loadBase(), base = res.db, ctx = contextFor(res, defaultBalance);
const film = base.films['base:film.the_extreme_hunter']!, holder = Object.keys(base.rights_holders)[0]!;
const add = (mod: EditMod, changes: unknown[], name = 'Other hunter') => {
  const id = newRecordId(mod, base, 'scenarios', name);
  return { id, mod: putRecord(mod, base, 'scenarios', { id, name, about: '', changes }) };
};
const recast = { do: 'cast', film: film.id, part: 'lead', person: 'base:actor.buck_stoddard' };

describe('scenarios in the database editor', () => {
  it('are saved in the mod, survive a rename, load, and change the world as the preview says', async () => {
    let { mod, id } = add(newEditMod('Mine'), [recast]);
    // A scenario can use somebody the same mod adds.
    const person = newRecordId(mod, base, 'actors', 'June Okafor');
    mod = putRecord(mod, base, 'actors', { ...JSON.parse(JSON.stringify(base.actors['base:actor.buck_stoddard'])), id: person, name: { first: 'June', last: 'Okafor' } });
    mod = putRecord(mod, base, 'scenarios', { id, name: 'Other hunter', about: '', changes: [{ ...recast, person }] });
    mod = renameEditMod(mod, 'Other worlds', 'me');
    id = id.replace(/^[^:]+/, mod.manifest.id);
    expect(modIssues(mod, base)).toEqual([]);
    expect(scenarioCheck(mod, base, id).filter((p) => p.severity === 'error')).toEqual([]);
    const said = applyScenarios({ ...ctx, db: editedDatabase(mod, base) }, [id], 1985, 'x')!;
    expect(said.log[0]!.now).toBe('June Okafor');

    const src = combinePackSources(fsPackSource(PACKS_DIR), memoryPackSource({ [mod.dir]: editModFiles(mod) }));
    const loaded = await loadPacks(src);
    expect(loaded.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(applyScenarios(contextFor(loaded, defaultBalance), [id], 1985, 'x')!.log).toEqual(said.log);
    expect((await readEditMod(src, mod.dir)).added.scenarios[id]).toEqual(mod.added.scenarios[id]);
  });

  it('cannot be saved empty, and says what is wrong with a change', () => {
    const empty = add(newEditMod('Mine'), []);
    expect(modIssues(empty.mod, base)).toHaveLength(1);
    const wrong = add(newEditMod('Mine'), [recast, { do: 'project', film: film.id, to: 'cancel' }, { do: 'owner', property: 'base:property.nope', to: holder }]);
    const said = scenarioCheck(wrong.mod, base, wrong.id).map((p) => p.message).join('\n');
    expect(said).toMatch(/contradict/);
    expect(said).toMatch(/change 3: unknown property/);
  });
});

describe('the rest of the editor', () => {
  it('checks the mod without repeating what was wrong before it', () => {
    expect(checkMod(newEditMod('Mine'), base)).toEqual([]);
    const f = Object.values(base.franchises)[0]!;
    const mod = putRecord(newEditMod('Mine'), base, 'franchises', { ...f, ownerStudioId: 'base:studio.nobody' });
    expect(checkMod(mod, base)).toMatchObject([{ id: f.id, collection: 'franchises', severity: 'error' }]);
  });
  it('finds where a record is used', () => {
    expect(usesOf(base, film.credits.find((c) => c.role === 'lead')!.personId).map((u) => u.id)).toContain(film.id);
    expect(usesOf(base, holder).some((u) => u.collection === 'properties')).toBe(true);
    expect(usesOf(base, 'base:actor.nobody')).toEqual([]);
  });
  it('writes a patch of one field for every kind of record it can edit', () => {
    const field = { rights_holders: 'fidelityDemand', franchises: 'fanbase', critics: 'harshness', gossip_sources: 'reliability' } as const;
    for (const c of ['rights_holders', 'franchises', 'critics', 'gossip_sources'] as const) {
      const r = Object.values(base[c])[0]! as unknown as Record<string, unknown>, v = Number(getPath(r, field[c])) + 1;
      const mod = putRecord(newEditMod('Mine'), base, c, { ...r, [field[c]]: v });
      expect(mod.patches[String(r.id)]).toEqual({ [field[c]]: v });
      expect(modIssues(mod, base)).toEqual([]);
    }
    expect(EDITABLE).toContain('scenarios');
  });
});
