import { beforeAll, describe, expect, it } from 'vitest';
import {
  actorOptions, advanceWeek, castFeeScale, CASTING_STYLES, castInStyle, castTheRest, castingBudgets, characterSuit, defaultBalance, draftPlan, gameContext, greenlight, partFee, partProblem,
  playContext, readSaveFile, roleClash, saveToText, scriptParts, simplePlan, slotFor, starPower, startGame, toSaveFile, absWeek,
  type BalanceConfig, type Game, type SimContext,
} from '../engine';
import { loadBase } from './helpers';

let base: SimContext;
const NINTH = 'base:studio.ninth_circle';
const withCasting = (x: Partial<BalanceConfig['casting']>): SimContext => ({ ...base, cfg: { ...defaultBalance, casting: { ...defaultBalance.casting, ...x } } });
const ON = { ensembles: true, overlap: true, rivalCasts: true };
const script = (id: string, scope: number, genre = 'base:genre.action') => ({ id, scope, genre });
const ctxOf = (b: SimContext, g: Game) => playContext(gameContext(b, g.world), g.play);
beforeAll(async () => { const res = await loadBase(); base = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears }; });

describe('the parts of a script', () => {
  it("asks for today's three people while bigger casts are off, each with a character", () => {
    const off = withCasting({ ensembles: false });
    expect(scriptParts(off, script('a', 2.4)).map((p) => p.role)).toEqual(['lead', 'supporting', 'supporting']);
    expect(scriptParts(off, script('a', 1, 'base:genre.animation')).map((p) => p.role)).toEqual(['voice', 'voice', 'supporting']);
    for (const p of scriptParts(off, script('a', 1))) expect(p.character.name.length).toBeGreaterThan(1);
  });

  it('grows the cast with the scope, one to fourteen parts to fill, and is the same every time', () => {
    const on = withCasting(ON);
    const need = (scope: number) => Array.from({ length: 60 }, (_, i) => scriptParts(on, script(`s${i}`, scope)).filter((p) => !p.optional).length);
    expect(new Set(need(0.6))).toEqual(new Set([3]));
    expect(Math.min(...need(1))).toBeGreaterThanOrEqual(4); expect(Math.max(...need(1))).toBeLessThanOrEqual(7);
    expect(new Set(need(1.5))).toEqual(new Set([8]));
    expect(Math.min(...need(2.2))).toBeGreaterThanOrEqual(10); expect(Math.max(...need(2.2))).toBeLessThanOrEqual(14);
    expect(scriptParts(withCasting(ON), script('x', 2.2))).toEqual(scriptParts(withCasting(ON), script('x', 2.2)));
    const names = scriptParts(on, script('x', 2.2)).map((p) => p.character.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('pays full rates up to belowLeadPay times what two supporting players cost, then shares that out (cameos aside)', () => {
    const on = withCasting(ON);
    const share = on.cfg.salary.roleShare;
    for (const scope of [0.6, 1, 1.5, 2.3]) {
      const roles = scriptParts(on, script('fee', scope)).filter((p) => !p.optional).map((p) => p.role);
      const full = roles.slice(1).reduce((s, r) => s + share[r], 0);
      expect(full * castFeeScale(on, roles)).toBeCloseTo(Math.min(full, on.cfg.casting.belowLeadPay * 2 * share.supporting), 6);
      if (scope <= 1) expect(castFeeScale(on, roles)).toBe(1); else expect(castFeeScale(on, roles)).toBeLessThan(1);
    }
    expect(castFeeScale(on, ['voice', 'voice', 'supporting'])).toBe(1);
  });

  it("knows who suits a character, and doesn't move fit while that is off", () => {
    const ch = { name: 'X', type: 'Y', gender: 'female' as const, age: { min: 30, max: 40 }, traits: [], suits: ['tough'] };
    const who = { birthYear: 1935, gender: 'male' as const, tags: ['clown'] };
    expect(characterSuit(base, who, ch, 1985)).toEqual({ ageGap: 10, rewrite: true, type: false, points: 0 });
    const on = withCasting({ characterFit: { ...defaultBalance.casting.characterFit, enabled: true } });
    expect(characterSuit(on, who, ch, 1985).points).toBeLessThan(characterSuit(on, { ...who, birthYear: 1950, tags: ['tough'] }, ch, 1985).points);
  });

  it('lets a co-lead lift star power at the set share, never lower it', () => {
    const on = withCasting(ON);
    const d = { year: 1985, week: 1 };
    const solo = (id: string) => starPower(on, [{ personId: id, role: 'lead' }], d).draw;
    const ranked = Object.keys(on.db.actors).sort((a, b) => solo(a) - solo(b));
    const people = [ranked[0]!, ranked.at(-1)!];
    const w = on.cfg.casting.coLeadStarShare;
    const both = starPower(on, [{ personId: people[0]!, role: 'lead' }, { personId: people[1]!, role: 'co_lead' }], d).draw;
    expect(both).toBeCloseTo((solo(people[0]!) + w * solo(people[1]!)) / (1 + w), 6);
    expect(starPower(on, [{ personId: people[1]!, role: 'lead' }, { personId: people[0]!, role: 'co_lead' }], d).draw).toBeCloseTo(solo(people[1]!), 6);
  });
});

describe('cast the rest', () => {
  const setup = (seed: string) => {
    const b = withCasting(ON);
    const g = startGame(b, NINTH, 1985, seed);
    const ctx = ctxOf(b, g);
    const offer = g.play.desk.offers[0]!;
    const s = { ...offer.pitch.script, scope: 2 };
    const pitch = { ...offer.pitch, script: s };
    const options = actorOptions(ctx, g.play, draftPlan(g.play, pitch, offer.budgetNeeded));
    return { ctx, s, options, parts: scriptParts(ctx, s), g, need: offer.budgetNeeded };
  };

  it('keeps locked picks, stays inside the budget, never doubles anyone and leaves cameos alone', () => {
    for (const seed of ['r1', 'r2', 'r3']) {
      const { ctx, s, options, parts, g, need } = setup(seed);
      const star = options.find((o) => !partProblem(ctx, o, parts[0]!))!;
      const locked = parts.map((p, i) => (i === 0 ? slotFor(p, star.actor.id) : null));
      const { least, usual, most } = castingBudgets(ctx, s, options, locked, need, g.play.date);
      expect(least).toBeLessThanOrEqual(usual); expect(usual).toBeLessThanOrEqual(most);
      for (const budget of [least, usual, (usual + most) / 2, most]) {
        const out = castTheRest(ctx, s, options, locked, budget, g.play.date);
        expect(out.spent).toBeLessThanOrEqual(budget + 1);
        expect(out.cast[0]).toEqual(locked[0]);
        const ids = out.cast.flatMap((c) => (c ? [c.personId] : []));
        expect(new Set(ids).size).toBe(ids.length);
        parts.forEach((p, i) => {
          if (p.optional) expect(out.cast[i]).toBeNull(); else expect(out.cast[i]?.role).toBe(p.role);
          const o = out.cast[i] && options.find((x) => x.actor.id === out.cast[i]!.personId);
          if (o) expect(partProblem(ctx, o, p)).toBeUndefined();
        });
      }
    }
  });

  it('casts in the style asked for, spends only what it is worth, and brings new faces the second time', () => {
    let repeats = 0, asked = 0;
    const sum: Record<string, { lead: number; spent: number; age: number; aList: number; of: number }> = {};
    for (const seed of ['s1', 's2', 's3', 's4', 's5', 's6']) {
      const { ctx, s, options, parts, g, need } = setup(seed);
      const open = parts.map(() => null);
      const by = new Map(options.map((o) => [o.actor.id, o]));
      for (const { id } of CASTING_STYLES) {
        const { usual, most } = castingBudgets(ctx, s, options, open, need, g.play.date, id);
        const run = (budget: number, seen?: Map<string, number>) => castInStyle(ctx, s, options, open, budget, need, g.play.date, id, seen);
        const out = run(usual);
        // More money on the table changes nothing: the budget is a ceiling.
        expect(run(most * 3)).toEqual(out);
        expect(out.spent).toBeLessThan(usual);
        expect(run(out.spent / 2).spent).toBeLessThanOrEqual(out.spent / 2);
        const picks = out.cast.flatMap((c) => (c ? [c.personId] : []));
        expect(picks.length).toBe(parts.filter((p) => !p.optional).length);
        const again = run(usual, new Map(picks.map((p) => [p, 1]))).cast.flatMap((c) => (c ? [c.personId] : []));
        // Somebody may come back when hardly anyone else is right for a part.
        const back = again.filter((p) => picks.includes(p)).length;
        expect(back).toBeLessThanOrEqual(picks.length / 2);
        repeats += back; asked += picks.length;
        // A man isn't offered for a woman's part, or the reverse; the player can still choose that by hand.
        for (const c of [out, run(usual, new Map(picks.map((p) => [p, 1])))]) c.cast.forEach((x, i) => {
          const wants = parts[i]!.character.gender;
          if (x && wants !== 'any') expect(by.get(x.personId)!.actor.gender).toBe(wants);
        });
        const t = (sum[id] ??= { lead: 0, spent: 0, age: 0, aList: 0, of: 0 });
        t.lead += by.get(picks[0]!)!.stats.draw!; t.spent += out.spent; t.age += by.get(picks[0]!)!.age;
        out.cast.forEach((c, i) => { if (c && ['supporting', 'ensemble'].includes(parts[i]!.role)) { t.of++; if (by.get(c.personId)!.stats.draw! >= 70) t.aList++; } });
      }
    }
    expect(repeats / asked).toBeLessThan(0.15);
    const { stars, balanced, rising, character } = sum as Record<'stars' | 'balanced' | 'rising' | 'character', (typeof sum)[string]>;
    expect(stars.lead).toBeGreaterThan(balanced.lead);
    expect(balanced.lead).toBeGreaterThan(character.lead);
    expect(character.lead).toBeGreaterThan(rising.lead);
    expect(stars.spent).toBeGreaterThan(balanced.spent);
    expect(balanced.spent).toBeGreaterThan(rising.spent);
    expect(rising.age).toBeLessThan(balanced.age);
    for (const t of Object.values(sum)) expect(t.aList / t.of).toBeLessThan(0.05);
  });

  it('never suggests a big name, by fame or by price, for a small part', () => {
    for (const seed of ['b1', 'b2', 'b3']) {
      const { ctx, s, options, parts, g, need } = setup(seed), by = new Map(options.map((o) => [o.actor.id, o]));
      for (const { id } of CASTING_STYLES) castInStyle(ctx, s, options, parts.map(() => null), Infinity, need, g.play.date, id).cast.forEach((c, i) => {
        if (c && ['supporting', 'ensemble'].includes(parts[i]!.role)) expect(by.get(c.personId)!.standing, `${id} ${parts[i]!.role}`).toBeLessThan(0.2);
      });
    }
  });

  it('can make big names refuse or charge more for small parts, off until approved', () => {
    expect(defaultBalance.casting.bigNames.enabled).toBe(false);
    const { ctx, options, parts } = setup('b1'), cfg = structuredClone(ctx.cfg); cfg.casting.bigNames.enabled = true;
    const on = { ...ctx, cfg }, ens = { ...parts[0]!, role: 'ensemble' as const }, all = [...parts, ens];
    const quiet = options.filter((o) => o.stats.draw! < cfg.casting.starDraw), at = (min: number, max: number) => quiet.find((o) => o.standing >= min && o.standing < max)!;
    expect(partProblem(on, at(0.2, 9), ens)).toBeTruthy(); expect(partProblem(ctx, at(0.2, 9), ens)).toBeUndefined();
    const mid = at(0.12, 0.2), small = at(0, 0.1);
    expect(partFee(on, mid, ens, all)).toBeGreaterThanOrEqual(Math.floor(mid.fees.ensemble * 3));
    expect(partFee(on, small, ens, all)).toBe(partFee(ctx, small, ens, all));
  });

  it('leaves the smallest parts open when the money cannot stretch', () => {
    const { ctx, s, options, parts, g } = setup('r4');
    const cheapest = Math.min(...options.filter((o) => !partProblem(ctx, o, parts[0]!)).map((o) => partFee(ctx, o, parts[0]!, parts)));
    const out = castTheRest(ctx, s, options, parts.map(() => null), cheapest * 1.05, g.play.date);
    expect(out.cast[0]).not.toBeNull();
    expect(out.spent).toBeLessThanOrEqual(cheapest * 1.05);
    expect(out.cast.some((c, i) => !c && !parts[i]!.optional)).toBe(true);
  });
});

describe('the narrow availability rule', () => {
  it('lets a character actor overlap small parts, not two leads, and books stars as before', () => {
    const b = withCasting(ON);
    const g = startGame(b, NINTH, 1985, 'overlap');
    const ctx = ctxOf(b, g);
    const now = absWeek(g.play.date);
    const by = actorOptions(ctx, g.play, draftPlan(g.play, g.play.desk.offers[0]!.pitch, 1e6));
    const star = by.find((o) => o.stats.draw! >= 75)!.actor.id, small = by.find((o) => o.stats.draw! < 45)!.actor.id;
    const job = (personId: string, role: 'lead' | 'supporting', filmId: string) => ({ personId, role, from: now, to: now + 20, filmId, title: 'T', studioId: 's' });
    const play = (...l: ReturnType<typeof job>[]) => ({ ...g.play, bookings: l });
    expect(roleClash(ctx, play(job(star, 'supporting', 'a')), star, now, now + 5, 'supporting')).toBeDefined();
    expect(roleClash(ctx, play(job(small, 'supporting', 'a')), small, now, now + 5, 'lead')).toBeUndefined();
    expect(roleClash(ctx, play(job(small, 'lead', 'a')), small, now, now + 5, 'supporting')).toBeUndefined();
    expect(roleClash(ctx, play(job(small, 'lead', 'a')), small, now, now + 5, 'lead')).toBeDefined();
    expect(roleClash(ctx, play(job(small, 'supporting', 'a'), job(small, 'supporting', 'b')), small, now, now + 5, 'ensemble')).toBeDefined();
    const off = { ...ctx, cfg: { ...ctx.cfg, casting: { ...ctx.cfg.casting, overlap: false } } };
    expect(roleClash(off, play(job(small, 'supporting', 'a')), small, now, now + 5, 'cameo')).toBeDefined();
  });

  it('plays two years with full casts, credits the characters, and saves them', () => {
    const b = withCasting(ON);
    let g = startGame(b, NINTH, 1985, 'full-casts');
    const start = g.play.date.year;
    while (g.play.date.year < start + 2) {
      const c = gameContext(b, g.world);
      const plan = simplePlan(playContext(c, g.play), g.play);
      if (plan) g = greenlight(c, g, plan).game;
      g = advanceWeek(c, g).game;
    }
    const mine = g.world.films.filter((f) => f.source === 'player');
    expect(mine.length).toBeGreaterThan(2);
    expect(mine.some((f) => f.credits.length > 5)).toBe(true);
    for (const f of mine) for (const c of f.credits) if (c.role !== 'director') expect(c.as).toBeTruthy();
    const rivals = g.world.films.filter((f) => f.source === 'background' && f.year === start + 1 && f.week > 30);
    expect(rivals.reduce((t, f) => t + f.credits.length, 0) / rivals.length).toBeGreaterThan(4);
    for (const f of rivals) { const ids = f.credits.map((c) => c.personId); expect(new Set(ids).size).toBe(ids.length); }
    const back = readSaveFile(JSON.parse(saveToText(toSaveFile(g.play, [], new Date(0).toISOString(), 'x', g.world))), []);
    expect(JSON.stringify(back)).toContain('"co_lead"');
  });
});
