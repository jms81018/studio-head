/** The importer's characters and franchises, with made-up names only. */
import { describe, expect, it } from 'vitest';
import type { Film, PlannedFilm } from '../engine';
import { castLines, filmsOfWork, franchises, languagesIn, playerOf, popularityOf, readFranchises } from '../tools/import/franchises';
import { listedCharacter, type Net } from '../tools/import/net';
import type { SourceFilm } from '../tools/import/sources';

const PAGE = `Intro.
== Plot ==
* [[Nobody]] as a [[ghost]]
== Cast ==
* [[Ada Quill]] as [[Moth Knight|Ed Lamb / Moth Knight]]: a printer, played with Sam Reed as a guest.
** [[Kit Vane]] as young Moth Knight
* '''[[Rolf Hane]]''' as Baron Soot<ref>x</ref>
== Production ==
* [[Else Where]] as Moth Knight
`;
const film = (id: string, title: string, year: number, more: Partial<SourceFilm> = {}): SourceFilm => ({ id, title, article: title, links: 20, year, month: 5, day: 1, directors: [], cast: [], billed: 0, genres: [], distributors: [], producers: [], ...more });
const FILE = JSON.stringify({
  holders: [{ key: 'moth', name: 'Moth Books' }],
  works: [
    { name: 'Moth Knight', holder: 'moth', firstYear: 1950, genres: ['action'], series: ['Moth Knight film series'], rights: [{ studio: 'Big Studio', from: 1999, exclusive: false, source: 'An article' }, { studio: 'Gone Studio', from: 1999 }],
      characters: [{ name: 'Moth Knight', aliases: ['Ed Lamb'], languages: 30 }, { name: 'Baron Soot', type: 'villain', languages: 3 }] },
    { name: 'Lone Film', firstYear: 1999, genres: ['drama'], films: ['Lone Film (1999)'], characters: [{ name: 'Lou' }] },
    { name: 'Orphan', firstYear: 1999, genres: ['drama'], characters: [{ name: 'Nil', languages: 0 }] },
  ],
});

