import { describe, expect, it } from 'vitest';
import {
  absWeek, advanceWeek, announceCharacters, announceProblem, buyScript, campaignNews, contextFor, defaultBalance, dressCast, fanAnswer, fanCastOf, fanPicks, fanRecord, gameContext, gotAway, greenlight, partsWith,
  playContext, readSaveFile, settleFanCast, simplePlan, startGame, toSaveFile, wantedFor, type FilmChoices, type Game,
} from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const base = contextFor(res, defaultBalance);
const off = contextFor(res, { ...defaultBalance, characters: { ...defaultBalance.characters, fanCasting: { ...defaultBalance.characters.fanCasting, enabled: false } } });
const JACK = 'base:character.jack_harrow', COLE = 'base:actor.cole_brannigan';
const g0 = startGame(base, 'base:studio.ninth_circle', 1985, 'fancast', undefined, { characterRights: 'off' });
const at = (g: Game, b = base) => playContext(gameContext(b, g.world), g.play);
const plan = simplePlan(at(g0), g0.play)!, script = plan.pitch.script, lead = plan.cast[0]!.partId!;
const names = (g: Game, id = JACK, b = base) => fanPicks(at(g, b), g.play, g.world, script, partsWith(at(g, b), g.play, script, { [lead]: id }).find((p) => p.id === lead)!, id);
const as = (who: string): FilmChoices => ({ ...plan, cast: dressCast(at(g0), g0.play, script, plan.cast.map((x, i) => (i === 0 ? { ...x, personId: who } : x)), { [lead]: JACK }).filter((x) => x !== null) });
const held = buyScript(base, g0, script.id);
/** The same week with nobody booked. */
const free: Game = { ...g0, play: { ...g0.play, bookings: [] } };

