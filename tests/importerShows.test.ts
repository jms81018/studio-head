import { describe, expect, it } from 'vitest';
import { showGenre, leftOut, networkKind, runs, seasonRatings, showLength, television, type SourceShow, type TvOptions } from '../tools/import/shows';
import type { StudioPick } from '../tools/import/studios';

/** Invented shows and networks only: this repo holds no real-world data. */
const box = (rows: string, words = 'is an American crime drama.') => `{{Infobox television\n${rows}\n}}\n'''The Tin Harbor''' ${words}`;

describe('importer: television', () => {
  it('knows the run on the air from one that came back years later', () => {
    const t = box('| first_aired = {{Start date|1998|9|21}}\n| last_aired = {{End date|2006|05|18}}\n| first_aired2 = {{Start date|2017|9|28}}\n| last_aired2 = {{End date|2020|4|23}}');
    expect(runs(t)).toEqual([{ from: '1998-09-21', to: '2006-05-18' }, { from: '2017-09-28', to: '2020-04-23' }]);
    expect(runs(box('| first_aired = {{Start date|2003|09|23}} – present\n| last_aired = '))).toEqual([{ from: '2003-09-23' }]);
  });

  it('counts a move to another network as the same run, and files a show under what it is first said to be', () => {
    expect(runs(box('| first_aired = {{Start date|2005|9|13}}\n| last_aired = {{End date|2006|5|4}}\n| first_aired2 = {{Start date|2006|9|28}}\n| last_aired2 = {{End date|2020|11|19}}'))).toEqual([{ from: '2005-09-13', to: '2020-11-19' }]);
    expect([['crime drama', 'black comedy'], ['medical drama'], ['military', 'action television'], ['animated sitcom comedy', 'science fiction'], ['odd']].map((genres) => showGenre({ genres }))).toEqual(['thriller', 'drama', 'action', 'animation', 'drama']);
  });

  it('reads lengths, network kinds and the season ratings', () => {
    expect(showLength('39–44 minutes')).toBe(60);
    expect(['22 minutes', '22–42 minutes'].map(showLength)).toEqual([30, 30]);
    expect(showLength('')).toBeUndefined();
    expect([['subscription video on demand'], ['American cable channel'], ['subscription television channel'], ['television network'], ['thing']].map(networkKind)).toEqual(['streaming', 'cable', 'premium', 'broadcast', 'cable']);
    const grid = "| ''[[Harbor Lights (TV series)|Harbor Lights]]'' {{small|(8/10.5)}}\n| ''[[Tin Star]]'' {{small|(8:15 p.m.)}} {{small|(10/9.7)<br/>(Tied)}}\n| ''[[Nobody Home]]''";
    expect([...seasonRatings(grid)]).toEqual([['Harbor Lights (TV series)', 10.5], ['Tin Star', 9.7]]);
  });

  it('leaves out what is made for children or is not a scripted show', () => {
    expect(leftOut(box('| genre = [[Police procedural]]'))).toBe(false);
    expect(leftOut(box('', 'is an American animated preschool series.'))).toBe(true);
    expect(leftOut(box('| genre = [[Reality television]]', 'is a series.'))).toBe(true);
  });

  const show = (id: string, over: Partial<SourceShow> = {}): SourceShow => ({ id, title: `Show ${id}`, article: `Show ${id}`, links: 20, start: '2005-09-20', networks: ['N1'], genres: ['crime film'], companies: ['Tall Pine Television'], starring: [], cast: [], ...over });
  const person = (id: string, born: string) => ({ id, name: `Person ${id}`, born, occupations: [], countries: [] }) as never;
  const options = (over: Partial<TvOptions> = {}): TvOptions => ({
    startYear: 2008, settings: {}, picks: [{ key: 'pine', choice: { name: 'Pine Pictures' } } as unknown as StudioPick], ratings: new Map([['Show a', 10]]), homes: 113, people: new Map([['p1', person('p1', '1970-01-01')], ['p2', person('p2', '1995-01-01')], ['p3', person('p3', '1960-01-01')]]),
    personId: (id) => (id === 'p1' ? 'm:actor.p1' : undefined), genreId: (g) => `m:genre.${g}`, studioId: (p) => `m:studio.${p.key}`, networkId: (id) => `m:network.${id}`, showId: (id) => `m:show.${id}`, ...over,
  });
  const nets = new Map([['N1', { id: 'N1', name: 'Channel One', kinds: ['television network'], from: 1950, country: 'Q30' }], ['N2', { id: 'N2', name: 'Tiny TV', kinds: ['cable channel'], from: 1990, country: 'Q30' }]]);
  const eight = [show('a', { cast: ['p1', 'p2', 'p3'] }), ...Array.from({ length: 7 }, (_, i) => show(`b${i}`, { start: `20${10 + i}-09-20` })), show('z', { networks: ['N2'] })];

  it('keeps the networks with enough shows, credits a studio by your list, and only names adults', () => {
    const settings = { makers: { 'Pine Pictures': ['Tall Pine Television'] }, networks: [{ name: 'channel one', shortName: 'One', reach: 80 }] };
    const { networks, shows } = television({ shows: eight, networks: nets }, options({ settings }));
    expect(networks.map((n) => [n.name, n.shortName, n.kind, n.reach, n.from])).toEqual([['Channel One', 'One', 'broadcast', 80, 1950]]);
    const a = shows.find((s) => s.id === 'm:show.a')!;
    expect(a).toMatchObject({ studioId: 'm:studio.pine', year: 2005, viewers: 11.3, minutes: 60, cast: [{ personId: 'm:actor.p1', name: 'Person p1' }, { name: 'Person p3' }] });
    expect(shows.some((s) => s.networkId === 'm:network.N2')).toBe(false);
  });

  it('leaves a show with an outside company to that company, and says which', () => {
    const { shows, unplaced } = television({ shows: eight, networks: nets }, options());
    expect(shows.every((s) => !s.studioId)).toBe(true);
    expect(unplaced.get('Tall Pine Television')).toBe(9 - 1);
  });

  it('puts back or takes out a network you name', () => {
    const { networks } = television({ shows: eight, networks: nets }, options({ settings: { networks: [{ name: 'Tiny TV' }, { name: 'Channel One', skip: true }] } }));
    expect(networks.map((n) => n.name)).toEqual(['Tiny TV']);
  });
});
