/**
 * The gossip column (step 1): sources, rumors that settle against what happens, track records,
 * bounded reliability drift, leaks moved to the column. Information only: the economy is untouched.
 */
import { describe, expect, it } from 'vitest';
import {
  absWeek, advanceWeek, compactGossip, defaultBalance, driftReliability, frontPage, gameContext, greenlight, newGossip, readSaveFile,
  Rng, simplePlan, sourceCards, startGame, trackRecord, voice, playContext, BEHAVIOUR, SAVE_VERSION, type Game, type SimContext,
} from '../engine';
import { loadBase } from './helpers';

const { db, currencyYears } = await loadBase();
const on: SimContext = { cfg: defaultBalance, db, currencyYears };
const offCfg = structuredClone(defaultBalance);
offCfg.gossip.enabled = false;
const off: SimContext = { ...on, cfg: offCfg };
const MID = 'base:studio.ninth_circle';

function play(ctx: SimContext, seed: string, weeks: number): Game {
  let g = startGame(ctx, MID, 1985, seed);
  for (let i = 0; i < weeks; i++) {
    const base = gameContext(ctx, g.world);
    if (g.play.slate.filter((p) => !p.result).length < 3) {
      const plan = simplePlan(playContext(base, g.play), g.play);
      if (plan) g = greenlight(base, g, plan).game;
    }
    g = advanceWeek(base, g).game;
  }
  return g;
}

// One shared two-year game for most checks.
const G = play(on, 'gossip-test', 104);