describe('fan casting', () => {
  it('pushes three to five names, the last one first, and asking again changes nothing', () => {
    const l = names(g0)!;
    expect(l.length).toBeGreaterThanOrEqual(3); expect(l.length).toBeLessThanOrEqual(5);
    expect(l.reduce((s, x) => s + x.share, 0)).toBe(100);
    expect(new Set(l.map((x) => x.personId)).size).toBe(l.length);
    expect(l.find((x) => x.personId === COLE)?.kind).toBe('last');
    expect(l.some((x) => x.kind === 'star') && l.some((x) => x.kind === 'fit')).toBe(true);
    expect(names(g0)).toEqual(l);
    const later = { ...g0, play: { ...g0.play, date: { ...g0.play.date, week: 30 } } };
    expect(names(later)).toEqual(l);
  });

  it('knows nothing hidden: other hidden traits, the same names', () => {
    const swapped = { ...res.db, actors: Object.fromEntries(Object.entries(res.db.actors).map(([k, a]) => [k, { ...a, hidden: { ...a.hidden, consistency: 100 - a.hidden.consistency, ego: 100 - a.hidden.ego } }])) };
    expect(names(g0, JACK, contextFor({ ...res, db: swapped }, defaultBalance))).toEqual(names(g0));
  });

  it('leaves minor characters, and films about nobody known, alone', () => {
    const quiet = { ...res.db, characters: { ...res.db.characters, [JACK]: { ...res.db.characters[JACK]!, popularity: 20 } } };
    const ctx = contextFor({ ...res, db: quiet }, defaultBalance), g = startGame(ctx, 'base:studio.ninth_circle', 1985, 'fancast');
    expect(names(g, JACK, ctx)).toBeUndefined();
    expect(fanCastOf(at(g0), g0.play, g0.world, script, plan.cast)).toBeUndefined();
    expect(names(g0, JACK, off)).toBeUndefined();
  });

  it('lets a pack name its fans’ own favorites', () => {
    const ID = 'base:actor.dana_whitlock';
    const db = { ...res.db, characters: { ...res.db.characters, [JACK]: { ...res.db.characters[JACK]!, fanCasts: [ID] } } };
    expect(names(g0, JACK, contextFor({ ...res, db }, defaultBalance))!.some((x) => x.personId === ID)).toBe(true);
  });

  it('takes the choice for what it is', () => {
    const ctx = at(g0), l = names(g0)!, slot = (id: string) => as(id).cast[0]!, ans = (id: string, busy = false) => fanAnswer(ctx, g0.play, g0.world, script, slot(id), l, busy);
    expect(ans(l[0]!.personId)).toBe('front'); expect(ans(l[1]!.personId)).toBe('listed');
    const rest = Object.keys(res.db.actors).filter((id) => !l.some((x) => x.personId === id)).map((id) => [ans(id), ans(id, true)]);
    expect(rest.some(([a, b]) => a === 'angry' && b === 'busy')).toBe(true);
    expect(rest.every(([a, b]) => a === b || (a === 'angry' && b === 'busy'))).toBe(true);
  });

  it('moves no money: the same film, week for week, with it on and off', () => {
    const run = (b: typeof base) => { let g = greenlight(gameContext(b, g0.world), free, as(names(g0)![1]!.personId)).game; for (let i = 0; i < 80; i++) g = advanceWeek(gameContext(b, g.world), g).game; return g; };
    const a = run(base), b = run(off);
    expect(a.play.fanCalls).toHaveLength(1); expect(b.play.fanCalls).toBeUndefined();
    const bare = (g: Game) => JSON.stringify({ cash: g.play.cash, films: g.play.films, ledger: g.play.ledger, world: g.world.films, inbox: g.play.inbox });
    expect(bare(a)).toBe(bare(b));
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(a.play, res.packs, '2026-01-01', 'x', a.world))), res.packs);
    expect(back.save.play.fanCalls).toEqual(a.play.fanCalls);
  });

  it('lets the film prove either side wrong, and keeps count', () => {
    const settle = (answer: 'front' | 'angry', audience: number) => {
      const p = { ...greenlight(base, free, as(COLE)).production, fanCast: { characterId: JACK, picks: names(g0)!, castId: COLE, answer } };
      const play = { ...g0.play, fanCalls: [] };
      return { call: settleFanCast(at(g0), play, p, { audienceScore: audience, quality: { performances: [{ personId: COLE, performance: 60 }] } } as never)!, play };
    };
    expect(settle('front', 85).call.right).toBe(true); expect(settle('front', 35).call.right).toBe(false);
    expect(settle('angry', 85).call.right).toBe(false); expect(settle('angry', 35).call.right).toBe(true);
    expect(settle('front', 61).call.right).toBeUndefined();
    expect(fanRecord(settle('angry', 85).play)).toEqual({ right: 0, settled: 1, all: 1 });
  });

  it('is announced from development, keeps its names, and makes the papers before anyone is cast', () => {
    expect(announceProblem(at(g0), g0.play, g0.world, script.id, { [lead]: JACK })).toMatch(/Buy the script/);
    expect(announceProblem(at(held), held.play, held.world, script.id, {})).toMatch(/well known/);
    const play = announceCharacters(at(held), held.play, held.world, script.id, { [lead]: JACK }), h = play.development.find((x) => x.pitch.script.id === script.id)!;
    expect(play.cash).toBe(held.play.cash);
    const front = h.fans![JACK]![0]!;
    expect(wantedFor(at(held), play, front.personId)).toMatchObject([{ title: script.title }]);
    const w = absWeek(play.date), key = (n: number) => campaignNews(at(held), play, held.world, w + n)[0]?.key;
    expect([1, 2, 4, 8].map(key)).toEqual(['fancast_start', undefined, 'fancast_push', 'fancast_wait']);
    let g: Game = { ...held, play };
    g = advanceWeek(gameContext(base, g.world), g).game;
    const who = res.db.actors[front.personId]!;
    expect(g.world.chronicle.weekly.some((e) => e.text.includes(who.name.last) && e.refs?.includes(front.personId))).toBe(true);
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(g.play, res.packs, '2026-01-01', 'x', g.world))), res.packs);
    expect(back.save.play.development.find((x) => x.pitch.script.id === script.id)).toMatchObject({ announced: w, fans: h.fans });
  });

  it('remembers the one who got away, once', () => {
    const picks = names(g0)!, front = picks[0]!.personId, play = { ...g0.play, fanCalls: [{ characterId: JACK, picks, castId: 'x', answer: 'angry' as const, filmId: 'f', title: 'Ours', week: 100 }] };
    const film = { id: 'r', title: 'Theirs', audienceScore: 88, credits: [{ personId: front, role: 'lead' }] } as never;
    expect(gotAway(at(g0), play, [film], 300)).toBeUndefined();
    expect(gotAway(at(g0), play, [film], 150)?.key).toBe('fancast_away');
    expect(gotAway(at(g0), play, [film], 151)).toBeUndefined();
  });
});
