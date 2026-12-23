import { describe, expect, it } from 'vitest';
import { contextFor, defaultBalance, loadPacks, personStatsAt } from '../engine';
import type { FilmRecord } from '../engine/model/world';
import { fameReview } from '../engine/sim/fameLife';
import { fsPackSource } from '../platform/node/fsPackSource';

const base = await loadPacks(fsPackSource('packs'));
const cfg = structuredClone(defaultBalance);
cfg.aging.fameLife!.enabled = true;
const on = contextFor(base, cfg);
const draw = (id: string, year = 1986) => personStatsAt(cfg, on.db.actors[id]!, { year, week: 1 }).stats.draw!;
const everyone = Object.values(on.db.actors).filter((a) => a.debutYear < 1984 && 1986 - a.birthYear < 60);
const stars = everyone.filter((a) => draw(a.id) >= 65).map((a) => a.id);
const young = everyone.filter((a) => draw(a.id) < 50 && 1986 - a.birthYear < 34).map((a) => a.id);
const film = (id: string, who: string, gross: number): FilmRecord => ({ ...structuredClone(Object.values(base.db.films)[0]!), id, title: id, year: 1985, week: 5, budget: 10e6, domestic: gross, international: 0, credits: [{ personId: who, role: 'lead' }] }) as unknown as FilmRecord;
const seeds = Array.from({ length: 30 }, (_, i) => `s${i}`);
const review = (films: FilmRecord[]) => seeds.flatMap((s) => fameReview(on, films, 1986, s));

describe('fame that rises and fades (trial, off by default)', () => {
  it('does nothing until switched on', () => {
    expect(defaultBalance.aging.fameLife!.enabled).toBe(false);
    expect(fameReview(contextFor(base, defaultBalance), young.map((id) => film(`f-${id}`, id, 90e6)), 1986, 's')).toEqual([]);
  });
  it('makes breakouts earn it, and different ones in each save', () => {
    const hits = young.map((id) => film(`hit-${id}`, id, 60e6));
    const out = review(hits).filter((c) => c.reason.startsWith('broke out'));
    expect(out.length).toBeGreaterThan(20);
    expect(out.every((c) => c.delta > 0 && draw(c.personId) + c.delta <= 100)).toBe(true);
    expect(review(young.map((id) => film(`dud-${id}`, id, 4e6))).filter((c) => c.delta > 0)).toEqual([]);
    const names = (s: string) => fameReview(on, hits, 1986, s).filter((c) => c.delta > 0).map((c) => c.personId).join();
    expect(names('s1')).toBe(names('s1'));
    expect(new Set(seeds.map(names)).size).toBeGreaterThan(20);
  });
  it('cools stars, more when they are in everything', () => {
    const lost = (n: number) => { const l = review(stars.flatMap((id) => Array.from({ length: n }, (_, i) => film(`f${i}-${id}`, id, 12e6)))).filter((c) => stars.includes(c.personId)); return l.reduce((s, c) => s + c.delta, 0); };
    expect(lost(1)).toBeLessThan(0);
    expect(lost(5)).toBeLessThan(lost(1));
  });
});
