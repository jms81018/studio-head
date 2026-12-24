/**
 * The studio's books, for the Finances page: a weekly note of cash and running totals kept in the save, and
 * the tables built from it, the ledger and the film list. Nothing here changes the game.
 */
import { absWeek, fromAbsWeek } from '../ai/bots';
import type { CashFlow, LedgerYear, PlaySave } from './state';

/** The lines of the books, income first. */
export const BOOK_LINES = ['theatrical', 'ancillary', 'spent', 'marketing', 'overhead', 'interest', 'tvIn', 'tvOut'] as const;
export type BookLine = (typeof BOOK_LINES)[number];
export type BookLines = Record<BookLine, number>;

/** One closed week: cash at the end, and each line's total since the game began (in BOOK_LINES order). */
export interface CashNote {
  week: number;
  cash: number;
  totals: number[];
}

/** Weeks kept one by one; older notes are thinned to one a quarter, so a 40-year save stays small. */
export const WEEKS_KEPT = 104;
const QUARTER = 13;

/** Television's totals are left out while there are none. */
const totalsOf = (ledger: LedgerYear[]) => BOOK_LINES.slice(0, ledger.some((l) => l.tvIn || l.tvOut) ? undefined : 6).map((k) => Math.round(ledger.reduce((t, l) => t + (l[k] ?? 0), 0)));

/** Close the week: note cash and totals, and thin what has grown old. */
export function noteCash(play: PlaySave): CashNote[] {
  const week = absWeek(play.date);
  const old = (play.cashLog ?? []).filter((n) => n.week < week && (n.week > week - WEEKS_KEPT || n.week % QUARTER === 0));
  return [...old, { week, cash: Math.round(play.cash), totals: totalsOf(play.ledger) }];
}

export interface BookWeek {
  week: number;
  cash: number;
  lines: BookLines;
  net: number;
  /** What the bank and the board put in (or took back): cash that isn't in any line. */
  bank: number;
}

/** The last closed weeks, newest first, each line as it moved that week. Thinned weeks aren't shown. */
export function weeklyBooks(play: PlaySave, count: number): BookWeek[] {
  const log = play.cashLog ?? [];
  const out: BookWeek[] = [];
  for (let i = log.length - 1; i > 0 && out.length < count; i--) {
    const a = log[i - 1]!, b = log[i]!;
    if (b.week - a.week !== 1) break;
    const lines = Object.fromEntries(BOOK_LINES.map((k, n) => [k, (b.totals[n] ?? 0) - (a.totals[n] ?? 0)])) as BookLines;
    const net = netOf(lines);
    const bank = b.cash - a.cash - net;
    out.push({ week: b.week, cash: b.cash, lines, net, bank: Math.abs(bank) < 20 ? 0 : bank });
  }
  return out;
}

export const netOf = (l: BookLines) => l.theatrical + l.ancillary - l.spent - l.marketing - l.overhead - l.interest + l.tvIn - l.tvOut;
export const linesOf = (l: LedgerYear): BookLines => ({ theatrical: l.theatrical, ancillary: l.ancillary, spent: l.spent, marketing: l.marketing, overhead: l.overhead, interest: l.interest ?? 0, tvIn: l.tvIn ?? 0, tvOut: l.tvOut ?? 0 });

export interface OwedFilm {
  filmId: string;
  title: string;
  /** Due within 4 weeks, within the next 5 to 13, and after that. */
  soon: number;
  quarter: number;
  later: number;
  total: number;
  /** Absolute week of the last payment. */
  last: number;
}

/** Money still to come (or, with `kind` 'out', still to go out), film by film, biggest first. */
export function dueByFilm(play: PlaySave, kind: 'in' | 'out'): OwedFilm[] {
  const now = absWeek(play.date);
  const title = (id: string) => play.slate.find((p) => p.id === id)?.pitch.script.title ?? play.films.find((f) => f.id === id)?.title ?? play.stakes?.find((s) => s.filmId === id)?.title ?? 'An older film';
  const by = new Map<string, OwedFilm>();
  const wanted = (f: CashFlow) => (kind === 'in' ? f.amount > 0 : f.amount < 0);
  for (const f of play.flows.filter(wanted)) {
    const row = by.get(f.filmId) ?? { filmId: f.filmId, title: title(f.filmId), soon: 0, quarter: 0, later: 0, total: 0, last: 0 };
    const v = Math.abs(f.amount), wait = f.week - now;
    if (wait <= 4) row.soon += v; else if (wait <= 13) row.quarter += v; else row.later += v;
    row.total += v;
    row.last = Math.max(row.last, f.week);
    by.set(f.filmId, row);
  }
  return [...by.values()].sort((a, b) => b.total - a.total);
}

export interface ProfitRow { id: string; films: number; cost: number; profit: number; losses: number; best: string }

/** Films added up by genre, lead or director, most profitable first. A film counts for each of its leads. */
export function profitBy(play: PlaySave, by: 'genre' | 'star' | 'director'): ProfitRow[] {
  const rows = new Map<string, ProfitRow & { top: number }>();
  for (const f of play.films) {
    const ids = by === 'genre' ? [f.genre] : by === 'star' ? f.leadIds : [f.directorId];
    for (const id of new Set(ids)) {
      const r = rows.get(id) ?? { id, films: 0, cost: 0, profit: 0, losses: 0, best: '', top: -Infinity };
      r.films++; r.cost += f.cost; r.profit += f.profit;
      if (f.profit < 0) r.losses++;
      if (f.profit > r.top) { r.top = f.profit; r.best = f.title; }
      rows.set(id, r);
    }
  }
  return [...rows.values()].map(({ top: _top, ...r }) => r).sort((a, b) => b.profit - a.profit);
}

/** The cash line for the chart: every note kept, plus today. */
export const cashLine = (play: PlaySave) => {
  const now = absWeek(play.date);
  const log = (play.cashLog ?? []).filter((n) => n.week < now).map((n) => ({ week: n.week, date: fromAbsWeek(n.week), cash: n.cash }));
  return [...log, { week: now, date: play.date, cash: play.cash }];
};
