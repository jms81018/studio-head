/**
 * Script supply: submissions follow the studio's focus (genre only), scripts can be commissioned,
 * and unsolicited submissions can be turned off. The quality distribution never changes.
 */
import { describe, expect, it } from 'vitest';
import {
  advanceWeek, commissionProblems, commissionQuote, commissionScript, defaultBalance, gameContext, greenlight, greenlightCosts,
  offerPitches, playContext, readSaveFile, SAVE_VERSION, setSubmissions, simplePlan, startGame, studioFocus,
  type Game, type SimContext,
} from '../engine';
import { loadBase } from './helpers';

const { db, currencyYears } = await loadBase();
const offCfg = structuredClone(defaultBalance);
offCfg.scriptSupply.focusEnabled = false;
const off: SimContext = { cfg: offCfg, db, currencyYears };
const onCfg = structuredClone(defaultBalance);
onCfg.scriptSupply.focusEnabled = true;
const on: SimContext = { ...off, cfg: onCfg };
const HORROR_SHOP = 'base:studio.midnight_reel';
const MID = 'base:studio.ninth_circle';

/** Every pitch from many desks for a fresh game at this studio. */
function desks(ctx: SimContext, studioId: string, n: number, submissions?: 'on' | 'focus' | 'off') {
  let play = startGame(ctx, studioId, 1985, `desks:${studioId}`, undefined, submissions ? { submissions } : {}).play;
  const all = [];
  for (let i = 0; i < n; i++) {
    const r = offerPitches(playContext(ctx, play), play);
    all.push(...r.offers);
    play = r.save;
  }
  return all;
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const sd = (xs: number[]) => Math.sqrt(mean(xs.map((x) => (x - mean(xs)) ** 2)));

describe('script supply', () => {
  it('a studio with specialties gets a focus from them', () => {
    const play = startGame(off, HORROR_SHOP, 1985, 's').play;
    const f = studioFocus(off, play);
    expect(Object.keys(f.weights)).toContain('base:genre.horror');
    expect(f.hard).toBe(false);
  });

  it('soft focus off: the desk is exactly what it was', () => {
    // No focus draws at all when the focus is off, so seeds give the same scripts as before.
    const a = desks(off, HORROR_SHOP, 20).map((o) => o.pitch.script.id);
    const b = desks(off, HORROR_SHOP, 20).map((o) => o.pitch.script.id);
    expect(a).toEqual(b);
  });

  it('soft focus on: about 70% of submissions come from the focus', () => {
    const play = startGame(on, HORROR_SHOP, 1985, 's').play;
    const focus = new Set(Object.keys(studioFocus(on, play).weights));
    const all = desks(on, HORROR_SHOP, 300);
    const share = all.filter((o) => focus.has(o.pitch.script.genre)).length / all.length;
    const before = desks(off, HORROR_SHOP, 300);
    const shareBefore = before.filter((o) => focus.has(o.pitch.script.genre)).length / before.length;
    expect(share).toBeGreaterThan(shareBefore + 0.15);
    // The variety rule (one per genre per desk) caps it below the raw 70% + 30% × focus/9.
    expect(share).toBeLessThan(0.85);
    expect(all.some((o) => !focus.has(o.pitch.script.genre))).toBe(true);
  });

  it('Focus only: every submission is from the focus', () => {
    const play = startGame(off, HORROR_SHOP, 1985, 's').play;
    const focus = new Set(Object.keys(studioFocus(off, play).weights));
    const all = desks(off, HORROR_SHOP, 100, 'focus');
    expect(all.every((o) => focus.has(o.pitch.script.genre))).toBe(true);
    // Desks stay full even when the focus has fewer genres than the desk has places.
    expect(all.length).toBe(100 * defaultBalance.pitch.desk.size);
  });

  it('a pack can set a hard focus on a studio', () => {
    const studio = { ...db.studios[MID]!, scriptFocus: { genres: { 'base:genre.action': 3, 'base:genre.scifi': 1 }, hard: true } };
    const ctx: SimContext = { ...off, db: { ...db, studios: { ...db.studios, [MID]: studio } } };
    const all = desks(ctx, MID, 100);
    expect(new Set(all.map((o) => o.pitch.script.genre))).toEqual(new Set(['base:genre.action', 'base:genre.scifi']));
    const play = startGame(ctx, MID, 1985, 's').play;
    expect(commissionProblems(ctx, play, { genre: 'base:genre.romance', scope: 'standard' }).join(' ')).toMatch(/its own kind/);
  });

  it('the quality distribution is unchanged by the focus', () => {
    const q0 = desks(off, HORROR_SHOP, 400).map((o) => o.pitch.script.quality);
    const q1 = desks(on, HORROR_SHOP, 400).map((o) => o.pitch.script.quality);
    const q2 = desks(off, HORROR_SHOP, 400, 'focus').map((o) => o.pitch.script.quality);
    for (const q of [q1, q2]) {
      expect(Math.abs(mean(q) - mean(q0))).toBeLessThan(1.5);
      expect(Math.abs(sd(q) - sd(q0))).toBeLessThan(1.5);
    }
  });

  it('greenlights teach the focus, except under a hard focus', () => {
    let g = startGame(on, MID, 1985, 'learn');
    const base = gameContext(on, g.world);
    const plan = simplePlan(playContext(base, g.play), g.play)!;
    g = greenlight(base, g, plan).game;
    expect(g.play.focusLearned?.[plan.pitch.script.genre]).toBe(defaultBalance.scriptSupply.learnStep);
    let h = startGame(on, MID, 1985, 'learn', undefined, { submissions: 'focus' });
    const plan2 = simplePlan(playContext(base, h.play), h.play)!;
    h = greenlight(base, h, plan2).game;
    expect(h.play.focusLearned).toBeUndefined();
  });

  it('submissions off: no desk, no scripts memos', () => {
    let g = startGame(off, MID, 1985, 'quiet', undefined, { submissions: 'off' });
    expect(g.play.desk.offers).toHaveLength(0);
    for (let i = 0; i < 20; i++) g = advanceWeek(gameContext(off, g.world), g).game;
    expect(g.play.desk.offers).toHaveLength(0);
    expect(g.play.inbox.some((m) => m.kind === 'scripts')).toBe(false);
    // And back on: the desk fills again.
    g = setSubmissions(g, 'on');
    for (let i = 0; i < 8; i++) g = advanceWeek(gameContext(off, g.world), g).game;
    expect(g.play.desk.offers.length).toBeGreaterThan(0);
  });

  it('a pack can set a studio to start with submissions off', () => {
    const studio = { ...db.studios[MID]!, submissions: 'off' as const };
    const ctx: SimContext = { ...off, db: { ...db, studios: { ...db.studios, [MID]: studio } } };
    expect(startGame(ctx, MID, 1985, 's').play.desk.offers).toHaveLength(0);
  });

  it('a commission: fee now, a slot while written, the script in 8–14 weeks, with the scope asked for', () => {
    let g: Game = startGame(off, MID, 1985, 'order', undefined, { submissions: 'off' });
    const req = { genre: 'base:genre.action', scope: 'big' as const };
    const q = commissionQuote(off, g.play, req);
    expect(q.weeks).toEqual([8 + 3, 14 + 3]);
    const cash = g.play.cash;
    g = commissionScript(off, g, req);
    expect(g.play.cash).toBe(cash - q.fee);
    expect(g.play.commissions).toHaveLength(1);
    const due = g.play.commissions![0]!.due;
    let weeks = 0;
    while (!g.play.development.length && weeks < 30) { g = advanceWeek(gameContext(off, g.world), g).game; weeks++; }
    expect(weeks).toBeGreaterThanOrEqual(q.weeks[0]);
    expect(weeks).toBeLessThanOrEqual(q.weeks[1]);
    expect(g.play.commissions).toHaveLength(0);
    const held = g.play.development[0]!;
    expect(held.commissioned).toBe(true);
    expect(held.pitch.script.genre).toBe('base:genre.action');
    expect(held.pitch.script.scope).toBe(defaultBalance.scriptSupply.commission.scopes.big);
    expect(held.price).toBe(q.fee);
    expect(g.play.inbox.some((m) => /Writers' room/.test(m.title))).toBe(true);
    expect(due).toBeGreaterThan(0);
  });

  it('commissions count against the development limit', () => {
    let g: Game = startGame(off, MID, 1985, 'cap');
    const req = { genre: 'base:genre.drama', scope: 'small' as const };
    while (!commissionProblems(off, g.play, req).length) g = commissionScript(off, g, req);
    expect(commissionProblems(off, g.play, req).join(' ')).toMatch(/limit/);
  });

  it('a director attached locks their fee for the greenlight', () => {
    let g: Game = startGame(off, MID, 1985, 'dir', undefined, { submissions: 'off' });
    const directorId = Object.keys(db.directors).find((id) => !commissionProblems(off, g.play, { genre: 'base:genre.drama', scope: 'standard', directorId: id }).length)!;
    g = commissionScript(off, g, { genre: 'base:genre.drama', scope: 'standard', directorId });
    while (!g.play.development.length) g = advanceWeek(gameContext(off, g.world), g).game;
    const held = g.play.development[0]!;
    expect(held.director?.id).toBe(directorId);
    const ctx = playContext(gameContext(off, g.world), g.play);
    const costs = greenlightCosts(ctx, g.play, { pitch: held.pitch, directorId, cast: [], budget: 0, marketing: 0 });
    expect(costs.fees).toBe(held.director!.fee);
    expect(costs.scriptPaid).toBe(true);
  });

  it('the quality of commissioned scripts is drawn from the same distribution', () => {
    const qs: number[] = [];
    for (let i = 0; i < 300; i++) {
      let g: Game = startGame(off, MID, 1985, `qual${i}`, undefined, { submissions: 'off' });
      g = commissionScript(off, g, { genre: 'base:genre.comedy', scope: 'standard' });
      g = { ...g, play: { ...g.play, commissions: g.play.commissions!.map((c) => ({ ...c, due: 0 })) } };
      g = advanceWeek(gameContext(off, g.world), g).game;
      qs.push(g.play.development[0]!.pitch.script.quality);
    }
    const desk = desks(off, MID, 300).map((o) => o.pitch.script.quality);
    // The desk keeps its decent-desk rule, so it sits a touch higher; the raw draw is mean 50 sd 17 plus the prestige shift.
    expect(Math.abs(mean(qs) - (50 + defaultBalance.pitch.desk.prestigeShift * (db.studios[MID]!.prestige - 50) / 50))).toBeLessThan(2.5);
    expect(Math.abs(sd(qs) - 17)).toBeLessThan(2);
    expect(mean(desk)).toBeGreaterThanOrEqual(mean(qs) - 1);
  }, 180_000);

  it('settings, focus and commissions survive a save', () => {
    let g: Game = startGame(on, MID, 1985, 'save', undefined, { submissions: 'focus' });
    g = commissionScript(on, g, { genre: 'base:genre.horror', scope: 'small' });
    g = greenlight(gameContext(on, g.world), g, simplePlan(playContext(on, g.play), g.play)!).game;
    const file = JSON.parse(JSON.stringify({ format: 'studio-head-save', version: SAVE_VERSION, savedAt: '2026-01-01', label: 't', packs: [{ id: 'base', version: '0.2.0' }], play: g.play, world: g.world }));
    const back = readSaveFile(file, []).save.play;
    expect(back.settings).toEqual(g.play.settings);
    expect(back.commissions).toEqual(g.play.commissions);
    expect(back.commissionCounter).toBe(1);
  });
});

describe('focus cap', () => {
  it('greenlighting one genre over and over can\'t make it more than maxLearnedShare of submissions', () => {
    const cap = defaultBalance.scriptSupply.maxLearnedShare;
    for (const id of [MID, HORROR_SHOP, 'base:studio.silver_harbor']) {
      let play = startGame(on, id, 1985, 'cap').play;
      play = { ...play, focusLearned: { 'base:genre.romance': 1000 } };
      const f = studioFocus(on, play);
      const t = Object.values(f.weights).reduce((a, b) => a + b, 0);
      const p = f.share * f.weights['base:genre.romance']! / t + (1 - f.share) / Object.keys(db.genres).length;
      expect(p).toBeLessThanOrEqual(cap + 1e-9);
    }
  });
});
