import { describe, expect, it } from 'vitest';
import {
  absWeek, advanceWeek, bookMoment, canonOf, characterPool, characterStatus, contextFor, defaultBalance, dressCast, dropMoment, filmLink, gameContext, greenlight, lastPortrayal, leadIn, liveShows, makePilot, momentOptions, openPromises,
  outlookFor, playContext, premiereLift, readSaveFile, regularOptions, seasonOf, setHomework, setupsFor, showCharacters, showConcepts, showProblems, simplePlan, startGame, timeline, timelineProblems, toSaveFile,
  type Entry, type Game, type Show,
} from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const bal = (links: boolean): typeof defaultBalance => ({ ...defaultBalance, tv: { ...defaultBalance.tv, enabled: true, links: { ...defaultBalance.tv.links, enabled: links } } });
const off = contextFor(res, bal(false)), on = contextFor(res, bal(true));
const g0 = startGame(on, 'base:studio.silver_harbor', 1985, 'links', undefined, { characterRights: 'off' });
const ctxOf = (g: Game, b = on) => playContext(gameContext(b, g.world), g.play);
const weeks = (g: Game, n: number, b = on) => { for (let i = 0; i < n; i++) g = advanceWeek(gameContext(b, g.world), g).game; return g; };
const pool = characterPool(ctxOf(g0), g0.play).filter((c) => c.playingAge.min >= 18 && characterStatus(ctxOf(g0), g0.play, c.id).status !== 'dead');
const [one, two, three] = pool.map((c) => c.id) as [string, string, string];

/** A show on the air with these characters, `at` weeks into a ten-episode season. */
function withShow(g: Game, ids: string[], over: Partial<Show> = {}, quality = 80): Game {
  const c = ctxOf(g), concept = showConcepts(c, g.play)[0]!;
  const regulars = regularOptions(c, g.play, concept.genre).slice(0, 3).map((o) => o.actor.id);
  const play = makePilot(c, g.play, { concept, networkId: 'base:network.goldcrown', regulars, characters: Object.fromEntries(ids.map((id, i) => [regulars[i]!, id])), scale: 1 });
  const shows = play.tv!.shows, last = shows.at(-1)!;
  const seasons = [{ n: 1, order: 10, start: absWeek(play.date), quality, level: [], cost: 0, income: 0 }];
  return { ...g, play: { ...play, tv: { ...play.tv!, shows: [...shows.slice(0, -1), { ...last, state: 'ordered', seasons, ...over }] } } };
}
function withFilm(g: Game, ids: string[]): Game {
  const ctx = ctxOf(g), c = simplePlan(ctx, g.play)!;
  const cast = dressCast(ctx, g.play, c.pitch.script, c.cast, Object.fromEntries(c.cast.slice(0, ids.length).map((x, i) => [x.partId!, ids[i]!]))).filter((x) => x !== null);
  return greenlight(gameContext(on, g.world), g, { ...c, cast }).game;
}
const show = (g: Game, i = 0) => g.play.tv!.shows[i]!;
const book = (g: Game, kind: string, i = 0): Game => ({ ...g, play: bookMoment(ctxOf(g), g.play, g.world, show(g, i).id, momentOptions(ctxOf(g), g.play, g.world, show(g, i)).find((m) => m.kind === kind)!) });

describe('one timeline', () => {
  it('holds films and seasons with the same people, oldest first', () => {
    const g = weeks(withFilm(withShow(g0, [one, two]), [one]), 4);
    const l = timeline(ctxOf(g), g.play, g.world);
    expect(l.map((e) => e.week)).toEqual([...l.map((e) => e.week)].sort((a, b) => a - b));
    expect(l.find((e) => e.kind === 'season')).toMatchObject({ state: 'running', characters: [one, two] });
    expect(l.find((e) => e.state === 'coming')).toMatchObject({ kind: 'film', characters: [one] });
  });
  it('a character can only lead one running show', () => {
    const g = withShow(g0, [one]), c = ctxOf(g);
    expect(showCharacters(c, g.play).some((x) => x.id === one)).toBe(false);
    const concept = showConcepts(c, g.play)[0]!, regulars = regularOptions(c, g.play, concept.genre).slice(0, 3).map((o) => o.actor.id);
    expect(showProblems(c, g.play, { concept, networkId: 'base:network.goldcrown', regulars, characters: { [regulars[0]!]: one }, scale: 1 }).join()).toMatch(/characters/);
  });
});

