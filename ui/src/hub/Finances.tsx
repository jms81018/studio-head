import { useState } from 'react';
import {
  BOOK_LINES, cashLine, creditLimit, difficultyOf, distributorCut, dueByFilm, fromAbsWeek, linesOf, netLevel, netOf, profitBy, weeklyBooks,
  type BookLine, type BookLines, type OwedFilm,
} from '../../../engine';
import { LineChart } from '../design/LineChart';
import { dateLabel, money } from '../game/format';
import { ctxOf, useGame } from '../game/store';
import { PersonLink } from './Talent';

const LINE: Record<BookLine, { label: string; hint: string; out?: boolean }> = {
  theatrical: { label: 'Theatrical', hint: 'Our share of ticket sales' },
  ancillary: { label: 'Home video and TV', hint: 'Paid after the run' },
  spent: { label: 'Making films', hint: 'Scripts, production budgets and fees, less contingency handed back', out: true },
  marketing: { label: 'Marketing', hint: 'Campaigns and press tours', out: true },
  overhead: { label: 'Running costs', hint: 'Offices, staff and the distribution arm', out: true },
  interest: { label: 'Bank interest', hint: 'On what we owe', out: true },
  tvIn: { label: 'Television income', hint: 'Networks, sales abroad and reruns' },
  tvOut: { label: 'Making shows', hint: 'Pilots, episodes and the regulars', out: true },
};
/** Costs read as money going out. */
const Cell = ({ v, line }: { v: number; line?: BookLine }) => {
  const shown = line && LINE[line].out ? -v : v;
  return <td className={`r${shown < 0 && !line ? ' bad' : ''}`}>{Math.abs(v) < 1 ? '—' : money(shown)}</td>;
};
const YEARS_SHOWN = 8;
const WEEKS_SHOWN = 8;
const ROWS_SHOWN = 10;