describe('known characters from the importer', () => {
  it('reads cast lists, without flashback children or other sections', () => {
    const l = castLines(PAGE);
    expect(l.map((x) => x.name)).toEqual(['Ada Quill', 'Kit Vane', 'Rolf Hane']);
    expect(playerOf(l, { name: 'Moth Knight', aliases: [] })).toBe('Ada Quill');
    expect(playerOf(l, { name: 'Soot', aliases: [] })).toBe('Rolf Hane');
    expect(playerOf(l, { name: 'Moth', aliases: [] })).toBe('Ada Quill');
    expect(playerOf(l, { name: 'Oth', aliases: [] })).toBeUndefined();
  });
  it('counts languages as pages kept them, and turns them into popularity', () => {
    expect(languagesIn('Text [[fr:not alone]] here\n[[fr:Un]]\n[[de:Zwei]]\n[[Category:X]]\n[[fr:Un]]')).toBe(2);
    expect(popularityOf(40, 8e8, true)).toBeGreaterThan(popularityOf(40, 0, true));
    expect(popularityOf(40, 8e8, true)).toBeGreaterThan(popularityOf(40, 8e8, false));
    expect(popularityOf(0, 0, false)).toBeGreaterThanOrEqual(15);
    expect(popularityOf(500, 9e9, true)).toBe(92);
  });
  it('finds films by series or by title and year', () => {
    const fs = [film('Q1', 'A', 1999, { inSeries: ['Moth Knight film series'] }), film('Q2', 'Lone Film', 1999), film('Q3', 'Lone Film', 2004)];
    expect(filmsOfWork({ series: ['moth knight film series'], films: ['Lone Film (2004)'] }, fs).map((f) => f.id)).toEqual(['Q1', 'Q3']);
  });
  it('says what is wrong in the file', () => expect(() => readFranchises('{"works":[{"name":"X"}]}')).toThrow(/franchises.json has a mistake/));
  it('writes works, rights and who played whom', async () => {
    const past = { id: 'p:film.q1', studioId: 'p:studio.big', credits: [{ personId: 'p:actor.ada', role: 'lead' }] } as unknown as Film;
    const lone = { id: 'p:film.q2', studioId: 'p:studio.big', credits: [] } as unknown as Film;
    const plan = { id: 'p:film.q9', studioId: 'p:studio.big', credits: [{ name: 'Rolf Hane', role: 'supporting' }] } as unknown as PlannedFilm;
    const net = { articles: async (t: string[]) => new Map(t.map((x) => [x, PAGE])), pageAsOf: async () => '[[fr:Lou]]\n' } as unknown as Net;
    const r = await franchises(net, readFranchises(FILE), {
      startYear: 2008, pack: 'p', films: [film('Q1', 'A', 2004, { inSeries: ['Moth Knight film series'], worldwide: 3e8 }), film('Q9', 'B', 2008, { inSeries: ['Moth Knight film series'] }), film('Q2', 'Lone Film', 1999)],
      history: [past, lone], planned: [plan], ideas: [], studioId: (n) => (n === 'Big Studio' ? 'p:studio.big' : undefined), toStart: (v) => v, genreId: (g) => `g.${g}`, actorId: (n) => (n === 'Ada Quill' ? 'p:actor.ada' : undefined),
    });
    expect(past.credits[0]!.characterId).toBe('p:character.moth_knight');
    expect(plan.credits[0]!.characterId).toBe('p:character.baron_soot');
    expect([past.propertyId, plan.propertyId]).toEqual(['p:property.moth_knight', 'p:property.moth_knight']);
    expect(r.characters.find((c) => c.id === 'p:character.baron_soot')!.playedBy).toEqual([{ filmId: 'p:film.q1', name: 'Rolf Hane', role: 'supporting' }]);
    expect(r.rights).toMatchObject([{ studioId: 'p:studio.big', exclusive: false, confidence: 'sourced' }]);
    expect(r.properties.map((p) => p.holderId)).toEqual(['p:holder.moth', 'p:studio.big']);
    expect(r.notes.join()).toMatch(/Gone Studio isn't a studio.*Lone Film: the owner isn't certain.*Orphan: left out/s);
  });
});

describe('a shared surname', () => {
  it('keeps the initials in a name', () => {
    expect(castLines('== Cast ==\n* [[Ada Quill]] as [[Rolf T. Hane]], a captain. Hane leads.')).toEqual([{ name: 'Ada Quill', as: 'Rolf T. Hane' }]);
  });
  it('belongs to whoever the line names more fully', () => {
    const lines = [{ name: 'Ada Quill', as: 'Betsy Soot' }, { name: 'Rolf Hane', as: 'General Soot' }], old = { name: 'Ashen Soot', aliases: ['Soot'] }, betsy = { name: 'Betsy Soot', aliases: [] };
    expect(playerOf(lines, old, [old, betsy])).toBe('Rolf Hane');
    expect(playerOf(lines, betsy, [old, betsy])).toBe('Ada Quill');
    expect(playerOf([{ name: 'Kit Vane', as: "Soot's son" }], old, [old, betsy])).toBeUndefined();
    expect(playerOf([{ name: 'Rolf Hane', as: "Ashen Soot, captain. Soot's crew follows" }], old, [old, betsy])).toBe('Rolf Hane');
    expect(playerOf([{ name: 'Joke Cameo', as: 'Ashen Soot' }, { name: 'Rolf Hane', as: 'Ashen Soot' }], old, [old], new Set(['Rolf Hane']))).toBe('Rolf Hane');
  });
});

describe('pages that only list meanings of a name', () => {
  it('lead on to the character among them', () => {
    expect(listedCharacter("'''Soot''' may refer to:\n* [[Soot]], a powder\n* [[Soot (Moth Comics)]]", 'Soot')).toBe('Soot (Moth Comics)');
    expect(listedCharacter("'''Soot''' is a villain, seen in [[Ash (comics)]]. The name may refer to coal.".padStart(600), 'Soot')).toBeUndefined();
  });
});
