/** Records held by people and studios: lineage, combined weekends, pay, announcements. Information only. */
import { describe, expect, it } from 'vitest';
import {
  advanceWeek, defaultBalance, gameContext, greenlight, loadPacks, PeopleLedger, peopleLedger, peopleNotes, playContext, simplePlan, readSaveFile, startGame, toSaveFile,
  type FilmRecord, type Game, type SimContext,
} from '../engine';
import { fsPackSource } from '../platform/node/fsPackSource';

const res = await loadPacks(fsPackSource(new URL('../packs', import.meta.url).pathname));
const base: SimContext = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears };
const people = Object.values(res.db.actors);
const [A, B] = people.filter((p) => p.gender === 'female');
const M = people.find((p) => p.gender === 'male')!;
let n = 0;
const film = (year: number, week: number, who: string[], gross: number, extra: Partial<FilmRecord> = {}): FilmRecord => ({
  id: `t:film.${n++}`, title: `Film ${n}`, year, week, studioId: 'base:studio.ninth_circle', genre: 'base:genre.drama', rating: 'PG', budget: 10e6,
  opening: gross / 5, domestic: gross / 2, international: gross / 2, criticScore: 60, audienceScore: 60, legacy: 0,
  credits: who.map((personId, i) => ({ personId, role: i ? 'supporting' : 'lead', fee: gross / 100 })), source: 'background', ...extra,
});
const ledger = (films: FilmRecord[], to = 2000 * 52) => { const l = new PeopleLedger(res.db, films, 16); l.advance(res.db, [], [], to); return l; };

describe('the people ledger', () => {
  it('knows who took a career record from whom, and only counts finished runs', () => {
    const films = [film(1980, 1, [A!.id], 100e6), film(1982, 1, [B!.id], 60e6), film(1983, 1, [B!.id], 60e6)];
    const early = ledger(films, 1983 * 52 + 5);
    expect(early.standing('base:record.actor_career')!.id).toBe(A!.id);
    const l = ledger(films);
    const line = l.lineage('base:record.actor_career');
    expect(line.map((r) => r.id)).toEqual([A!.id, B!.id]);
    expect(line[1]).toMatchObject({ value: 120e6, from: 1983 * 52 + 16, previous: { id: A!.id, value: 100e6 } });
    expect(line[0]!.until).toBe(line[1]!.from);
  });

  it('adds up two films on one weekend, and keeps women\'s and men\'s lists', () => {
    const l = ledger([film(1980, 1, [M.id], 50e6), film(1982, 9, [A!.id], 40e6), film(1982, 9, [A!.id], 40e6)]);
    expect(l.standing('base:record.actor_weekend')).toMatchObject({ id: A!.id, value: 16e6 });
    expect(l.standing('base:record.actor_weekend', 'male')).toMatchObject({ id: M.id, value: 10e6 });
    expect(l.standing('base:record.actor_weekend', 'female')!.id).toBe(A!.id);
  });

  it('a flop ends a run of hits; pay adds up by year', () => {
    const l = ledger([film(1980, 1, [A!.id], 30e6), film(1981, 1, [A!.id], 30e6), film(1982, 1, [A!.id], 5e6), film(1983, 1, [A!.id], 30e6), film(1983, 9, [A!.id], 50e6)]);
    expect(l.standing('base:record.actor_streak')).toMatchObject({ id: A!.id, value: 2 });
    expect(l.current('base:record.actor_streak', A!.id)).toBe(2);
    expect(l.yearList('pay', 1983, 'all', () => true)[0]).toEqual({ id: A!.id, value: 0.8e6 });
    expect(l.standing('base:record.actor_fee_year')!.value).toBe(0.8e6);
  });

  it('works the same whether it is built in one go or week by week', () => {
    const all = Array.from({ length: 200 }, (_, i) => film(1980 + Math.floor(i / 20), 1 + ((i * 7) % 52), [people[(i * 13) % 40]!.id, people[(i * 5) % 30]!.id], 5e6 + ((i * 7919) % 90) * 1e6))
      .sort((a, b) => a.year - b.year || a.week - b.week || a.id.localeCompare(b.id));
    const whole = ledger(all, 1992 * 52);
    const play = { startYear: 1980, date: { year: 1980, week: 1 } };
    const ctx = { ...base, db: { ...res.db, films: {} } };
    let step!: PeopleLedger;
    for (let w = 1980 * 52; w <= 1992 * 52; w++) {
      const films = all.filter((f) => f.year * 52 + f.week - 1 <= w);
      step = peopleLedger(ctx, { films } as never, play, { year: Math.floor(w / 52), week: (w % 52) + 1 });
    }
    for (const d of whole.defs) for (const g of ['all', 'female', 'male'] as const) expect(step.lineage(d.id, g)).toEqual(whole.lineage(d.id, g));
  });
});

/** A studio that keeps making films. */
const run = (cfg: SimContext, weeks: number, seed: string) => {
  let g: Game = startGame(cfg, 'base:studio.ninth_circle', 1985, seed);
  for (let i = 0; i < weeks && !g.play.over; i++) {
    const c = gameContext(cfg, g.world);
    if (g.play.slate.filter((p) => !p.result).length < 3) { const p = simplePlan(playContext(c, g.play), g.play); if (p) g = greenlight(c, g, p).game; }
    g = advanceWeek(c, g).game;
  }
  return g;
};

describe('people records in play', () => {
  const g = run(base, 260, 'people');
  const ctx = playContext(gameContext(base, g.world), g.play);
  const led = peopleLedger(ctx, g.world, g.play);

  it('fills every record, with film pay from the start of the game', () => {
    for (const d of led.defs) expect(led.standing(d.id), d.id).toBeDefined();
    expect(g.world.films.every((f) => f.credits.every((c) => c.fee === undefined || c.fee > 0))).toBe(true);
    expect(led.yearList('pay', 1988, 'all', (id) => id in ctx.db.actors).length).toBe(15);
  });

  it('is in the papers, never with a blank in it', () => {
    const texts = g.world.chronicle.weekly.map((e) => e.text).filter((t) => /record/.test(t));
    expect(texts.length).toBeGreaterThan(0);
    expect(g.world.chronicle.weekly.some((e) => /\{|undefined|NaN/.test(e.text))).toBe(false);
  });

  it('changes nothing else: the same game with announcements off', () => {
    const off = run({ ...base, cfg: { ...defaultBalance, pipeline: { ...defaultBalance.pipeline, peopleRecords: false } } }, 260, 'people');
    expect(off.play.cash).toBe(g.play.cash);
    expect(off.world.films).toEqual(g.world.films);
    expect(off.play.statChanges).toEqual(g.play.statChanges);
  });

  it('survives a save, and says the same things afterwards', () => {
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(g.play, res.packs, 't', 'label', g.world))), res.packs).save;
    const again = peopleLedger({ ...base, db: { ...ctx.db, films: { ...res.db.films } } }, back.world, back.play);
    for (const d of led.defs) expect(again.lineage(d.id)).toEqual(led.lineage(d.id));
    const mine = g.world.films.filter((f) => f.source === 'player').at(-1) as FilmRecord;
    expect(Array.isArray(peopleNotes(ctx, g, mine))).toBe(true);
  });
});
