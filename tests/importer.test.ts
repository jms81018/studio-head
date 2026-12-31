import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyTopGrosses, openingsFrom, topGrosses, topWeekends } from '../tools/import/openings';
import { dollars, field, names, parseInfobox, releaseDate } from '../tools/import/infobox';
import { reissues } from '../tools/import/sources';
import { contextFor, defaultBalance, loadPacks, Rng, universeConfig } from '../engine';
import { fsPackSource } from '../platform/node/fsPackSource';
import { ACTOR_MIX, creditsByPerson, fameAt } from '../tools/import/fame';
import { executives, keyPeople, producerScores } from '../tools/import/executives';
import { barred, select } from '../tools/import/select';
import { baseSpread, quantile, rateActors, rateDirectors, summarize } from '../tools/import/stats';
import { arrivalYear, newcomerDraw, selectArrivals } from '../tools/import/arrivals';
import { insideRepo } from '../tools/import/paths';
import { readSettings } from '../tools/import/settings';
import { isStudioList, readScores, type SourceFilm, type SourcePerson } from '../tools/import/sources';

/** Invented articles only: this repo holds no real-world data. */
const article = `{{Infobox film
| name = The Paper Lighthouse
| starring = {{Plainlist|
* [[Ada Quill]]
* [[Tom Brask (actor)|Tom Brask]]
* Bea Marsh
* [[ivo Lund#Career|Ivo]]
}}
| distributor = {{ubl|[[Bluebell Pictures]] (United States)|Overseas Films (International)}}
| budget = $90–100 million<ref>{{cite web|title=x|cost=$5}}</ref>
| gross = $120.5 million (domestic)<br/>$301,250,000 (worldwide)
}} '''The Paper Lighthouse''' is a film.`;

describe('importer: reading an infobox', () => {
  it('reads money, billing order and the American distributor', () => {
    expect(parseInfobox(article)).toEqual({ budget: 95e6, worldwide: 301250000, domestic: 120.5e6, starring: [{ title: 'Ada Quill', plain: false }, { title: 'Tom Brask (actor)', plain: false }, { title: 'Bea Marsh', plain: true }, { title: 'Ivo Lund', plain: false }], distributors: ['Bluebell Pictures'] });
  });
  it('reads the running time, the first cut given', () => {
    const at = (v: string) => parseInfobox(`{{Infobox film\n| name = X\n| runtime = ${v}\n| country = United States\n}}`).minutes;
    expect([at('97 minutes'), at('142&nbsp;minutes<ref>{{cite web|title=A 200 minute film}}</ref>'), at('{{plainlist|\n* 131 minutes (theatrical)\n* 170 minutes (extended)\n}}'), at('2 hours 5 minutes'), at('{{duration|h=1|m=44}}'), at(''), at('8 minutes')])
      .toEqual([97, 142, 131, 125, 104, undefined, undefined]);
  });
  it('ignores other currencies and references, and copes with a missing field', () => {
    expect(dollars('£20 million (C$30 million)')).toEqual([]);
    expect(dollars('US$2.5 million')).toEqual([2.5e6]);
    expect(dollars('{{US$|64 million}}')).toEqual([64e6]);
    expect(field(article, 'music')).toBe('');
    expect(releaseDate('{{Film date|2008|04|14|Harbour City|2008|05|02|United States|ref1=x}}')).toEqual({ year: 2008, month: 5, day: 2 });
    expect(releaseDate('{{film date|2008|May|2}}')).toEqual({ year: 2008, month: 5, day: 2 });
    expect(releaseDate('{{Film date|2008|1|19|[[Some Festival|Festival]]|2008|8|1}}')).toEqual({ year: 2008, month: 8, day: 1 });
    expect(releaseDate('2008')).toBeUndefined();
    // A territory on a line of its own belongs to its neighbour.
    const by = (d: string) => parseInfobox(`{{Infobox film\n| distributor = ${d}\n| released = x\n}}`).distributors;
    expect(by('{{Plainlist|\n* [[Bluebell Pictures]]<br>(United States and Canada)\n* [[Overseas Films]] (International)\n}}')).toEqual(['Bluebell Pictures']);
    expect(by('North America:<br>Bluebell Pictures<br>International:<br>Overseas Films')).toEqual(['Bluebell Pictures']);
    expect(parseInfobox('no infobox here')).toEqual({ starring: [], distributors: [] });
  });
  it('ignores notes to editors, footnotes and rentals when it reads a gross', () => {
    const gross = (g: string) => { const b = parseInfobox(`{{Infobox film\n| gross = ${g}\n}}\nIt made $77 million (domestic) at first.`); return [b.domestic, b.worldwide]; };
    expect(gross('<!-- NOTE: see [[Some page#Domestic totals for details.-->$1.2&nbsp;billion')).toEqual([undefined, 1.2e9]);
    expect(gross('$25 million{{efn|Sources vary {{sfn|Pell|1998}} about the United States.}}')).toEqual([undefined, 25e6]);
    expect(gross('$38.2 million (US/Canada gross)<br>$30.8 million (worldwide [[theatrical rental|rentals]])')).toEqual([38.2e6, undefined]);
    expect(gross('$13.1 million or $3.5 million (North America)')).toEqual([3.5e6, 13.1e6]);
    expect(gross('$40 million (domestic)<br>$40 million (worldwide)')).toEqual([40e6, undefined]);
  });

  it('does not call an American-only figure worldwide', () => {
    expect(parseInfobox('{{Infobox film\n| gross = $12 million (US)\n}}')).toMatchObject({ domestic: 12e6 });
    expect(parseInfobox('{{Infobox film\n| gross = $12 million (US)\n}}').worldwide).toBeUndefined();
  });
  it('splits plain lists', () => { expect(names('Bluebell<br />[[Redwood (company)|Redwood]]')).toEqual(['Bluebell', 'Redwood']); });
  it('turns review scores into critic and audience numbers', () => {
    expect(readScores([{ by: 'Q105584', how: '', v: '80%' }, { by: 'Q150248', how: '', v: '70/100' }, { by: 'Q37312', how: '', v: '7.4/10' }])).toEqual({ critic: 75, audience: 74 });
    expect(readScores([{ by: 'Q2972775', how: '', v: 'A-' }])).toEqual({ audience: 87 });
  });
});

