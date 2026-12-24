import { describe, expect, it } from 'vitest';
import {
  absWeek, advanceWeek, contextFor, defaultBalance, gameContext, greenlight, headOf, peopleLedger, playableAs, playContext, playerCareer, readSaveFile, simplePlan, startGame, toSaveFile, YOU,
  type Game, type PlayerCharacter,
} from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const base = contextFor(res, defaultBalance);
const STUDIO = 'base:studio.ninth_circle';
type Who = Omit<PlayerCharacter, 'since' | 'succeeded'>;
const run = (player: Who | undefined, weeks: number): Game => {
  let g = startGame(base, STUDIO, 1985, 'who', undefined, player ? { player } : {});
  for (let i = 0; i < weeks && !g.play.over; i++) {
    const c = gameContext(base, g.world);
    if (g.play.slate.filter((p) => !p.result).length < 3) { const p = simplePlan(playContext(c, g.play), g.play); if (p) g = greenlight(c, g, p).game; }
    g = advanceWeek(c, g).game;
  }
  return g;
};
const MINE: Who = { name: 'Testy McHead', birthYear: 1945, background: 'Former agent' };

describe('the player character', () => {
  const plain = run(undefined, 160);
  const g = run(MINE, 160);
  const text = (x: Game) => x.world.chronicle.weekly.map((e) => e.text);

  it('changes no film and no dollar', () => {
    expect(g.play.cash).toBe(plain.play.cash);
    expect(g.world.films).toEqual(plain.world.films);
    expect(text(g).filter((t) => !t.includes(MINE.name) && !/producers' /.test(t))).toEqual(text(plain).filter((t) => !/producers' /.test(t)));
  });
  it('is in the papers from day one, never with a blank', () => {
    expect(text(g)[0] + text(g).slice(0, 5).join()).toContain(MINE.name);
    expect(text(g).filter((t) => t.includes(MINE.name)).length).toBeGreaterThan(2);
    expect(text(g).some((t) => /\{|undefined|NaN/.test(t))).toBe(false);
    expect(g.play.player!.succeeded).toBe(`${headOf(res.db, STUDIO, 1985)!.person.name.first} ${headOf(res.db, STUDIO, 1985)!.person.name.last}`);
  });
  it('has a career and a place in the producers’ records', () => {
    const ctx = playContext(gameContext(base, g.world), g.play);
    const c = playerCareer(ctx, g.play, g.world);
    expect(c.films).toBe(g.play.films.length);
    expect(c.gross).toBeGreaterThan(0);
    expect(peopleLedger(ctx, g.world, g.play).mark('base:record.producer_career', YOU)).toBeGreaterThan(0);
  });
  it('survives a save, and older saves have none', () => {
    const load = (x: Game) => readSaveFile(JSON.parse(JSON.stringify(toSaveFile(x.play, res.packs, 't', 'l', x.world))), res.packs).save.play;
    expect(load(g).player).toEqual(g.play.player);
    expect(load(plain).player).toBeUndefined();
  });
  it('offers only working adults', () => {
    const all = playableAs(base, 1985);
    expect(new Set(all.map((p) => p.kind)).size).toBe(3);
    expect(all.every((p) => 1985 - p.birthYear >= 18 && p.debutYear <= 1985)).toBe(true);
  });
  it('nobody hires you when you play as an actor', () => {
    const star = playableAs(base, 1985).filter((p) => p.kind === 'actor').sort((a, b) => base.db.actors[b.id]!.stats.draw - base.db.actors[a.id]!.stats.draw)[0]!;
    const x = run({ personId: star.id, name: star.name }, 120);
    expect(x.play.bookings.some((b) => b.personId === star.id && b.from >= absWeek({ year: 1985, week: 1 }))).toBe(false);
    expect(x.world.films.some((f) => f.credits.some((c) => c.personId === star.id) && f.year >= 1987)).toBe(false);
    expect(playerCareer(playContext(gameContext(base, x.world), x.play), x.play, x.world).before.length).toBeGreaterThan(0);
  });
});
