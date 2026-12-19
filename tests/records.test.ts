import { describe, expect, it } from 'vitest';
import {
  advanceWeek, defaultBalance, frontPage, gameContext, historyFilms, loadPacks, RECORD_KINDS, recordLineage, recordValue, standingRecord,
  HISTORY_CRITIC_DARLING, HISTORY_TOP_OF_YEAR, startGame, thisWeekInHistory, type FilmRecord, type SimContext,
} from '../engine';
import { fsPackSource } from '../platform/node/fsPackSource';

const res = await loadPacks(fsPackSource(new URL('../packs', import.meta.url).pathname));
const base: SimContext = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears };
const STUDIO = 'base:studio.ninth_circle';
const packFilms = historyFilms(res.db, { films: [] }, 1985);
const key = (f: FilmRecord) => f.year * 100 + f.week;

describe('record lineages', () => {
  for (const { kind } of RECORD_KINDS) {
    it(`${kind}: each holder beat the last, in date order, and only the last still stands`, () => {
      const reigns = recordLineage(packFilms, kind);
      expect(reigns.length).toBeGreaterThan(1);
      for (let i = 1; i < reigns.length; i++) {
        expect(reigns[i]!.value).toBeGreaterThan(reigns[i - 1]!.value);
        expect(key(reigns[i]!.film)).toBeGreaterThanOrEqual(key(reigns[i - 1]!.film));
        expect(reigns[i - 1]!.until).toEqual(reigns[i]!.from);
        expect(reigns[i]!.previous?.id).toBe(reigns[i - 1]!.film.id);
      }
      expect(reigns.at(-1)!.until).toBeUndefined();
      // The last holder is the all-time best, and nothing released before a holder beat it.
      expect(reigns.at(-1)!.value).toBe(Math.max(...packFilms.map((f) => recordValue(f, kind))));
      for (const r of reigns) {
        expect(packFilms.some((f) => key(f) < key(r.film) && recordValue(f, kind) > r.value)).toBe(false);
      }
      // The book's first year has one holder: its best film.
      const first = reigns[0]!.film.year;
      expect(reigns.filter((r) => r.film.year === first)).toHaveLength(1);
    });
  }

  it('can be narrowed to one genre', () => {
    const genre = 'base:genre.horror';
    const reigns = recordLineage(packFilms, 'opening', (f) => f.genre === genre);
    expect(reigns.length).toBeGreaterThan(0);
    expect(reigns.every((r) => r.film.genre === genre)).toBe(true);
  });

  it('standingRecord can leave a film out', () => {
    const top = standingRecord(packFilms, 'worldwide')!;
    const second = standingRecord(packFilms, 'worldwide', top.film.id)!;
    expect(second.film.id).not.toBe(top.film.id);
    expect(second.value).toBeLessThanOrEqual(top.value);
  });
});

describe('records in play', () => {
  it('the trade reports a record when one falls, naming the film it beat', () => {
    // An empty past, so records fall in the first weeks.
    const empty: SimContext = { ...base, db: { ...res.db, films: {} } };
    let g = startGame(empty, STUDIO, 1985, 'records');
    for (let i = 0; i < 12; i++) g = advanceWeek(gameContext(empty, g.world), g).game;
    const byId = new Map(g.world.films.map((f) => [f.id, f]));
    const news = g.world.chronicle.weekly.filter((e) => e.refs?.length === 2 && byId.has(e.refs[0]!) && byId.has(e.refs[1]!));
    expect(news.length).toBeGreaterThan(0);
    for (const e of news) {
      const [now, old] = [byId.get(e.refs![0]!)!, byId.get(e.refs![1]!)!];
      expect(now.opening > old.opening || now.criticScore > old.criticScore || now.domestic > old.domestic).toBe(true);
      expect(e.text).toMatch(new RegExp(now.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    }
  });

  it('the paper runs "this week in history" from the history book', () => {
    const g = startGame(base, STUDIO, 1985, 'history');
    const page = frontPage(gameContext(base, g.world), g);
    expect(page.history).toBeDefined();
    const film = packFilms.find((f) => f.id === page.history!.filmId)!;
    expect(film.week).toBe(g.play.date.week);
    expect(film.year).toBeLessThan(1985);
    expect(page.history!.text).toContain(film.title);
    // Same week, same pick.
    expect(thisWeekInHistory(packFilms, g.play.date, STUDIO)!.film.id).toBe(film.id);
  });

  it('"this week in history" only remembers notable films, and skips weeks with none', () => {
    const top = new Map<number, number[]>();
    for (const f of packFilms) (top.get(f.year) ?? top.set(f.year, []).get(f.year)!).push(f.domestic + f.international);
    for (const list of top.values()) list.sort((a, b) => b - a);
    const setters = new Set(RECORD_KINDS.flatMap(({ kind }) => recordLineage(packFilms, kind).map((r) => r.film.id)));
    let skipped = 0;
    for (let week = 1; week <= 52; week++) {
      const pick = thisWeekInHistory(packFilms, { year: 1985, week });
      if (!pick) { skipped++; continue; }
      const f = pick.film;
      const notable = setters.has(f.id) || f.domestic + f.international >= top.get(f.year)![HISTORY_TOP_OF_YEAR - 1]! || f.criticScore >= HISTORY_CRITIC_DARLING;
      expect(notable, `${f.title} (${f.year}) is not notable`).toBe(true);
    }
    // Fifteen years of history fill most weeks, but not all.
    expect(skipped).toBeGreaterThan(0);
    expect(skipped).toBeLessThan(26);
    // A week where only small films opened: nothing to say.
    const small = packFilms.filter((f) => f.week === 30 && f.year === 1980);
    const minor = { ...small[0]!, id: 'test:minor', week: 30, year: 1980, criticScore: 50, opening: 1, domestic: 1, international: 0 };
    const book = [...packFilms.filter((f) => f.week !== 30), minor];
    expect(thisWeekInHistory(book, { year: 1985, week: 30 })).toBeUndefined();
  });

  it('the critics\' record can fall: no film in the history book has a perfect 100', () => {
    expect(Math.max(...packFilms.map((f) => f.criticScore))).toBeLessThan(100);
    const g = startGame(base, STUDIO, 1985, 'critics-cap');
    let game = g;
    for (let i = 0; i < 52 * 3; i++) game = advanceWeek(gameContext(base, game.world), game).game;
    const rivals = game.world.films.filter((f) => f.studioId !== STUDIO);
    expect(rivals.length).toBeGreaterThan(100);
    expect(Math.max(...rivals.map((f) => f.criticScore))).toBeLessThanOrEqual(base.cfg.boxOffice.backgroundCriticMax);
  });
});