describe('importer: keeping its output out of the repo', () => {
  it('knows a code folder from an ordinary one', () => {
    expect(insideRepo(process.cwd())).toBe(true);
    expect(insideRepo(join(process.cwd(), 'not', 'there', 'yet'))).toBe(true);
    expect(insideRepo(mkdtempSync(join(tmpdir(), 'sh-out-')))).toBe(false);
  });
  it('no tracked file holds imported records', () => {
    const files = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n').filter((f) => f.endsWith('.json') && !f.startsWith('package'));
    expect(files.length).toBeGreaterThan(20);
    for (const f of files) expect(/"real_\d{4}:|"source":\s*"Q\d+"/.test(readFileSync(f, 'utf8')), f).toBe(false);
  });
  it('git ignores the output folders', () => {
    for (const f of ['Mods/real-2008/actors.json', 'Mods/real-2008/executives.json', 'packs/real-2008/pack.json', 'Importer/cache/x.json.gz', 'examples/real-1999/films.json']) {
      expect(() => execFileSync('git', ['check-ignore', '-q', f])).not.toThrow();
    }
  });
});

describe('importer: choosing people and working out numbers', () => {
  // An invented industry: 60 actors, 12 directors, 400 films.
  const rng = new Rng('industry');
  const KINDS = ['action film', 'comedy film', 'drama film', 'horror film', 'science fiction film', 'fantasy film', 'thriller film', 'romance film', 'animated film'];
  const people = new Map<string, SourcePerson>(Array.from({ length: 72 }, (_, i) => {
    const born = i === 5 ? 1990 : i === 6 ? 1989 : 1935 + rng.int(0, 48);
    return [`Q${i}`, { id: `Q${i}`, name: `Person ${i}`, links: 10, born: String(born), ...(i === 7 ? { died: '2006-05-05' } : {}), gender: 'female', countries: ['US'], firstFilm: Math.max(1980, born + 18), awards: i % 9 === 0 ? [{ year: 2001, name: 'Academy Award for Best Actress', won: true }] : [], occupations: [] }] as const;
  }));
  const films: SourceFilm[] = Array.from({ length: 400 }, (_, i) => {
    const cast = [...new Set([0, 1, 2, 3].map(() => `Q${Math.floor(60 * rng.next() ** 1.7)}`))];
    const kind = Number(cast[0]!.slice(1)) % 9;
    return { id: `Q${1000 + i}`, title: `Film ${i}`, links: rng.int(10, 60), year: rng.int(1985, 2011), month: 5, day: 9, directors: [`Q${60 + (kind + rng.int(0, 1) * 3) % 12}`], cast, billed: cast.length, genres: [KINDS[kind]!], distributors: ['Bluebell'], producers: [], budget: 40e6, worldwide: rng.int(5, 400) * 1e6, critic: rng.int(10, 95), audience: rng.int(40, 85) };
  });
  const universe = { startYear: 2008, inventNewcomers: false, rollHidden: true };
  const cfg = universeConfig(defaultBalance, universe);
  const cast = creditsByPerson(cfg, films, 'cast', 2008);
  const crew = creditsByPerson(cfg, films, 'directors', 2008);
  const pick = (credits: typeof cast, count: number, rising: number, always: string[] = []) =>
    select(credits, people, fameAt(credits, people, 2007), fameAt(credits, people, 2012), { count, rising, startYear: 2008, always: new Set(always), activeSince: 2003, minBilled: 3 });

  it('takes adults only, the living, and everyone asked for', () => {
    const s = pick(cast, 30, 8, ['Q5', 'Q7', 'Q44']);
    const ids = s.chosen.map((c) => c.id);
    expect(ids).toHaveLength(30);
    expect(ids).toContain('Q44');
    expect(ids).not.toContain('Q5');
    expect(ids).not.toContain('Q7');
    expect(s.refused.map((r) => r.name).sort()).toEqual(['Person 5', 'Person 7']);
    expect(s.chosen.filter((c) => c.why === 'about to break out').length).toBeGreaterThan(3);
    expect(barred(people.get('Q6')!, 2008)).toBeUndefined();
  });

  it('fame never uses films from after the start', () => {
    const before = fameAt(cast, people, 2007);
    const only = fameAt(creditsByPerson(cfg, films.filter((f) => f.year < 2008), 'cast', 2008), people, 2007);
    expect(before).toEqual(only);
  });

  it('judges stars by what they sell themselves', () => {
    const film = (id: string, cast: string[], more: Partial<SourceFilm> = {}): SourceFilm => ({ id, title: id, links: 30, year: 2005, month: 5, day: 9, directors: [], cast, billed: cast.length, genres: ['action film'], distributors: [], producers: [], budget: 50e6, worldwide: 200e6, ...more });
    const who = (id: string, gender = 'male'): [string, SourcePerson] => [id, { id, name: id, links: 1, born: '1970', gender, countries: [], awards: [], occupations: [] }];
    const folk = new Map([who('star'), who('brand'), who('second'), who('lady', 'female'), who('cheap'), who('dear'), who('voice'), who('fan')]);
    const list = [
      ...[1, 2, 3, 4, 5].flatMap((i) => [
        film(`own${i}`, ['star', 'second', 'fan']), film(`ser${i}`, ['brand'], { series: 'The Saga', worldwide: 900e6, budget: 150e6 }), film(`two${i}`, ['star', 'lady']),
        film(`low${i}`, ['cheap'], { budget: 20e6, worldwide: 120e6 }), film(`big${i}`, ['dear'], { budget: 90e6, worldwide: 120e6 }), film(`toon${i}`, ['voice'], { genres: ['animated film', 'action film'] }),
      ]),
    ];
    const credits = creditsByPerson(cfg, list, 'cast', 2008);
    const fame = fameAt(credits, folk, 2007);
    const f = (id: string) => fame.get(id)!.box;
    expect(f('star')).toBeGreaterThan(1.5 * f('brand')); // five films in one huge series are one hit's worth
    expect(f('lady')).toBeGreaterThan(1.5 * f('second')); // a film's leading man and woman carry it together
    expect(f('cheap')).toBeGreaterThan(f('dear')); // the same takings from a cheaper film
    expect(f('voice')).toBeLessThan(f('star'));
    const action = (id: string) => summarize({ id, person: folk.get(id)!, fame: fame.get(id)!, later: 0, why: 'known name' }, credits.get(id)!, 2008, { critic: 55, audience: 63 }).actionWork;
    expect(action('voice')).toBe(0);
    expect(action('star')).toBeGreaterThan(0.5);
    expect(isStudioList('Bluebell Animation feature films')).toBe(true);
    expect(isStudioList('The Saga')).toBe(false);
  });

  it('says when someone too young or too new arrives', () => {
    const s = pick(cast, 30, 8, ['Q5', 'Q7']);
    expect(s.refused.find((r) => r.name === 'Person 5')!.arrives).toBe(2009);
    expect(s.refused.find((r) => r.name === 'Person 7')!.arrives).toBeUndefined();
  });

  it('brings people in when their careers really begin, once they are adults', () => {
    const film = (id: string, year: number, who: string[]): SourceFilm => ({ id, title: id, links: 30, year, month: 5, day: 9, directors: [], cast: who, billed: who.length, genres: ['drama film'], distributors: [], producers: [], budget: 40e6, worldwide: 150e6 });
    const who = (id: string, born: string, more: Partial<SourcePerson> = {}): [string, SourcePerson] => [id, { id, name: id, links: 1, born, gender: 'female', countries: [], awards: [], occupations: [], ...more }];
    const folk = new Map([who('child', '1990-04-15'), who('fresh', '1986'), who('teen', '1999'), who('old', '1970'), who('gone', '1985', { died: '2009-01-01' }), ...Array.from({ length: 9 }, (_, i) => who(`x${i}`, '1985'))]);
    const list = [film('a', 2004, ['child', 'old']), film('b', 2009, ['child', 'fresh', 'gone']), film('c', 2011, ['fresh', 'teen', 'old']), film('d', 2012, ['fresh', 'gone', 'teen']), ...[2010, 2012].map((y) => film(`e${y}`, y, ['x0', 'x1', 'x2'])), ...[2010, 2012].map((y) => film(`f${y}`, y, ['x3', 'x4', 'x5'])), ...[2010, 2012].map((y) => film(`g${y}`, y, ['x6', 'x7', 'x8']))];
    const credits = creditsByPerson(cfg, list, 'cast', 2008);
    const year = (id: string) => arrivalYear(folk.get(id)!, credits.get(id)!, 2008);
    expect(['child', 'fresh', 'teen', 'old', 'gone'].map(year)).toEqual([2009, 2009, 2018, undefined, undefined]);
    const arrivals = selectArrivals(credits, folk, ACTOR_MIX, { startYear: 2008, endYear: 2020, perYear: 4, always: new Set(['teen']), exclude: new Set() });
    expect(arrivals.filter((a) => a.arrives === 2010)).toHaveLength(4);
    expect(arrivals.map((a) => a.id)).toContain('teen');
    expect(arrivals.map((a) => a.id)).not.toContain('old');
    // Someone asked for by name counts from their first small film, if they were an adult in it.
    const early = (firstFilm: number, always: string[]) => selectArrivals(credits, new Map([...folk, who('x0', '1980', { firstFilm })]), ACTOR_MIX, { startYear: 2008, endYear: 2020, perYear: 9, always: new Set(always), exclude: new Set() }).find((a) => a.id === 'x0')!.arrives;
    expect([early(2003, ['x0']), early(1994, ['x0']), early(2003, [])]).toEqual([2008, 2010, 2010]);
    // As many stars in the making as the base game invents: a few, and mostly ordinary people.
    const d = newcomerDraw(cfg);
    expect(d.filter((v) => v >= 75).length / d.length).toBeGreaterThan(0.05);
    expect(d.filter((v) => v >= 75).length / d.length).toBeLessThan(0.13);
    expect(Math.abs(d[100]! - 47)).toBeLessThan(4);
  });

  it("gives the base pack's spread, all nine genres and real specialists", async () => {
    const base = await loadPacks(fsPackSource('packs'));
    const spread = baseSpread(contextFor(base, defaultBalance), 1985);
    const input = { startYear: 2008, feeYear: 2008, universe: { ...contextFor(base, cfg), universe }, base: spread };
    const mid = { critic: 55, audience: 63 };
    const chosen = pick(cast, 40, 8).chosen;
    const rated = rateActors(chosen, new Map(chosen.map((c) => [c.id, summarize(c, cast.get(c.id)!, 2008, mid)])), input);
    const draws = chosen.map((c) => rated.get(c.id)!.now.draw!);
    expect(Math.max(...draws)).toBe(Math.max(...spread.actor.draw!));
    expect(Math.abs(quantile([...draws].sort((a, b) => a - b), 0.5) - quantile([...spread.actor.draw!].sort((a, b) => a - b), 0.5))).toBeLessThan(2);
    for (const c of chosen) {
      const r = rated.get(c.id)!;
      expect(Object.keys(r.genres)).toHaveLength(9);
      expect(r.fee).toBeGreaterThan(0);
      for (const v of Object.values(r.stats)) { expect(v).toBeGreaterThanOrEqual(1); expect(v).toBeLessThanOrEqual(99); }
    }
    const directors = pick(crew, 10, 1).chosen;
    const d = rateDirectors(directors, new Map(directors.map((c) => [c.id, summarize(c, crew.get(c.id)!, 2008, mid)])), input);
    const gaps = [...d.values()].map((r) => Math.max(...Object.values(r.genres)) - Math.min(...Object.values(r.genres))).sort((a, b) => a - b);
    expect(gaps[5]!).toBeGreaterThan(28);
    // More directors can be rated against these without moving any of them, and a short record stays near ordinary.
    const more = pick(crew, 40, 1).chosen.filter((c) => !directors.includes(c));
    expect(more.length).toBeGreaterThan(3);
    const sums = new Map([...directors, ...more].map((c) => [c.id, summarize(c, crew.get(c.id)!, 2008, mid)]));
    expect(rateDirectors(directors, sums, input)).toEqual(d);
    const one = { ...sums.get(more[0]!.id)!, credits: sums.get(more[0]!.id)!.credits.slice(0, 1) };
    const x = rateDirectors(more, new Map([...sums, [more[0]!.id, one]]), input, directors);
    expect(x.size).toBe(more.length);
    const craft = [...spread.director.craft!].sort((p, q) => p - q);
    const usual = quantile(craft, 0.5);
    expect(Math.abs(x.get(more[0]!.id)!.now.craft! - usual)).toBeLessThanOrEqual(Math.max(usual - craft[0]!, craft.at(-1)! - usual) / 3 + 0.01);
  });
});

describe('real opening weekends', () => {
  const page = `{| class="wikitable"\n! # !! Weekend !! Film !! Gross\n|-\n| 1 || {{dts|1994|June|5}} || rowspan="2" | ''[[Night Ferry (1994 film)|Night Ferry]]'' || $20,500,000 || ''[[Old Hit]]'' made $9,000,000<ref>{{cite web|date=$1}}</ref>
|-\n| 2 || {{dts|link=off|1994|6|12}} || $15,000,000 || \n|-\n| 3 || {{dts|1994|June|19}} || ''[[Paper Moon Bay]]'' || $18,000,000 ||\n|}`;
  const film = (title: string, day: number, article?: string) => ({ id: title, title, article, links: 9, year: 1994, month: 6, day, directors: [], cast: [], billed: 0, genres: [], distributors: [], producers: [] }) as SourceFilm;

  it('reads the number-one list, including films that stay on top', () => {
    expect(topWeekends(page).map((w) => [w.film, w.gross])).toEqual([['Night Ferry (1994 film)', 20.5e6], ['Night Ferry (1994 film)', 15e6], ['Paper Moon Bay', 18e6]]);
  });

  it('uses real first runs for the biggest films, and leaves reissues out', () => {
    const list = topGrosses(`{| class="wikitable"\n! Title !! Initial !! Lifetime !! Year\n|-\n| 1\n| ''[[Night Ferry (1994 film)|Night Ferry]]'' †\n| align="right" | $300,000,000\n| $340,000,000\n| [[List of American films of 1994|1994]]\n|}\n{| other\n|}`);
    expect(list).toEqual([{ film: 'Night Ferry (1994 film)', year: 1994, first: 300e6, lifetime: 340e6 }]);
    const f = { ...film('Night Ferry', 3), worldwide: 900e6 };
    expect(applyTopGrosses([f, film('Paper Moon Bay', 10)], list)).toBe(1);
    expect([f.domestic, f.worldwide]).toEqual([300e6, 860e6]);
    // When its article states the first run, reissues overseas go as well.
    const g = { ...film('Night Ferry', 3), worldwide: 900e6 };
    const text = "It opened on $20 million. It grossed over $700 million during its original theatrical run, equivalent to $1.2 billion.\n''Night Ferry'' took a grand total of $712,000,000 worldwide from its initial [[Release|theatrical release]].<ref>$899 million original release</ref> A 2012 reissue brought it to $900 million.";
    applyTopGrosses([g], list, new Map([['Night Ferry (1994 film)', text]]));
    expect([g.domestic, g.worldwide]).toEqual([300e6, 712e6]);
  });

  it('knows who opened on top, and caps everyone else', () => {
    const o = openingsFrom(topWeekends(page));
    expect(o.known(film('Night Ferry', 3))).toBe(20.5e6);
    // Reached number one later, so that weekend isn't its opening.
    expect(o.known(film('Paper Moon Bay', 1))).toBeUndefined();
    expect(o.ceiling(film('Paper Moon Bay', 10))).toBe(15e6);
    expect(o.known(film('Night Ferry', 28))).toBeUndefined();
  });
});

describe('settings files', () => {
  const folder = () => mkdtempSync(join(tmpdir(), 'importer-settings-'));
  it('says so when either file is missing, empty or misnamed', () => {
    const a = folder();
    const missing = readSettings(a).warnings.join('\n');
    expect(missing).toContain('studios.json is MISSING');
    expect(missing).toContain(join(a, 'studios.json'));
    expect(missing).toContain('always-include.txt is MISSING');
    writeFileSync(join(a, 'studios.json.txt'), '{}');
    expect(readSettings(a).warnings[0]).toContain('rename it to exactly "studios.json"');
    writeFileSync(join(a, 'studios.json'), '{"studios": []}');
    writeFileSync(join(a, 'always-include.txt'), '# only the instructions\n');
    const empty = readSettings(a).warnings.join('\n');
    expect(empty).toContain('lists NO STUDIOS');
    expect(empty).toContain('NO NAMES');
    writeFileSync(join(a, 'studios.json'), '');
    expect(readSettings(a).warnings[0]).toContain('EMPTY');
  });
  it('stops on a file it cannot read, and is quiet when both are fine', () => {
    const a = folder();
    writeFileSync(join(a, 'studios.json'), '{"studios": [');
    expect(() => readSettings(a)).toThrow('nothing was built');
    writeFileSync(join(a, 'studios.json'), '\uFEFF{"studios": [{"name": "Bluebell Pictures"}]}');
    writeFileSync(join(a, 'always-include.txt'), 'Ada Quill\r\n');
    expect(readSettings(a)).toEqual({ studios: [{ name: 'Bluebell Pictures' }], lines: ['Ada Quill'], warnings: [] });
  });
});

describe('importer: producers and studio bosses', () => {
  const page = `{{Infobox company
| name = Bluebell Pictures
| key_people = {{unbulleted list|[[Ada Quill (executive)|Ada Quill]] ([[President (corporate title)|President]])|[[Tom Brask]], <small>Chairman & CEO</small>|[[Bea Marsh]] (vice president)}}
}}`;
  it('reads who ran a company, the top job first, however the list is written', () => {
    expect(keyPeople(page)).toEqual([{ article: 'Tom Brask', title: 'Chairman & CEO' }, { article: 'Ada Quill (executive)', title: 'President' }]);
    expect(keyPeople('{{Infobox Company\n| key_people = [[Ivo Lund]]<br>Chairman<br/>[[Ada Quill]]<br/>\'\'President\'\'\n}}')).toEqual([{ article: 'Ivo Lund', title: 'Chairman' }, { article: 'Ada Quill', title: 'President' }]);
    expect(keyPeople('{{Infobox_Company |\n company_name = Bluebell |\n key_people = [[Ivo Lund]], Chairman and CEO of [[Big Parent|Parent Corp]]; Tom Brask, Chairman and CEO; [[Ada Quill]], Co-Chairman; Bea Marsh, Vice Chairman|\n industry = film\n}}')).toEqual([{ article: 'Tom Brask', title: 'Chairman and CEO' }, { article: 'Ada Quill', title: 'Co-Chairman' }]);
    expect(keyPeople('no infobox')).toEqual([]);
  });
  it('keeps bosses and people asked for, then the busiest producers, adults only', () => {
    const film = (id: string, year: number): SourceFilm => ({ id, title: id, links: 30, year, month: 5, day: 9, directors: [], cast: [], billed: 0, genres: ['horror film'], distributors: [], producers: [], budget: 20e6, worldwide: 90e6, domestic: 50e6 });
    const films = [2003, 2004, 2005, 2006].map((y) => film(`F${y}`, y));
    const by = new Map(films.map((f) => [f.id, ['Q1', 'Q2', 'Q3', ...(f.year === 2003 ? ['Q4'] : [])]]));
    const person = (id: string, born?: string, died?: string): SourcePerson => ({ id, name: `Person ${id}`, links: 5, countries: ['US'], awards: [], occupations: [], ...(born ? { born } : {}), ...(died ? { died } : {}) });
    const people = new Map([person('Q1', '1950'), person('Q2', '1950', '2004-01-01'), person('Q3'), person('Q4', '1960'), person('Q5'), person('Q6', '1995')].map((p) => [p.id, p]));
    const got = executives({ startYear: 2008, count: 10, people, scores: producerScores(universeConfig(defaultBalance, undefined), films, by, 2008), always: new Set(['Q4', 'Q6']), skip: new Set(),
      bosses: [{ studioId: 'x:studio.a', boss: { person: 'Q5', title: 'chairman' } }], id: (q) => `x:executive.${q.toLowerCase()}`, genreId: (g) => `base:genre.${g}` });
    expect(got.map((x) => x.ext!.source)).toEqual(['Q1', 'Q4', 'Q5']);
    expect(got[0]).toMatchObject({ roles: ['producer'], debutYear: 2003, genres: { 'base:genre.horror': 20 } });
    expect(got[2]).toMatchObject({ roles: ['executive'], jobs: [{ studioId: 'x:studio.a', title: 'Chairman', from: 2007 }], birthYear: 1960, ext: { estimated: ['birthYear', 'gender', 'debutYear', 'jobs'] } });
  });
});

describe('awards settings', () => {
  it('are copied as written, with no invented past, and a mistake is named', async () => {
    const { readAwards } = await import('../tools/import/awards');
    const { readFileSync } = await import('node:fs');
    const text = readFileSync('packs/base/awards.json', 'utf8');
    expect(readAwards(text).every((a) => a.past === false)).toBe(true);
    expect(() => readAwards('[{"id":"x:award.y"}]')).toThrow(/awards\.json has a mistake/);
  });
});

describe('importer: films shown again', () => {
  it('leaves out an old film that only came back later, and keeps one that reached America late', () => {
    const first = new Map([['old', '1973-07-26'], ['late', '1978-05-01'], ['new', '1984-02-01']]);
    const us = new Map([['old', '1973-08-19'], ['late', '1981-03-01']]);
    expect(reissues(['old', 'late', 'new', 'undated'], first, us, 1980)).toEqual(['old']);
    expect(reissues(['old'], first, new Map(), 1980)).toEqual(['old']);
  });
});
