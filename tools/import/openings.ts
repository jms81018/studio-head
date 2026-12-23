import { withoutNotes } from './infobox';
import type { Net } from './net';
import type { SourceFilm } from './sources';

/** One weekend's number-one film at the American box office. */
export interface TopWeekend { film: string; day: number; gross: number }

/** From 1982 the lists are national weekend figures; before that they are samples of some cities. */
const FIRST = 1982;
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const dayOf = (y: number, m: number, d: number) => Math.round(Date.UTC(y, m - 1, d) / 864e5);

/** The rows of a "box office number-one films" list. A film that stays on top spans several rows, so its name isn't repeated. */
export function topWeekends(article: string): TopWeekend[] {
  const out: TopWeekend[] = [];
  let film = '';
  for (const row of withoutNotes(article).split(/\n\|-/)) {
    const when = /\{\{dts\|[^{}]*?(\d{4})\|(\w+)\|(\d{1,2})[^{}]*\}\}/i.exec(row);
    if (!when) continue;
    const month = /^\d+$/.test(when[2]!) ? Number(when[2]) : MONTHS.findIndex((m) => m.startsWith(when[2]!.toLowerCase().slice(0, 3))) + 1;
    const rest = row.slice(when.index + when[0].length);
    const money = /\$\s*([\d,]{5,})/.exec(rest);
    const link = /\[\[([^\]|#]+)/.exec(money ? rest.slice(0, money.index) : rest);
    if (link) film = link[1]!.trim().replace(/_/g, ' ');
    if (money && film && month) out.push({ film, day: dayOf(Number(when[1]), month, Number(when[3])), gross: Number(money[1]!.replace(/,/g, '')) });
  }
  return out;
}

const plain = (s: string) => s.replace(/\s*\([^)]*\)$/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');

export interface Openings {
  /** The real opening weekend of a film that opened at number one. */
  known(f: SourceFilm): number | undefined;
  /** What the top film took on the weekend this one opened: a film that never led can't have opened bigger. */
  ceiling(f: SourceFilm): number | undefined;
}

export function openingsFrom(weekends: readonly TopWeekend[]): Openings {
  const byDay = [...weekends].sort((a, b) => a.day - b.day);
  // The first weekend ending on release day or within eight days of it: a Wednesday opening still counts its first weekend.
  const first = (f: SourceFilm) => { const d = dayOf(f.year, f.month, f.day); return byDay.find((w) => w.day >= d && w.day <= d + 8); };
  const same = (f: SourceFilm, w: TopWeekend) => w.film === f.article || plain(w.film) === plain(f.title);
  return {
    known: (f) => { const w = first(f); return w && same(f, w) ? w.gross : undefined; },
    ceiling: (f) => { const w = first(f); return w && !same(f, w) ? w.gross : undefined; },
  };
}

export async function fetchOpenings(net: Net, to: number): Promise<Openings> {
  const titles = Array.from({ length: to - FIRST + 1 }, (_, i) => `List of ${FIRST + i} box office number-one films in the United States`);
  return openingsFrom([...(await net.articles(titles)).values()].flatMap(topWeekends));
}

/** A film on the list of biggest American grosses: its first run, and its total with later reissues. */
export interface TopGross { film: string; year: number; first: number; lifetime: number }

export function topGrosses(article: string): TopGross[] {
  const table = /\{\|[\s\S]*?\n\|\}/.exec(withoutNotes(article))?.[0] ?? '';
  return table.split(/\n\|-/).flatMap((row) => {
    const film = /''\s*\[\[([^\]|#]+)/.exec(row)?.[1]?.trim().replace(/_/g, ' ');
    const money = [...row.matchAll(/\$\s*([\d,]{9,})/g)].map((m) => Number(m[1]!.replace(/,/g, '')));
    const year = Number([...row.matchAll(/\b((?:19|20)\d\d)\b/g)].at(-1)?.[1]);
    return film && year && money.length === 2 ? [{ film, year, first: money[0]!, lifetime: money[1]! }] : [];
  });
}

/** Real American first runs for the biggest films. Reissue money leaves the worldwide total too: it came years later. */
export function applyTopGrosses(films: readonly SourceFilm[], list: readonly TopGross[]): number {
  let n = 0;
  for (const f of films) {
    const g = list.find((x) => Math.abs(x.year - f.year) <= 1 && (x.film === f.article || plain(x.film) === plain(f.title)));
    if (!g) continue;
    n++;
    f.domestic = g.first;
    if (f.worldwide) f.worldwide = Math.max(f.worldwide - Math.max(0, g.lifetime - g.first), g.first);
    if (f.worldwide && f.worldwide <= f.domestic * 1.02) delete f.worldwide;
  }
  return n;
}

export async function fetchTopGrosses(net: Net): Promise<TopGross[]> {
  const title = 'List of highest-grossing films in the United States and Canada';
  return topGrosses((await net.articles([title])).get(title) ?? '');
}