describe('what carries over', () => {
  const entry = (over: Partial<Entry>): Entry => ({ id: 'x.1', kind: 'season', title: 'X', week: absWeek(g0.play.date) - 10, characters: [one], state: 'out', liked: 1, seen: 1, ...over });
  const strength = (e: Partial<Entry>) => leadIn(ctxOf(g0), g0.play, g0.world, [one], absWeek(g0.play.date), undefined, [entry(e)])?.strength ?? 0;
  it('a loved, widely seen title helps; a disliked one hurts; both fade', () => {
    expect(strength({})).toBeGreaterThan(0.9);
    expect(strength({ liked: -1 })).toBeLessThan(-0.9);
    expect(strength({ seen: 0.1 })).toBeLessThan(0.2);
    expect(strength({ week: absWeek(g0.play.date) - 400 })).toBe(0);
    expect(strength({ characters: [two] })).toBe(0);
  });
  it('moves nothing while links are off, and stays inside its cap when on', () => {
    const g = withFilm(weeks(withShow(g0, [one], {}, 95), 8), [one]), p = g.play.slate.at(-1)!;
    const quiet = weeks(g, 1, off).play.slate.find((x) => x.id === p.id)!, live = weeks(g, 1).play.slate.find((x) => x.id === p.id)!;
    expect(quiet.linked).toBeUndefined();
    expect(premiereLift(ctxOf(g, off), g.play, g.world, show(g))).toBe(1);
    expect(Math.abs(live.linked ?? 0)).toBeGreaterThan(0);
    expect(Math.abs(live.linked!)).toBeLessThanOrEqual(defaultBalance.tv.links.points);
    // The estimates read the same figure.
    const mid = (linked: number) => outlookFor(ctxOf(g), g.play, { ...p, linked }, 1e7).opening.mid;
    expect(mid(8)).toBeGreaterThan(mid(0));
  });
  it('homework cuts both ways: more from fans, less from newcomers', () => {
    const g = withFilm(weeks(withShow(g0, [one], {}, 95), 8), [one]), p = g.play.slate.at(-1)!, ctx = ctxOf(g);
    const alone = filmLink(ctx, g.play, g.world, { ...p, homework: 'alone' })!, all = filmLink(ctx, g.play, g.world, { ...p, homework: 'essential' })!;
    expect(all.points).not.toBe(alone.points);
    expect(setHomework(ctx, g.play, g.world, p.id, 'essential').slate.at(-1)).toMatchObject({ homework: 'essential', linked: all.points });
  });
});

describe('big moments in a season', () => {
  it('a death on television is a death everywhere, and the actor leaves', () => {
    const g = book(withShow(g0, [one, two]), 'death');
    const personId = show(g).regulars[1]!, after = weeks(g, 12);
    expect(characterStatus(ctxOf(after), after.play, two)).toMatchObject({ status: 'dead', event: { title: show(g).title } });
    expect(show(after).regulars).not.toContain(personId);
    expect(timeline(ctxOf(after), after.play, after.world).find((e) => e.kind === 'season')!.characters).toContain(two);
    expect(show(after).seasons[0]!.moments![0]!.done).toBe(true);
    // The game we started from is untouched.
    expect(show(g).seasons[0]!.moments![0]!.done).toBeUndefined();
  });
  it('a cliffhanger is a promise, and the next season keeps it', () => {
    const g = weeks(book(withShow(g0, [one]), 'cliffhanger'), 12);
    expect(openPromises(g.play).some((p) => p.filmId === show(g).id)).toBe(true);
    const s = show(g), next = { ...g, play: { ...g.play, tv: { ...g.play.tv!, shows: [{ ...s, state: 'ordered' as const, seasons: [...s.seasons.slice(0, 1), { n: 2, order: 10, start: absWeek(g.play.date) + 1, quality: 70, level: [], cost: 0, income: 0 }] }] } } };
    expect(canonOf(weeks(next, 2).play).promises.find((p) => p.filmId === s.id)!.state).toBe('kept');
  });
  it('a crossover is booked in both shows for the same week, and dropped from both', () => {
    const g = book(withShow(withShow(g0, [one]), [two]), 'crossover');
    const at = (i: number) => { const s = seasonOf(show(g, i))!; return s.start + s.moments![0]!.ep; };
    expect(at(0)).toBe(at(1));
    expect(liveShows(dropMoment(g.play, show(g).id, 'crossover')).flatMap((s) => seasonOf(s)!.moments ?? [])).toEqual([]);
  });
  it('a guest is played by whoever last had the part, for a fee', () => {
    const g = withShow(g0, [one]), guest = momentOptions(ctxOf(g), g.play, g.world, show(g)).find((m) => m.kind === 'guest');
    if (!guest) throw new Error('no character with a film behind them');
    expect(guest.personId).toBe(lastPortrayal(ctxOf(g), g.play, g.world, guest.who!)!.personId);
    const plain = weeks(g, 10), paid = weeks(book(g, 'guest'), 10);
    expect(seasonOf(show(paid))!.cost - seasonOf(show(plain))!.cost).toBeGreaterThanOrEqual(guest.fee! * 0.99);
  });
  it('a setup must air before its film opens', () => {
    const g = book(withFilm(withShow(g0, [one, three]), [one]), 'leads_into'), p = g.play.slate.at(-1)!;
    expect(setupsFor(g.play, p.id, absWeek(p.release))).toMatchObject([{ ready: true }]);
    expect(timelineProblems(ctxOf(g), g.play)).toEqual([]);
    const early = { ...g.play, slate: g.play.slate.map((x) => ({ ...x, release: g.play.date })) };
    expect(timelineProblems(ctxOf(g), early)).toHaveLength(1);
  });
  it('all of it survives saving', () => {
    const g = weeks(book(withFilm(withShow(g0, [one, two]), [one]), 'leads_into'), 3);
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(g.play, res.packs, 't', 'l', g.world))), res.packs).save.play;
    expect(back.tv).toEqual(g.play.tv);
    expect(back.slate).toEqual(g.play.slate);
  });
});
