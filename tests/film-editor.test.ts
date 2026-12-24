import { describe, expect, it } from 'vitest';
import { checkMod, combinePackSources, editModFiles, loadPacks, memoryPackSource, modIssues, newEditMod, newRecordId, putRecord, readEditMod } from '../engine';
import { fsPackSource } from '../platform/node/fsPackSource';
import { loadBase, PACKS_DIR } from './helpers';

const res = await loadBase(), base = res.db;
const copy = (v: unknown) => JSON.parse(JSON.stringify(v)) as Record<string, unknown>;

describe('films and review lines in the database editor', () => {
  it('saves a changed film, a new one and a critic’s own lines, and loads them back', async () => {
    const old = base.films['base:film.the_extreme_hunter']!, critic = base.critics['base:critic.harriet_vance']!;
    let mod = newEditMod('Mine');
    mod = putRecord(mod, base, 'films', { ...copy(old), criticScore: 91, credits: old.credits.map((c) => (c.role === 'lead' ? { ...c, as: 'Colt' } : c)) });
    const id = newRecordId(mod, base, 'films', 'The Long Ferry');
    mod = putRecord(mod, base, 'films', { ...copy(old), id, title: 'The Long Ferry', year: 1979 });
    mod = putRecord(mod, base, 'critics', { ...copy(critic), quotes: { ...critic.quotes, rave: ['{title} is worth the ferry fare.'] } });
    expect(modIssues(mod, base)).toEqual([]);
    expect(Object.keys(mod.patches[old.id]!).sort()).toEqual(['credits', 'criticScore']);

    const src = combinePackSources(fsPackSource(PACKS_DIR), memoryPackSource({ [mod.dir]: editModFiles(mod) }));
    const loaded = await loadPacks(src);
    expect(loaded.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(loaded.db.films[old.id]).toMatchObject({ criticScore: 91, title: old.title });
    expect(loaded.db.films[old.id]!.credits.find((c) => c.role === 'lead')!.as).toBe('Colt');
    expect(loaded.db.films[id]!.year).toBe(1979);
    expect(loaded.db.critics[critic.id]!.quotes.rave).toEqual(['{title} is worth the ferry fare.']);
    expect(loaded.db.critics[critic.id]!.quotes.pan).toEqual(critic.quotes.pan);
    expect((await readEditMod(src, mod.dir)).patches).toEqual(mod.patches);
  });

  it('stops a film with nobody picked, and points out somebody who doesn’t exist', () => {
    const old = copy(base.films['base:film.the_extreme_hunter']);
    const blank = putRecord(newEditMod('Mine'), base, 'films', { ...old, credits: [{ personId: '', role: 'lead' }] });
    expect(modIssues(blank, base)[0]!.collection).toBe('films');
    const ghost = putRecord(newEditMod('Mine'), base, 'films', { ...old, credits: [{ personId: 'base:actor.nobody_at_all', role: 'lead' }] });
    expect(checkMod(ghost, base).some((i) => i.collection === 'films')).toBe(true);
  });
});