describe('gossip column', () => {
  it('ships six sources with voices, beats and bounded reliability', () => {
    const sources = Object.values(db.gossip_sources);
    expect(sources.length).toBe(6);
    for (const s of sources) {
      expect(s.intros.length).toBeGreaterThan(0);
      expect(s.beats.length).toBeGreaterThan(0);
      expect(s.reliability).toBeGreaterThanOrEqual(defaultBalance.gossip.minReliability);
      expect(s.reliability).toBeLessThanOrEqual(defaultBalance.gossip.maxReliability);
    }
  });

  it('changes nothing about money or films', () => {
    const a = play(on, 'gossip-econ', 60);
    const b = play(off, 'gossip-econ', 60);
    expect(a.play.cash).toBe(b.play.cash);
    expect(a.play.films.map((f) => f.worldwide)).toEqual(b.play.films.map((f) => f.worldwide));
    expect(b.play.gossip).toBeUndefined();
  });

  it('prints a few rumors a week, each in a source voice', () => {
    const g = G.play.gossip!;
    const weeks = new Set(g.rumors.map((r) => r.week));
    expect(weeks.size).toBeGreaterThan(20);
    for (const r of g.rumors.slice(-30)) {
      const s = db.gossip_sources[r.sourceId]!;
      expect(s.intros.some((i) => r.text.startsWith(i)) || r.text.startsWith(`${s.name}:`)).toBe(true);
      expect(r.text).not.toMatch(/\{\w+\}/);
    }
  });

  it('settles true rumors as called and false ones as missed (rivals and sets exactly)', () => {
    const settled = G.play.gossip!.rumors.filter((r) => r.settled && (r.kind === 'rival' || r.kind === 'set'));
    expect(settled.length).toBeGreaterThan(10);
    for (const r of settled.filter((x) => x.kind === 'rival')) expect(r.settled === 'called').toBe(r.truth);
    // A set rumor names a kind of trouble; only that kind makes it true, and a false one can't come true by luck.
    for (const r of settled.filter((x) => x.kind === 'set')) expect(r.settled === 'called').toBe(!!r.truth);
    // A real casting tip never counts against a source: if the deal falls through it is dropped.
    for (const r of G.play.gossip!.rumors.filter((x) => x.kind === 'casting' && x.truth && x.settled)) expect(r.settled).toBe('called');
  });

  it('keeps a track record per source, and reliable sources call it more often', () => {
    const g = G.play.gossip!;
    const now = absWeek(G.play.date);
    const rate = (id: string) => {
      const t = trackRecord(g, id, now);
      return (t.allCalled) / Math.max(1, t.allCalled + t.allMissed);
    };
    expect(rate('base:source.mae_lindqvist')).toBeGreaterThan(rate('base:source.midnight_wire') + 0.2);
  });

  it('drifts reliability slowly, inside the bounds, and leaves fixed sources alone', () => {
    const cfg = structuredClone(defaultBalance);
    cfg.gossip.driftSd = 30;
    const fixedDb = { ...db, gossip_sources: { ...db.gossip_sources, 'base:source.mae_lindqvist': { ...db.gossip_sources['base:source.mae_lindqvist']!, fixed: true } } };
    const ctx: SimContext = { cfg, db: fixedDb, currencyYears };
    const g = newGossip(ctx);
    for (let y = 1986; y < 2030; y++) {
      driftReliability(ctx, g, y, 'drift');
      for (const v of Object.values(g.reliability)) {
        expect(v).toBeGreaterThanOrEqual(cfg.gossip.minReliability);
        expect(v).toBeLessThanOrEqual(cfg.gossip.maxReliability);
      }
    }
    expect(g.reliability['base:source.mae_lindqvist']).toBe(80);
    // At the shipped rate a year's step is small.
    const slow = newGossip(on);
    driftReliability(on, slow, 1986, 'drift');
    for (const s of Object.values(db.gossip_sources)) expect(Math.abs(slow.reliability[s.id]! - s.reliability)).toBeLessThan(20);
  });

  it('joins intros to the body so the sentence reads', () => {
    const s = db.gossip_sources['base:source.mae_lindqvist']!;
    const rng = new Rng('voice');
    for (let i = 0; i < 20; i++) {
      const t = voice({ rng }, s, 'the word on ‘X’ is long.');
      expect(t).toMatch(/(that the word|: The word)/);
    }
    // Headline-style leaks take intros that end a phrase, or the source's name.
    const leak = voice({ rng }, s, 'Sources: trouble on ‘X’', true);
    expect(leak).toMatch(/: Sources|^Mae/);
  });

  it('shows the column on the front page with source names', () => {
    let shown = 0;
    let g = G;
    for (let i = 0; i < 6; i++) {
      g = advanceWeek(gameContext(on, g.world), g).game;
      const page = frontPage(playContext(gameContext(on, g.world), g.play), g);
      shown += page.gossip.length;
      for (const item of page.gossip) expect(item.source.length).toBeGreaterThan(0);
    }
    expect(shown).toBeGreaterThan(6);
  });

  it('stays small: old settled rumors fold away', () => {
    const g = structuredClone(G.play.gossip!);
    compactGossip(on, g, absWeek(G.play.date) + 200);
    expect(g.rumors.length).toBe(0);
    expect(Object.keys(g.record).length).toBeGreaterThan(0);
  });

  it('saves and loads, and an old save without a column starts one', () => {
    const file = JSON.parse(JSON.stringify({ format: 'studio-head-save', version: SAVE_VERSION, savedAt: '2026-01-01', label: 't', packs: [{ id: 'base', version: '0.2.0' }], play: G.play, world: G.world }));
    const { save } = readSaveFile(file, []);
    expect(save.play.gossip).toEqual(G.play.gossip);
    const old = { ...G, play: { ...G.play, gossip: undefined } };
    const next = advanceWeek(gameContext(on, old.world), old).game;
    expect(next.play.gossip).toBeDefined();
  });

  it('behaviour rumors settle when that side of the person shows, true ones always called', () => {
    const beh = G.play.gossip!.rumors.filter((r) => r.kind === 'behaviour');
    expect(beh.length).toBeGreaterThan(5);
    for (const r of beh) {
      const b = BEHAVIOUR[r.claim]!;
      const p = db.actors[r.subject] ?? db.directors[r.subject] ?? G.world.people.actors.find((a) => a.id === r.subject) ?? G.world.people.directors.find((d) => d.id === r.subject);
      expect(p).toBeDefined();
      if (r.settled) expect(r.settled === 'called').toBe(!!r.truth);
      expect(r.about).toBe(b.stat);
    }
  });

  it('date rumors about your own films settle against the schedule', () => {
    const dates = G.play.gossip!.rumors.filter((r) => r.kind === 'date' && r.settled);
    expect(dates.length).toBeGreaterThan(0);
    for (const r of dates) expect(r.settled === 'called').toBe(!!r.truth);
  });

  it('confirmed-rumor narrowing is on, adds at most half the event, and moves no money', () => {
    expect(defaultBalance.gossip.confirmNarrowing).toBe(true);
    expect(defaultBalance.gossip.confirmNarrowShare).toBeLessThanOrEqual(0.5);
    const cfg = structuredClone(defaultBalance);
    cfg.gossip.confirmNarrowing = false;
    const ctxOff: SimContext = { ...on, cfg };
    const a = play(ctxOff, 'narrow-test', 104);
    const b = play(on, 'narrow-test', 104);
    expect(b.play.cash).toBe(a.play.cash);
    expect(b.play.films.map((f) => f.worldwide)).toEqual(a.play.films.map((f) => f.worldwide));
    let narrower = 0;
    for (const [id, stats] of Object.entries(b.play.discovered)) {
      for (const [stat, r] of Object.entries(stats)) {
        const o = a.play.discovered[id]?.[stat];
        if (!o) continue;
        expect(r.hi - r.lo).toBeLessThanOrEqual(o.hi - o.lo);
        if (r.hi - r.lo < o.hi - o.lo) narrower++;
      }
    }
    const called = b.play.gossip!.rumors.filter((r) => r.kind === 'behaviour' && r.settled === 'called').length;
    if (called) expect(narrower).toBeGreaterThan(0);
  }, 30_000);

  it('source cards show beats, leanings and track record, never reliability', () => {
    const cards = sourceCards(on, G.play);
    expect(cards.length).toBe(6);
    const rory = cards.find((c) => c.source.id === 'base:source.rory_kettering')!;
    expect(rory.leanings[0]!.lean).toBeGreaterThan(0);
    expect(cards.some((c) => c.years.length > 0)).toBe(true);
    expect(Object.keys(cards[0]!)).not.toContain('reliability');
  });
});
