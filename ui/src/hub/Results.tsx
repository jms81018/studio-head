import { minutesText, poolCharacter, promotable, studioPack } from '../../../engine';
import { FanArgument } from '../play/FanStrip';
import { posterFor } from '../../../engine';
import { useMemo, useState } from 'react';
import {
  allTimeRecords, historyFilms, recordLineage, RECORD_KINDS, seedHistoryFromPacks, yearsBetween, type FilmRecord, type RecordKind, type RecordRow,
} from '../../../engine';
import { dateLabel, money, personName } from '../game/format';
import { ctxOf, useGame } from '../game/store';
import { starOf } from './Hub';
import { drawnMade, drawnRecord, FilmPoster, posterOfRecord, PosterThumb } from '../design/art';
import { RecordBanner } from '../design/Banner';
import { FilmAwards } from './Awards';
import { EarnersTab, PeopleRecordsTab } from './PeopleRecords';
import { PersonLink } from './Talent';
import { Playbook, StoryReportCard } from './StoryReport';
import { hasTimeline, WorldTimeline } from './Timeline';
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
  // Older results have no cut; one that has it shows the income before it, then what the releasing studio kept.
  const cut = f.cut ?? 0, partners = f.rightsCut ?? 0, shared = f.partner?.share ?? 0, gross = (1 - cut) * (1 - partners) * (1 - shared), before = (theatrical + ancillary) / gross;
  const releaser = studio.producer?.releasedBy ? ctx.db.studios[studio.producer.releasedBy] : undefined;
  const money_in: BarRow[] = [
    { label: 'Domestic gross', sub: 'tickets sold at home', value: f.domestic ?? f.worldwide, display: money(f.domestic ?? f.worldwide), tone: 'soft' },
    { label: 'International gross', sub: 'tickets sold abroad', value: f.international ?? 0, display: money(f.international ?? 0), tone: 'soft' },
    { label: 'Theatrical rentals', sub: "the studio's share of tickets", value: theatrical / gross, display: money(theatrical / gross) },
    { label: 'Home video & TV', sub: 'arrives after the run', value: ancillary / gross, display: money(ancillary / gross), tone: 'hi' },
    ...(f.cut ? [{ label: 'Distributor\'s cut', sub: `${releaser?.shortName ?? releaser?.name ?? 'the distributor'} keeps ${Math.round(f.cut * 100)}%`, value: before * cut, display: `−${money(before * cut)}`, tone: 'neg' } as BarRow] : []),
    ...(partners ? [{ label: 'Rights partners', sub: `their ${Math.round(partners * 100)}% of what we earn`, value: before * (1 - cut) * partners, display: `−${money(before * (1 - cut) * partners)}`, tone: 'neg' } as BarRow] : []),
    ...(f.partner ? [{ label: 'Our partner’s share', sub: `${ctx.db.studios[f.partner.studioId]?.shortName ?? ctx.db.studios[f.partner.studioId]?.name ?? 'the partner'} takes ${Math.round(shared * 100)}%`, value: before * (1 - cut) * (1 - partners) * shared, display: `−${money(before * (1 - cut) * (1 - partners) * shared)}`, tone: 'neg' } as BarRow] : []),
    ...(f.costs ? ([
      { label: 'Script', value: f.costs.script, display: `−${money(f.costs.script)}`, tone: 'neg' },
      { label: 'Production', sub: 'the shoot', value: f.costs.production, display: `−${money(f.costs.production)}`, tone: 'neg' },
      { label: 'Talent fees', sub: 'director and cast', value: f.costs.fees, display: `−${money(f.costs.fees)}`, tone: 'neg' },
      { label: 'Marketing', value: f.costs.marketing, display: `−${money(f.costs.marketing)}`, tone: 'neg' },
    ] as BarRow[]) : []),
    ...(f.partner ? [{ label: 'Paid in by our partner', value: f.partner.paid, display: money(f.partner.paid) } as BarRow] : []),
    { label: f.partner ? 'Our cost' : 'Total cost', sub: 'script, shoot, fees, marketing', value: f.cost, display: money(f.cost), tone: 'neg' },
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
  const call = g.save!.fanCalls?.find((c) => c.filmId === f.id);
  return (
    <div className="h-sheet">
      <div className="h-sheet-head">
        <div>
          <div className="h-kicker">The books · {studio.name}</div>
          <h1 style={{ margin: 0 }}>{f.title}</h1>
          <div className="sub">{ctx.db.genres[f.genre]?.name}{f.rating ? ` · rated ${f.rating}` : ''}{f.minutes ? ` · ${minutesText(f.minutes)}` : ''} · opened {dateLabel(f.release)} · {leads.map((a, i) => <span key={a.id}>{i > 0 && ', '}<PersonLink id={a.id} /></span>)}</div>
        </div>
        <button className="h-btn ghost" onClick={() => g.setView({ kind: 'hub' })}>Back to the office</button>
      </div>
      <div className="ig-grid">
        <section style={{ display: 'flex', gap: 18, alignItems: 'flex-start' }}>
          <FilmPoster title={f.title} genreId={f.genre} year={f.release.year} studio={studio.name} cast={leads} director={ctx.db.directors[f.directorId]} rating={f.rating ?? "PG"} width={170} poster={posterFor(ctx.db, f)} />
          <div>
            <h3>Worldwide</h3>
            <div className="ig-big"><CountUp value={f.worldwide} format={money} /></div>
            <p className="sub" style={{ margin: '2px 0 12px' }}>Opened to {money(f.openingWeekend)}{rank ? ` · No. ${rank} of ${f.release.year} so far` : ''}</p>
            <span className="ig-verdict" style={{ color: ok ? 'var(--good)' : 'var(--bad)' }}>{f.verdict}</span>
            {f.prize && <p style={{ marginTop: 10 }}><b>Won the {f.prize}</b></p>}
            <p className="sub" style={{ marginTop: 10 }}>Return on cost: {f.roi.toFixed(2)}×</p>
          </div>
        </section>
        <section>
          <h3>Week by week, domestic</h3>
          {f.weekly?.length ? <WeekColumns values={f.weekly.slice(0, 16)} /> : <p className="sub">No weekly figures for this film.</p>}
          {f.weekly && f.weekly.length > 1 && <p className="sub">Second weekend held {pct((f.weekly[1] ?? 0) / Math.max(1, f.weekly[0]!))} of the first.</p>}
          {f.legs !== undefined && (
            <p className="sub">Legs {f.legs.toFixed(1)}× the opening weekend{f.legs * (f.front ?? 1) < 2.5 ? ': word of mouth killed it.' : f.legs * (f.front ?? 1) > 4 ? ': word of mouth carried it.' : '.'}</p>
          )}
          {f.reviews && f.reviews.length > 0 && (
            <>
              <h3 style={{ marginTop: 14 }}>The critics</h3>
              <ul className="ig-reviews">
                {f.reviews.map((v) => {
                  const c = ctx.db.critics[v.criticId];
                  return <li key={v.criticId} className={v.score >= 70 ? 'good' : v.score < 45 ? 'bad' : ''}><b>{v.score}</b> “{v.quote}” <span className="sub">— {c ? `${c.name}, ${c.outlet}` : 'a critic'}</span></li>;
                })}
              </ul>
            </>
          )}
        </section>
        <CharacterCast filmId={f.id} />
        <section>
          <h3>Money in, money out</h3>
          <Bars rows={money_in} />
          {saved && <p className="sub" style={{ marginTop: 6 }}>It lost money in theaters. Home video and TV turned it into a profit.</p>}
        </section>
        <section>
          <h3>Reception</h3>
          <Bars rows={scores} max={100} />
          {f.id && <FilmAwards filmId={f.id} />}
          {f.why && f.why.length > 0 && (
            <>
              <h3 style={{ marginTop: 14 }}>Why it went this way</h3>
              <ul className="ig-why">{f.why.map((w, i) => <li key={i} style={{ color: w.tone === 'bad' ? 'var(--bad)' : 'var(--good)' }}>{w.text}</li>)}</ul>
            </>
          )}
          {f.shoot && f.shoot.length > 0 && (
            <>
              <h3 style={{ marginTop: 14 }}>On set</h3>
              <ul className="ig-notes">{f.shoot.map((t, i) => <li key={i} className="plain">{t}</li>)}</ul>
            </>
          )}
          {call && <><h3 style={{ marginTop: 14 }}>The argument over the cast</h3><p className="fanarg"><FanArgument fan={call} right={call.right} character={poolCharacter(ctx, g.save!, call.characterId)?.name ?? 'the part'} /></p></>}
          {f.told && <><h3 style={{ marginTop: 14 }}>The story</h3><StoryReportCard told={f.told} /></>}
          {f.notes && f.notes.length > 0 && (
            <>
              <h3 style={{ marginTop: 14 }}>Behind the scenes</h3>
              <ul className="ig-notes">{f.notes.map((n, i) => <li key={i} className={n.tone}>{n.text}</li>)}</ul>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

type Tab = 'topWorldwide' | 'topOpening' | 'topCritic' | 'topAudience' | 'biggestFlops' | 'numberOnes' | 'lineage' | 'people' | 'earners' | 'ours' | 'world' | 'playbook';
const TABS: [Tab, string][] = [
  ['topWorldwide', 'Worldwide'], ['topOpening', 'Openings'], ['topCritic', 'Critics'], ['topAudience', 'Audiences'], ['biggestFlops', 'Flops'], ['numberOnes', 'No. 1 by year'],
  ['lineage', 'Record lineage'], ['people', 'People and studios'], ['earners', 'Top earners'], ['ours', 'Our films'], ['world', 'Timeline'], ['playbook', 'Playbook'],
];

/** Tabs with a layout of their own. */
const BOOKS = ['lineage', 'people', 'earners', 'ours', 'world', 'playbook'] as const;
const isBook = (t: Tab): t is (typeof BOOKS)[number] => (BOOKS as readonly string[]).includes(t);

/** All-time records: the history book, as infographic bars. Your films are highlighted. */
export function Records({ initialTab = 'topWorldwide' }: { initialTab?: Tab }) {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const save = g.save!;
  const [tab, setTab] = useState<Tab>(initialTab);
  const [adjusted, setAdjusted] = useState(true);
  const recs = useMemo(() => {
    const book = seedHistoryFromPacks(ctx.db, save.startYear);
    book.films.push(...g.world.films);
    return allTimeRecords(ctx.cfg, book, { limit: 15, adjustToYear: adjusted ? save.date.year : undefined });
  }, [ctx, g.world.films, save.startYear, save.date.year, adjusted]);
  const rows: RecordRow[] = isBook(tab) ? [] : tab === 'numberOnes' ? [...recs.numberOnes].reverse().slice(0, 15) : recs[tab];
  const isScore = tab === 'topCritic' || tab === 'topAudience';
  const name = (r: FilmRecord) => ctx.db.studios[r.studioId]?.shortName ?? 'Indie';
  const holder = tab === 'topWorldwide' || tab === 'topOpening' || isScore ? rows[0] : undefined;
  const bars: BarRow[] = rows.map((r) => ({
    label: <><PosterThumb db={ctx.db} poster={posterOfRecord(ctx.db, r.film)} film={drawnRecord(r.film)} /><b>{r.film.title}</b> {r.film.studioId === save.studioId && '★'}</>,
    sub: `${r.film.year} · ${name(r.film)} · ${ctx.db.genres[r.film.genre]?.name ?? ''}`,
    value: Math.abs(r.value),
    display: isScore ? r.value : money(r.value),
    tone: r.film.studioId === save.studioId ? 'hi' : tab === 'biggestFlops' ? 'neg' : 'soft',
  }));
  return (
    <div className="h-sheet">
      <div className="h-sheet-head">
        <div><div className="h-kicker">The history book</div><h1 style={{ margin: 0 }}>All-time records</h1></div>
        <button className="h-btn ghost" onClick={() => g.setView({ kind: 'hub' })}>Back to the office</button>
      </div>
      {holder && <RecordBanner kick={`${TABS.find(([k]) => k === tab)![1]}: ${adjusted && !isScore ? `the record, at ${save.date.year} ticket prices` : 'the record'}`} title={holder.film.title}
        figure={isScore ? String(holder.value) : money(holder.value)} star={starOf(ctx, save, holder.film)} year={holder.film.year}>
        {name(holder.film)}, {holder.film.year}. {rows[1] && <>Next is {rows[1].film.title} with {isScore ? rows[1].value : money(rows[1].value)}.</>}
      </RecordBanner>}
      <div className="ig-tabs">
        {TABS.filter(([k]) => (k !== 'world' || hasTimeline(save, g.world)) && (k !== 'playbook' || g.base?.cfg.story.score.enabled)).map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
        {!isBook(tab) && <label style={{ marginLeft: 'auto' }}><input type="checkbox" checked={adjusted} onChange={(e) => setAdjusted(e.target.checked)} /> At {save.date.year} ticket prices</label>}
      </div>
      {tab === 'people' ? <PeopleRecordsTab /> : tab === 'earners' ? <EarnersTab /> : tab === 'lineage' ? <Lineage /> : tab === 'ours' ? <OurFilms /> : tab === 'playbook' ? <Playbook /> : tab === 'world' ? <WorldTimeline /> : <Bars key={tab + adjusted} rows={bars} wide />}
      {tab !== 'people' && tab !== 'earners' && tab !== 'world' && <p className="sub" style={{ marginTop: 10 }}>★ and yellow bars are your studio's films. {g.world.films.length + Object.values(ctx.db.films).filter((f) => f.year < save.startYear).length} films in the book.</p>}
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
              <span className="who"><PosterThumb db={ctx.db} poster={posterOfRecord(ctx.db, r.film)} film={drawnRecord(r.film)} /><b>{r.film.title}</b>{mine && ' ★'}<br /><span className="sub">{studio(r.film)}{lead(r.film) && ` · ${lead(r.film)}`}{r.previous && ` · took it from ${r.previous.title}`}</span></span>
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

/** Every film the studio has released, newest first; each opens its books. */
function OurFilms() {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const films = [...g.save!.films].reverse();
  if (!films.length) return <p className="sub">No films released yet.</p>;
  const total = films.reduce((s, f) => s + f.profit, 0);
  return (
    <table className="ig-films">
      <thead><tr><th>Film</th><th>Opened</th><th>Critics</th><th>Audiences</th><th>Worldwide</th><th>Profit</th></tr></thead>
      <tbody>
        {films.map((f, i) => (
          <tr key={f.id ?? `${f.title}-${i}`} className={f.id ? 'link' : ''} onClick={() => f.id && g.setView({ kind: 'results', filmId: f.id })}>
            <td><PosterThumb db={ctx.db} poster={posterFor(ctx.db, f)} film={drawnMade(f, g.save!.studioId)} /><b>{f.title}</b><div className="sub">{ctx.db.genres[f.genre]?.name} · {f.verdict}</div></td>
            <td>{dateLabel(f.release)}</td><td>{f.criticScore}</td><td>{f.audienceScore}</td><td>{money(f.worldwide)}</td>
            <td className={f.profit >= 0 ? 'good' : 'bad'}>{money(f.profit)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot><tr><td colSpan={5}>{films.length} film{films.length === 1 ? '' : 's'}, lifetime</td><td className={total >= 0 ? 'good' : 'bad'}>{money(total)}</td></tr></tfoot>
    </table>
  );
}

/** Who played whom, and the way back for anyone worth a second film. */
function CharacterCast({ filmId }: { filmId?: string | undefined }) {
  const g = useGame();
  const ctx = ctxOf(g)!, save = g.save!;
  const film = filmId ? g.world.films.find((x) => x.id === `${studioPack(save.studioId)}:film.${save.saveSeed}-${filmId}`) : undefined;
  const cast = film?.credits.filter((c) => c.role !== 'director' && c.as) ?? [];
  const [note, setNote] = useState('');
  if (!film || !cast.length) return null;
  const can = new Set(promotable(save, film));
  const open = (id: string) => g.setView({ kind: 'characters', characterId: id });
  return (
    <section>
      <h3>Who played whom</h3>
      <table className="kv"><tbody>{cast.map((c) => {
        const id = c.characterId ?? save.characters?.made.find((m) => m.from?.filmId === film.id && m.from.as === c.as)?.id;
        return <tr key={c.personId}><td>{id ? <button type="button" className="namelink" onClick={() => open(id)}>{c.as}</button> : c.as}</td><td><PersonLink id={c.personId} />{can.has(c.as!) && <> <button type="button" className="h-btn ghost" title="Add them to your characters, so they can be in other films" onClick={() => { try { open(g.promote(film.id, c.as!)); } catch (e) { setNote((e as Error).message); } }}>Keep the character</button></>}</td></tr>;
      })}</tbody></table>
      {note && <em className="ed-err" role="alert">{note}</em>}
    </section>
  );
}
