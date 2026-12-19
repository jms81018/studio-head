import { useMemo, useState } from 'react';
import {
  allTimeRecords, historyFilms, recordLineage, RECORD_KINDS, seedHistoryFromPacks, yearsBetween, type FilmRecord, type RecordKind, type RecordRow,
} from '../../../engine';
import { dateLabel, money, personName } from '../game/format';
import { ctxOf, useGame } from '../game/store';
import { FilmPoster } from '../design/art';
import { Bars, CountUp, WeekColumns, type BarRow } from '../design/widgets';

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** A finished film's books, as infographic bars. */
export function FilmResults({ filmId }: { filmId: string }) {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const save = g.save!;
  const f = save.films.find((x) => x.id === filmId);
  if (!f) return <div className="h-sheet"><p>That film's books aren't open yet.</p><button className="h-btn ghost" onClick={() => g.setView({ kind: 'hub' })}>Back</button></div>;
  const studio = ctx.db.studios[save.studioId]!;
  const leads = f.leadIds.map((id) => ctx.db.actors[id]!).filter(Boolean);
  const theatrical = f.theatrical ?? f.worldwide * 0.5;
  const ancillary = f.ancillary ?? 0;
  const money_in: BarRow[] = [
    { label: 'Domestic gross', sub: 'tickets sold at home', value: f.domestic ?? f.worldwide, display: money(f.domestic ?? f.worldwide), tone: 'soft' },
    { label: 'International gross', sub: 'tickets sold abroad', value: f.international ?? 0, display: money(f.international ?? 0), tone: 'soft' },
    { label: 'Theatrical rentals', sub: "the studio's share of tickets", value: theatrical, display: money(theatrical) },
    { label: 'Home video & TV', sub: 'arrives after the run', value: ancillary, display: money(ancillary), tone: 'hi' },
    { label: 'Total cost', sub: 'script, shoot, fees, marketing', value: f.cost, display: money(f.cost), tone: 'neg' },
    { label: f.profit >= 0 ? 'Profit' : 'Loss', value: f.profit, display: money(f.profit), tone: f.profit >= 0 ? 'hi' : 'neg', big: true },
  ];
  const scores: BarRow[] = [
    { label: 'Critics', value: f.criticScore, display: f.criticScore, tone: f.criticScore >= 60 ? 'hi' : 'soft' },
    { label: 'Audiences', value: f.audienceScore, display: f.audienceScore, tone: f.audienceScore >= 60 ? 'hi' : 'soft' },
    { label: 'Legacy', sub: 'points toward the studio legacy', value: f.legacy, display: f.legacy },
  ];
  // Where it sits in its year (all studios).
  const year = g.world.films.filter((r) => r.year === f.release.year).map((r) => r.domestic + r.international).sort((a, b) => b - a);
  const rank = year.findIndex((v) => v <= f.worldwide) + 1;
  const saved = theatrical < f.cost && f.profit >= 0;
  const ok = f.profit >= 0;
  return (
    <div className="h-sheet tex">
      <div className="h-sheet-head">
        <div>
          <div className="h-kicker">The books · {studio.name}</div>
          <h1 style={{ margin: 0 }}>{f.title}</h1>
          <div className="sub">{ctx.db.genres[f.genre]?.name} · opened {dateLabel(f.release)} · {leads.map(personName).join(', ')}</div>
        </div>
        <button className="h-btn ghost" onClick={() => g.setView({ kind: 'hub' })}>Back to the office</button>
      </div>
      <div className="ig-grid">
        <section style={{ display: 'flex', gap: 18, alignItems: 'flex-start' }}>
          <FilmPoster title={f.title} genreId={f.genre} year={f.release.year} studio={studio.name} cast={leads} director={ctx.db.directors[f.directorId]} width={170} />
          <div>
            <h3>Worldwide</h3>
            <div className="ig-big"><CountUp value={f.worldwide} format={money} /></div>
            <p className="sub" style={{ margin: '2px 0 12px' }}>Opened to {money(f.openingWeekend)}{rank ? ` · No. ${rank} of ${f.release.year} so far` : ''}</p>
            <span className="ig-verdict" style={{ color: ok ? 'var(--good)' : 'var(--bad)' }}>{f.verdict}</span>
            <p className="sub" style={{ marginTop: 10 }}>Return on cost: {f.roi.toFixed(2)}×</p>
          </div>
        </section>
        <section>
          <h3>Week by week, domestic</h3>
          {f.weekly?.length ? <WeekColumns values={f.weekly.slice(0, 16)} /> : <p className="sub">No weekly figures for this film.</p>}
          {f.weekly && f.weekly.length > 1 && <p className="sub">Second weekend held {pct((f.weekly[1] ?? 0) / Math.max(1, f.weekly[0]!))} of the first.</p>}
        </section>
        <section>
          <h3>Money in, money out</h3>
          <Bars rows={money_in} />
          {saved && <p className="sub" style={{ marginTop: 6 }}>It lost money in theaters. Home video and TV turned it into a profit.</p>}
        </section>
        <section>
          <h3>Reception</h3>
          <Bars rows={scores} max={100} />
          {f.why && f.why.length > 0 && (
            <>
              <h3 style={{ marginTop: 14 }}>Why it went this way</h3>
              <ul className="ig-why">{f.why.map((w, i) => <li key={i} style={{ color: w.tone === 'bad' ? 'var(--bad)' : 'var(--good)' }}>{w.text}</li>)}</ul>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

type Tab = 'topWorldwide' | 'topOpening' | 'topCritic' | 'topAudience' | 'biggestFlops' | 'numberOnes' | 'lineage';
const TABS: [Tab, string][] = [
  ['topWorldwide', 'Worldwide'], ['topOpening', 'Openings'], ['topCritic', 'Critics'], ['topAudience', 'Audiences'], ['biggestFlops', 'Flops'], ['numberOnes', 'No. 1 by year'],
  ['lineage', 'Record lineage'],
];

/** All-time records: the history book, as infographic bars. Your films are highlighted. */
export function Records() {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const save = g.save!;
  const [tab, setTab] = useState<Tab>('topWorldwide');
  const [adjusted, setAdjusted] = useState(true);
  const recs = useMemo(() => {
    const book = seedHistoryFromPacks(ctx.db, save.startYear);
    book.films.push(...g.world.films);
    return allTimeRecords(ctx.cfg, book, { limit: 15, adjustToYear: adjusted ? save.date.year : undefined });
  }, [ctx, g.world.films, save.startYear, save.date.year, adjusted]);
  const rows: RecordRow[] = tab === 'lineage' ? [] : tab === 'numberOnes' ? [...recs.numberOnes].reverse().slice(0, 15) : recs[tab];
  const isScore = tab === 'topCritic' || tab === 'topAudience';
  const name = (r: FilmRecord) => ctx.db.studios[r.studioId]?.shortName ?? 'Indie';
  const bars: BarRow[] = rows.map((r) => ({
    label: <><b>{r.film.title}</b> {r.film.studioId === save.studioId && '★'}</>,
    sub: `${r.film.year} · ${name(r.film)} · ${ctx.db.genres[r.film.genre]?.name ?? ''}`,
    value: Math.abs(r.value),
    display: isScore ? r.value : money(r.value),
    tone: r.film.studioId === save.studioId ? 'hi' : tab === 'biggestFlops' ? 'neg' : 'soft',
  }));
  return (
    <div className="h-sheet tex">
      <div className="h-sheet-head">
        <div><div className="h-kicker">The history book</div><h1 style={{ margin: 0 }}>All-time records</h1></div>
        <button className="h-btn ghost" onClick={() => g.setView({ kind: 'hub' })}>Back to the office</button>
      </div>
      <div className="ig-tabs">
        {TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
        {tab !== 'lineage' && <label style={{ marginLeft: 'auto', fontFamily: 'var(--f-head)' }}><input type="checkbox" checked={adjusted} onChange={(e) => setAdjusted(e.target.checked)} /> In {save.date.year} dollars</label>}
      </div>
      {tab === 'lineage' ? <Lineage /> : <Bars key={tab + adjusted} rows={bars} wide />}
      <p className="sub" style={{ marginTop: 10 }}>★ and red bars are your studio's films. {g.world.films.length + Object.values(ctx.db.films).filter((f) => f.year < save.startYear).length} films in the book.</p>
    </div>
  );
}

/** Who held each record, from when, and for how long. Records are kept in the dollars of the day. */
function Lineage() {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const save = g.save!;
  const [kind, setKind] = useState<RecordKind>('opening');
  const [genre, setGenre] = useState('');
  const films = historyFilms(ctx.db, g.world, save.startYear);
  const reigns = useMemo(() => recordLineage(films, kind, genre ? (f) => f.genre === genre : undefined), [films, kind, genre]);
  const meta = RECORD_KINDS.find((k) => k.kind === kind)!;
  const max = Math.max(1, ...reigns.map((r) => r.value));
  const studio = (f: FilmRecord) => ctx.db.studios[f.studioId]?.shortName ?? 'Indie';
  const lead = (f: FilmRecord) => {
    const c = f.credits.find((x) => x.role === 'lead' || x.role === 'voice');
    const p = c ? ctx.db.actors[c.personId] : undefined;
    return p ? personName(p) : '';
  };
  return (
    <div className="lineage">
      <div className="lineage-pick">
        <select value={kind} onChange={(e) => setKind(e.target.value as RecordKind)} aria-label="Record">
          {RECORD_KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}
        </select>
        <select value={genre} onChange={(e) => setGenre(e.target.value)} aria-label="Genre">
          <option value="">All genres</option>
          {Object.values(ctx.db.genres).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        <span className="sub">{reigns.length} holders since {reigns[0]?.film.year ?? '—'}. Money in the dollars of the day, as the trades kept it.</span>
      </div>
      <ol className="lineage-list">
        {[...reigns].reverse().map((r) => {
          const held = yearsBetween(r.from, r.until ?? save.date);
          const mine = r.film.studioId === save.studioId;
          return (
            <li key={r.film.id} className={`${mine ? 'mine' : ''} ${r.until ? '' : 'standing'}`}>
              <span className="yr">{r.film.year}</span>
              <span className="who"><b>{r.film.title}</b>{mine && ' ★'}<br /><span className="sub">{studio(r.film)}{lead(r.film) && ` · ${lead(r.film)}`}{r.previous && ` · took it from ${r.previous.title}`}</span></span>
              <span className="bar"><i style={{ width: `${Math.max(4, (r.value / max) * 100)}%` }} /></span>
              <span className="val">{meta.money ? money(r.value) : r.value}</span>
              <span className="held">{r.until ? `held ${held < 1 ? 'under a year' : `${held} yr${held > 1 ? 's' : ''}`}` : `standing · ${held < 1 ? 'new' : `${held} yr${held > 1 ? 's' : ''}`}`}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