/** The studio's money: where it stands, where it went, and which films and people made it. */
export function Finances() {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const save = g.save!;
  const [mode, setMode] = useState<'years' | 'weeks'>('years');
  const [by, setBy] = useState<'genre' | 'star' | 'director'>('genre');
  const [all, setAll] = useState(false);
  const studio = ctx.db.studios[save.studioId]!;
  const releaser = studio.producer?.releasedBy ? ctx.db.studios[studio.producer.releasedBy] : undefined;
  const net = netLevel(difficultyOf(ctx.cfg, save.settings));
  const terms = ctx.cfg.difficulty.net[net]!;
  const limit = creditLimit(ctx.cfg, net, studio.tier, save.date.year);
  const debt = save.finance?.debt ?? 0;
  const line = cashLine(save);
  const owed = dueByFilm(save, 'in'), due = dueByFilm(save, 'out');
  const sum = (rows: OwedFilm[], k: 'soon' | 'quarter' | 'later' | 'total') => rows.reduce((t, r) => t + r[k], 0);

  const cols: { key: string; label: string; lines: BookLines; bank?: number; cash?: number }[] = mode === 'years'
    ? [...save.ledger].reverse().slice(0, YEARS_SHOWN).map((l) => ({ key: String(l.year), label: l.year === save.date.year ? `${l.year} so far` : String(l.year), lines: linesOf(l) }))
    : weeklyBooks(save, WEEKS_SHOWN).map((w) => ({ key: String(w.week), label: dateLabel(fromAbsWeek(w.week)).replace(/,.*/, ''), lines: w.lines, bank: w.bank, cash: w.cash }));
  if (mode === 'years' && save.ledger.length > 1) {
    const total = Object.fromEntries(BOOK_LINES.map((k) => [k, save.ledger.reduce((t, l) => t + (l[k] ?? 0), 0)])) as BookLines;
    cols.push({ key: 'all', label: `Since ${save.startYear}`, lines: total });
  }
  const lines = BOOK_LINES.filter((k) => (k !== 'interest' && k !== 'tvIn' && k !== 'tvOut') || cols.some((c) => c.lines[k]));
  const rows = profitBy(save, by);
  const openFilm = (id: string) => {
    if (save.slate.some((p) => p.id === id && !p.result)) g.setView({ kind: 'campaign', productionId: id });
    else if (save.films.some((f) => f.id === id)) g.setView({ kind: 'results', filmId: id });
    else if (save.slate.some((p) => p.id === id)) g.setView({ kind: 'event', productionId: id });
  };
  const tabs = <T extends string>(value: T, set: (v: T) => void, options: [T, string][], label: string) => (
    <span className="ig-tabs" role="group" aria-label={label}>{options.map(([k, t]) => <button key={k} className={value === k ? 'on' : ''} aria-pressed={value === k} onClick={() => set(k)}>{t}</button>)}</span>
  );
  const dueTable = (rows: OwedFilm[], empty: string) => rows.length ? (
    <table className="h-table num">
      <thead><tr><th>Film</th><th className="r">Next 4 wk</th><th className="r">5 to 13 wk</th><th className="r">Later</th><th className="r">Total</th><th>Last payment</th></tr></thead>
      <tbody>{rows.map((r) => (
        <tr key={r.filmId} className="link" onClick={() => openFilm(r.filmId)}><td><b>{r.title}</b></td><Cell v={r.soon} /><Cell v={r.quarter} /><Cell v={r.later} /><Cell v={r.total} /><td>{dateLabel(fromAbsWeek(r.last))}</td></tr>
      ))}</tbody>
      <tfoot><tr><td>All films</td><Cell v={sum(rows, 'soon')} /><Cell v={sum(rows, 'quarter')} /><Cell v={sum(rows, 'later')} /><Cell v={sum(rows, 'total')} /><td /></tr></tfoot>
    </table>
  ) : <p className="h-empty">{empty}</p>;

  return (
    <div className="h-sheet h-page finpage">
      <div className="h-sheet-head"><h1>Finances</h1><span className="sub">{studio.name} · week {save.date.week}, {save.date.year}{releaser ? ` · ${releaser.shortName ?? releaser.name} releases our films and keeps ${Math.round(distributorCut(ctx, studio) * 100)}%, already taken off below` : ''}</span></div>
      <div className="fin-top">
        <section>
          <h3 className="h-kicker">Cash</h3>
          <LineChart title="Cash" format={money} marks={[{ y: 0, label: 'zero', tone: 'bad' }]}
            points={line.map((n) => ({ x: n.week, y: n.cash, label: dateLabel(n.date), value: money(n.cash) }))} />
        </section>
        <section>
          <h3 className="h-kicker">Where we stand</h3>
          <table className="h-table num"><tbody>
            <tr><td>Cash</td><Cell v={save.cash} /></tr>
            <tr><td>Owed to us by theaters, video and TV</td><Cell v={sum(owed, 'total')} /></tr>
            <tr><td>Campaigns already committed</td><Cell v={-sum(due, 'total')} /></tr>
            <tr><td>Owed the bank</td><Cell v={-debt} /></tr>
            <tr className="total"><td>All told</td><Cell v={save.cash + sum(owed, 'total') - sum(due, 'total') - debt} /></tr>
          </tbody></table>
          <h3 className="h-kicker">The bank</h3>
          <p className="fin-note">{limit > 0
            ? <>Credit line <b>{money(limit)}</b> at {Math.round(terms.interest * 100)}% a year, {debt > 0 ? <><b className="bad">{money(debt)}</b> drawn</> : 'not in use'}. It pays out by itself if cash runs short, and a quarter of any cash we hold goes back each week until it is cleared.</>
            : <>No credit line at this difficulty.</>}{' '}
            {terms.bailout ? (save.finance?.bailoutUsed ? <b className="bad">The board has already bailed us out once and won't again.</b> : 'After that, the board will bail us out, once.') : 'The board will not bail us out.'}{' '}
            With nothing left to draw, {ctx.cfg.difficulty.bankruptWeeks} weeks in a row below zero ends the studio.</p>
        </section>
      </div>

      <div className="fin-head"><h3 className="h-kicker">The books</h3>{tabs(mode, setMode, [['years', 'By year'], ['weeks', 'By week']], 'Period')}</div>
      {cols.length ? (
        <table className="h-table num books">
          <thead><tr><th>Line</th>{cols.map((c) => <th key={c.key} className="r">{c.label}</th>)}</tr></thead>
          <tbody>
            {lines.map((k) => <tr key={k}><td title={LINE[k].hint}>{LINE[k].label}</td>{cols.map((c) => <Cell key={c.key} v={c.lines[k]} line={k} />)}</tr>)}
            <tr className="total"><td>Profit</td>{cols.map((c) => <Cell key={c.key} v={netOf(c.lines)} />)}</tr>
            {mode === 'weeks' && cols.some((c) => c.bank) && <tr><td title="Loans drawn or repaid, and any bailout">Bank and bailout</td>{cols.map((c) => <Cell key={c.key} v={c.bank ?? 0} />)}</tr>}
            {mode === 'weeks' && <tr><td>Cash at the end</td>{cols.map((c) => <Cell key={c.key} v={c.cash ?? 0} />)}</tr>}
          </tbody>
        </table>
      ) : <p className="h-empty">The first full week closes the first page of the books.</p>}
      <p className="fin-note">Money counts when it moves: a film's costs land when it is greenlit, and its income arrives over the months after it opens.</p>

      <div className="fin-top">
        <section><h3 className="h-kicker">Owed to us</h3>{dueTable(owed, 'Nothing owed. Money comes in after a film opens.')}</section>
        <section><h3 className="h-kicker">Still to pay</h3>{dueTable(due, 'No campaigns waiting to be paid.')}</section>
      </div>

      <div className="fin-head"><h3 className="h-kicker">Who and what makes money</h3>{tabs(by, (v) => { setBy(v); setAll(false); }, [['genre', 'By genre'], ['star', 'By lead'], ['director', 'By director']], 'Group by')}</div>
      {rows.length ? (
        <>
          <table className="h-table num">
            <thead><tr><th>{by === 'genre' ? 'Genre' : by === 'star' ? 'Lead' : 'Director'}</th><th className="r">Films</th><th className="r">Lost money</th><th className="r">Cost</th><th className="r">Profit</th><th className="r">Per $100 spent</th><th>Best earner</th></tr></thead>
            <tbody>{(all ? rows : rows.slice(0, ROWS_SHOWN)).map((r) => (
              <tr key={r.id}><td>{by === 'genre' ? <b>{ctx.db.genres[r.id]?.name ?? r.id}</b> : <PersonLink id={r.id} />}</td><td className="r">{r.films}</td><td className="r">{r.losses || '—'}</td><td className="r">{money(r.cost)}</td><Cell v={r.profit} />
                <td className={`r${r.profit < 0 ? ' bad' : ''}`}>{r.cost > 0 ? `${r.profit < 0 ? '−' : ''}$${Math.round(Math.abs(100 * r.profit / r.cost))}` : '—'}</td><td>{r.best}</td></tr>
            ))}</tbody>
          </table>
          {rows.length > ROWS_SHOWN && <button className="h-btn ghost" onClick={() => setAll(!all)}>{all ? 'Show the top 10' : `Show all ${rows.length}`}</button>}
          <p className="fin-note">Finished films only, over each film's whole life.{by === 'star' ? ' A film counts for each of its leads.' : ''}</p>
        </>
      ) : <p className="h-empty">No film has finished its run yet.</p>}
    </div>
  );
}
