import { describe, expect, it } from 'vitest';
import { contextFor, defaultBalance, isWorking, loadPacks, playableAs } from '../engine';
import { lengthWords, receive, type ReceptionInputs } from '../engine/sim/reception';
import { Rng } from '../engine/rng/rng';
import { fsPackSource } from '../platform/node/fsPackSource';

const ctx = contextFor(await loadPacks(fsPackSource('packs')), structuredClone(defaultBalance));
const film = (over: Partial<ReceptionInputs>): ReceptionInputs => ({
  title: 'The Film', genre: ctx.db.genres['base:genre.action']!, year: 1985, quality: 30, directorVision: 50, directorCommercial: 50, directorName: 'D', leadName: 'L', leadDraw: 40, leadCharisma: 40, budgetRatio: 1, inspired: false, failedGamble: false, beatAudience: 0, ...over,
} as ReceptionInputs);
const lines = (over: Partial<ReceptionInputs>) => Array.from({ length: 300 }, (_, i) => receive(ctx, film(over), new Rng(`r${i}`)).reviews.map((r) => r.quote)).flat();

describe('review lines fit the film', () => {
  it('gives its real running time, and never shows a marker', () => {
    expect([90, 105, 121, 150, 178].map(lengthWords)).toEqual(['ninety minutes', 'an hour and three quarters', 'two hours', 'two and a half hours', 'three hours']);
    const two = lines({ minutes: 121, usualMinutes: 118 });
    expect(two.some((q) => q.includes("two hours I'll never get back"))).toBe(true);
    expect(two.some((q) => /ninety|\[|\{/.test(q))).toBe(false);
  });
  it('only calls a long film too long, and an expensive one expensive', () => {
    expect(lines({ quality: 50, minutes: 100, usualMinutes: 110 }).some((q) => /Too long/.test(q))).toBe(false);
    expect(lines({ quality: 50, minutes: 160, usualMinutes: 110 }).some((q) => /Too long/.test(q))).toBe(true);
    expect(lines({ quality: 50, budgetRatio: 0.5 }).some((q) => /looks expensive/.test(q))).toBe(false);
  });
});

it('everyone working that year can be played', () => {
  const ids = new Set(playableAs(ctx, 1985).map((p) => p.id));
  const adults = [...Object.values(ctx.db.actors), ...Object.values(ctx.db.directors)].filter((p) => isWorking(ctx.cfg, p, 1985, 0) && 1985 - p.birthYear >= 18);
  expect(adults.length).toBeGreaterThan(200);
  expect(adults.filter((p) => !ids.has(p.id))).toEqual([]);
});
