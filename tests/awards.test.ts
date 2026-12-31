import { describe, expect, it } from 'vitest';
import {
  advanceWeek, awardBodies, awardHistory, awardNight, categoriesIn, ceremonyNow, contenders, contextFor, defaultBalance, eligibleFilms, fromAbsWeek, gameContext, historyFilms, honours, lastDecided, nominationWeek, raceOdds, proposeGoals, Rng,
  readSaveFile, toSaveFile, startGame, type Game, type SimContext,
} from '../engine';
import { loadBase } from './helpers';

const res = await loadBase(), ctx = contextFor(res, defaultBalance);
const critics = ctx.db.awards['base:award.critics']!, industry = ctx.db.awards['base:award.industry']!;
const weeks = (g: Game, n: number, c: SimContext = ctx) => { for (let i = 0; i < n; i++) g = advanceWeek(gameContext(c, g.world), g).game; return g; };
const start = startGame(ctx, 'base:studio.silver_harbor', 1985, 'awards');
const later = weeks(start, 52);

describe('awards season', () => {
  it('keeps to the calendar: critics in December of the same year, the industry the spring after', () => {
    expect(fromAbsWeek(awardNight(critics, 1990))).toEqual({ year: 1990, week: critics.week });
    expect(fromAbsWeek(nominationWeek(industry, 1990)!)).toEqual({ year: 1991, week: industry.nominations });
    expect(fromAbsWeek(awardNight(industry, 1990))).toEqual({ year: 1991, week: industry.week });
    expect(lastDecided(industry, { year: 1991, week: industry.week - 1 })).toBe(1989);
    expect(lastDecided(industry, { year: 1991, week: industry.week })).toBe(1990);
    const films = historyFilms(ctx.db, { films: [] }, 1985);
    // A film opening after the critics have voted waits a year.
    const late = films.find((f) => f.year === 1983 && f.week > critics.closes)!;
    expect(eligibleFilms(critics, films, 1983)).not.toContain(late);
    expect(eligibleFilms(critics, films, 1984)).toContain(late);
  });

  it('has a past on day one: one winner a category a year, the same every time', () => {
    const past = awardHistory(ctx, start.play, start.world);
    for (const b of awardBodies(ctx)) for (const c of categoriesIn(b, 1980)) {
      const won = past.filter((r) => r.awardId === b.id && r.year === 1980 && r.category === c.id && r.won);
      expect(won.length, `${b.id} ${c.id}`).toBe(1);
      if (c.gender) expect([c.gender, 'nonbinary']).toContain(ctx.db.actors[won[0]!.personId!]!.gender);
    }
    expect(awardHistory(contextFor(res, defaultBalance), start.play, { films: [], awards: [] })).toEqual(past);
    expect(honours(past, (r) => r.personId)[0]!.wins).toBeGreaterThan(1);
  });

  it('hardly ever puts an animated film up for the main prizes, but still has a prize for them', () => {
    const past = awardHistory(ctx, start.play, start.world);
    for (const b of awardBodies(ctx)) {
      const cat = new Map(b.categories.map((c) => [c.id, c]));
      const animated = past.filter((r) => r.awardId === b.id && ctx.db.films[r.filmId!]?.genre === 'base:genre.animation');
      expect(animated.filter((r) => cat.get(r.category)!.for === 'picture' && !cat.get(r.category)!.genre).length).toBeLessThanOrEqual(1);
      expect(animated.some((r) => cat.get(r.category)!.genre === 'base:genre.animation')).toBe(true);
    }
  });

  it('runs in a game, is kept in the save, and leaves money and films alone', () => {
    const nights = later.world.awards;
    expect(new Set(nights.map((r) => r.awardId)).size).toBe(2);
    expect(nights.filter((r) => r.awardId === industry.id && r.won).length).toBe(later.play.awards!.find((s) => s.awardId === industry.id)!.done ? categoriesIn(industry, 1984).length : 10);
    // The race in progress isn't in the record yet.
    expect(later.play.awards!.find((s) => s.awardId === industry.id)).toMatchObject({ year: 1985 });
    expect(nights.some((r) => r.awardId === industry.id && r.year === 1985)).toBe(false);
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(later.play, res.packs, 't', 'l', later.world))), res.packs).save;
    expect(back.play.awards).toEqual(later.play.awards);
    expect(back.world.awards).toEqual(nights);
    expect(later.play.inbox.filter((i) => i.kind === 'awards').length).toBeGreaterThan(1);

    const off = { ...ctx, cfg: { ...ctx.cfg, awards: { ...ctx.cfg.awards, enabled: false } } };
    const without = weeks(startGame(off, "base:studio.silver_harbor", 1985, "awards"), 52, off);
    expect(without.world.awards).toEqual([]);
    expect(later.play.cash).toBe(without.play.cash);
    expect(later.world.films).toEqual(without.world.films);
    // Gossip only gains talk about the races.
    expect(later.play.gossip!.rumors.filter((r) => r.kind !== 'award')).toEqual(without.play.gossip!.rumors);
    expect(later.play.discovered).toEqual(without.play.discovered);
    expect(later.play.board).toEqual(without.play.board);
  });

  it('gives odds that add up, and the favourite wins more often than not but not always', () => {
    const films = historyFilms(ctx.db, { films: [] }, 1985);
    let fav = 0, n = 0;
    for (let s = 0; s < 12; s++) for (let y = 1975; y < 1985; y++) {
      const cat = contenders(ctx, industry, films, y, [], `t${s}`).find((c) => c.id === 'picture')!;
      const odds = raceOdds(industry, y, `t${s}`, cat, 0, 300), end = raceOdds(industry, y, `t${s}`, cat, 99, 1);
      expect(odds.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
      n++; if (odds.indexOf(Math.max(...odds)) === end.indexOf(1)) fav++;
    }
    expect(fav / n).toBeGreaterThan(0.45);
    expect(fav / n).toBeLessThan(0.8);
  });

  it('voters tire of a studio that keeps winning, whoever it is', () => {
    const films = historyFilms(ctx.db, { films: [] }, 1985), best = contenders(ctx, industry, films, 1980, [], 'x').find((c) => c.id === 'picture')!.nominees[0]!;
    const studio = films.find((f) => f.id === best.filmId)!.studioId, before = films.find((f) => f.studioId === studio && f.year === 1979)!;
    const won = (n: number, year = 1979) => Array.from({ length: n }, () => ({ awardId: industry.id, category: 'script', year, filmId: before.id, won: true }));
    const score = (records: ReturnType<typeof won>) => contenders(ctx, { ...industry, nominees: 10 }, films, 1980, records, 'x').find((c) => c.id === 'picture')!.nominees.find((n) => n.filmId === best.filmId)?.score ?? 0;
    expect(best.score - score(won(2))).toBeCloseTo(3);
    expect(best.score - score(won(2, 1977))).toBeCloseTo(1);
    expect(best.score - score(won(2, 1976))).toBe(0);
  });

  it('lets the column guess, and settles every guess on the night', () => {
    let g = start; const seen = new Map<string, string | undefined>();
    for (let i = 0; i < 160; i++) { g = weeks(g, 1); for (const r of g.play.gossip!.rumors) if (r.kind === 'award') { seen.set(r.id, r.settled); if (r.settled) expect(r.settled === 'called').toBe(r.truth); } }
    expect(seen.size).toBeGreaterThan(3);
    expect([...seen.values()].filter(Boolean).length).toBeGreaterThan(3);
    expect(readSaveFile(JSON.parse(JSON.stringify(toSaveFile(g.play, res.packs, 't', 'l', g.world))), res.packs).save.play.gossip).toEqual(g.play.gossip);
    expect(Object.keys(g.play.awardWins!)).toContain('1986');
  });

  it('asks for awards only once the goal is switched on', () => {
    const prestige = Object.values(ctx.db.studios).find((s) => s.brand.prestige >= 60)!;
    const kinds = (c: SimContext) => { const all = new Set<string>(); for (let i = 0; i < 80; i++) for (const x of proposeGoals(c, prestige, 1986, 1, new Rng(`p${i}`))) all.add(x.kind); return all; };
    expect(kinds(ctx).has('award')).toBe(false);
    expect(kinds({ ...ctx, cfg: { ...ctx.cfg, awards: { ...ctx.cfg.awards, goals: true } } }).has('award')).toBe(true);
  });

  it('opens the night only when a film of ours is up, and never invents a real body’s past', () => {
    let g = start;
    while (g.play.date.week !== industry.week) g = weeks(g, 1);
    const ours = new Set(historyFilms(ctx.db, g.world, 1985).filter((f) => f.studioId === g.play.studioId).map((f) => f.id));
    const up = g.play.awards!.find((s) => s.awardId === industry.id)!.categories.some((c) => c.nominees.some((x) => ours.has(x.filmId)));
    expect(ceremonyNow(ctx, g.play, g.world)).toBe(up ? industry.id : undefined);
    const real = { ...ctx, db: { ...ctx.db, awards: { [industry.id]: { ...industry, past: false } } } };
    expect(awardHistory(real, start.play, start.world)).toEqual([]);
  });

  it('uses the winners a pack records for the years before the game, and never judges the same film twice', () => {
    const films = historyFilms(ctx.db, { films: [] }, 1985);
    const late = films.find((f) => f.year === 1984 && f.week > critics.closes)!, picture = critics.categories.find((c) => c.for === 'picture' && !c.genre)!;
    const told = { id: 'base:honour.x', awardId: critics.id, category: picture.id, year: 1984, won: true, filmId: late.id };
    const c = { ...ctx, db: { ...ctx.db, past_awards: { [told.id]: told } } } as unknown as SimContext;
    const past = awardHistory(c, start.play, start.world).filter((r) => r.awardId === critics.id);
    expect(past.map((r) => [r.year, r.filmId, r.won])).toEqual([[1984, late.id, true]]);
    const up = (x: SimContext) => contenders(x, { ...critics, nominees: 500 }, films, 1985, [], 's').flatMap((k) => k.nominees.map((n) => n.filmId));
    expect(up(ctx)).toContain(late.id);
    expect(up(c)).not.toContain(late.id);
  });
});
