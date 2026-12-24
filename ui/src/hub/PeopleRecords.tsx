import { useMemo, useState } from 'react';
import {
  YOU, isMoneyRecord, peopleLedger, recordDate, recordPhrase, recordValueText, recordWatch, RECORD_GROUPS, type PeopleLedger, type PeopleRecord, type RecordGroup,
} from '../../../engine';
import { Portrait } from '../components/Portrait';
import { money } from '../game/format';
import { ctxOf, useGame } from '../game/store';
import { PersonLink } from './Talent';

/** The people's record book for the running game, through this week. */
export function useLedger(): PeopleLedger {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const save = g.save!;
  return useMemo(() => peopleLedger(ctx, g.world, save), [ctx, g.world, save]);
}

/** "1977" or "1977–1981". */
const years = (a: number, b: number) => (recordDate(a).year === recordDate(b).year ? `${recordDate(a).year}` : `${recordDate(a).year}–${recordDate(b).year}`);

type Holder = PeopleRecord['holder'];
const HOLDERS: [Holder, string][] = [['actor', 'Actors'], ['director', 'Directors'], ['producer', 'Producers'], ['studio', 'Studios']];

function Who({ id, size = 26 }: { id: string; size?: number }) {
  const g = useGame();
  const db = ctxOf(g)!.db;
  const p = db.actors[id] ?? db.directors[id] ?? db.executives[id];
  if (id === YOU) return <span className="who"><PersonLink id={id} /></span>;
  if (p) return <span className="who"><Portrait person={p} size={size} /><PersonLink id={id} /></span>;
  return <span className="who"><button className="namelink" onClick={(e) => { e.stopPropagation(); g.setView({ kind: 'studio', studioId: id }); }}>{db.studios[id]?.name ?? 'An independent'}</button></span>;
}

/** Records people and studios hold: who has each one, who they took it from, and everyone who ever held it. */
export function PeopleRecordsTab() {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const save = g.save!;
  const led = useLedger();
  const [holder, setHolder] = useState<Holder>('actor');
  const [group, setGroup] = useState<RecordGroup>('all');
  const [picked, setPicked] = useState<string | null>(null);
  const grp = holder === 'studio' || holder === 'producer' ? 'all' : group;
  const defs = led.defs.filter((d) => d.holder === holder);
  const def = defs.find((d) => d.id === picked) ?? defs[0];
  const film = (id?: string) => (id ? g.world.films.find((f) => f.id === id)?.title ?? ctx.db.films[id]?.title : undefined);
  const when = (w: number) => recordDate(w).year;
  const span = (r: { from: number; until?: number }) => (r.until === undefined ? `${when(r.from)}, still stands` : years(r.from, r.until));
  if (!def) return <p className="sub">This universe keeps no records for them.</p>;
  const line = [...led.lineage(def.id, grp)].reverse();
  const paid = def.measure === 'fee' || def.measure === 'fee_year';
  const shown = (id: string) => id === save.studioId || id === (save.player?.personId ?? YOU);
  return (
    <div className="precs">
      <div className="lineage-pick">
        {HOLDERS.filter(([k]) => led.defs.some((d) => d.holder === k)).map(([k, l]) => <button key={k} className={`h-btn ${holder === k ? 'primary' : 'ghost'}`} onClick={() => { setHolder(k); setPicked(null); }}>{l}</button>)}
        {holder !== 'studio' && holder !== 'producer' && <span className="prec-groups">{RECORD_GROUPS.map((x) => <button key={x.id} className={`h-btn ${group === x.id ? 'primary' : 'ghost'}`} onClick={() => setGroup(x.id)}>{x.label}</button>)}</span>}
      </div>
      <div className="prec-cols">
        <div className="well"><table className="h-table num prec-table">
          <thead><tr><th>Record</th><th>Holder</th><th className="r">Mark</th><th>Since</th><th>Taken from</th></tr></thead>
          <tbody>{defs.map((d) => {
            const r = led.standing(d.id, grp);
            return <tr key={d.id} className={`link ${d.id === def.id ? 'sel' : ''} ${r && shown(r.id) ? 'you' : ''}`} onClick={() => setPicked(d.id)}>
              <td><b>{d.label}</b></td>
              <td>{r ? <Who id={r.id} /> : <span className="sub">Nobody yet</span>}</td>
              <td className="r"><b>{r ? recordValueText(d, r.value) : '—'}</b></td><td>{r ? when(r.from) : ''}</td>
              <td>{r?.previous ? <Who id={r.previous.id} size={20} /> : ''}</td>
            </tr>;
          })}</tbody>
        </table><RecordWatch /></div>
        <section className="pn prec-line">
          <h3 className="bar">{def.label}<small>{line.length} holder{line.length === 1 ? '' : 's'}</small></h3>
          <div className="well">{line.map((r) => {
            const held = Math.floor(((r.until ?? save.date.year * 52 + save.date.week - 1) - r.from) / 52);
            return <div key={`${r.id}${r.from}`} className={`prec-reign ${r.until ? '' : 'on'}`}>
              <Who id={r.id} size={30} />
              <div><b>{recordValueText(def, r.value)}</b><span className="sub">{span(r)} · {held < 1 ? 'under a year' : `${held} yr${held > 1 ? 's' : ''}`}
                {film(r.filmId) && ` · ‘${film(r.filmId)}’`}{r.previous && ` · beat ${recordValueText(def, r.previous.value)}`}</span></div>
            </div>;
          })}</div>
          <h3 className="bar">Best marks</h3>
          <table className="h-chart num"><tbody>{led.top(def.id, grp, 8).map((x, i) => <tr key={x.id}><td>{i + 1}</td><td><Who id={x.id} size={18} /></td><td className="r">{recordValueText(def, x.value)}</td></tr>)}</tbody></table>
        </section>
      </div>
      <p className="sub">Counted since {paid ? `${save.startYear}, when this game began` : led.firstYear}{!paid && ', the first year in the history book, so earlier work is missing from career totals'}.
        {def.measure === 'weekend' ? ` Every film in theaters that weekend, added up${save.startYear > led.firstYear ? `; before ${save.startYear} the book only has openings` : ''}.` : ''}
        {def.measure === 'streak' ? ` A hit takes at least ${def.hitAt} times its budget worldwide.` : ''}
        {['career', 'year', 'streak'].includes(def.measure) ? ' A film counts once its run is over.' : ''}{isMoneyRecord(def) ? ' Money in the dollars of the day.' : ''}{paid ? ' Pay as reported by the trades.' : ''}</p>
    </div>
  );
}

/** A year's highest paid, and the people whose films took the most. */
export function EarnersTab() {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const save = g.save!;
  const led = useLedger();
  const [year, setYear] = useState(save.date.year);
  const [holder, setHolder] = useState<'actor' | 'director'>('actor');
  const [group, setGroup] = useState<RecordGroup>('all');
  const keep = (id: string) => id in (holder === 'actor' ? ctx.db.actors : ctx.db.directors);
  const first = led.firstYear || save.startYear;
  const list = (what: 'pay' | 'gross', title: string, note: string, empty: string) => {
    const rows = led.yearList(what, year, group, keep, 12);
    const max = rows[0]?.value ?? 1;
    return <section className="pn"><h3 className="bar">{title}<small>{note}</small></h3>
      {rows.length ? <table className="h-chart num earners"><tbody>{rows.map((r, i) => <tr key={r.id}><td>{i + 1}</td><td><Who id={r.id} size={24} /></td>
        <td className="ebar"><span className="goalbar"><i style={{ width: `${(100 * r.value) / max}%` }} /></span></td><td className="r"><b>{money(r.value)}</b></td></tr>)}</tbody></table> : <p className="story">{empty}</p>}</section>;
  };
  return (
    <div>
      <div className="lineage-pick">
        <button className="h-btn ghost" disabled={year <= first} onClick={() => setYear(year - 1)} aria-label="Year before">←</button>
        <select value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Year">{Array.from({ length: save.date.year - first + 1 }, (_, i) => save.date.year - i).map((y) => <option key={y}>{y}</option>)}</select>
        <button className="h-btn ghost" disabled={year >= save.date.year} onClick={() => setYear(year + 1)} aria-label="Year after">→</button>
        {(['actor', 'director'] as const).map((k) => <button key={k} className={`h-btn ${holder === k ? 'primary' : 'ghost'}`} onClick={() => setHolder(k)}>{k === 'actor' ? 'Actors' : 'Directors'}</button>)}
        <span className="prec-groups">{RECORD_GROUPS.map((x) => <button key={x.id} className={`h-btn ${group === x.id ? 'primary' : 'ghost'}`} onClick={() => setGroup(x.id)}>{x.label}</button>)}</span>
      </div>
      <div className="earner-cols">
        {list('pay', `Highest paid, ${year}`, 'reported fees, by release year', year < save.startYear ? `Nobody wrote down what people were paid before ${save.startYear}.` : 'No films have opened yet this year.')}
        {list('gross', `Top earners at the box office, ${year}`, 'worldwide, finished runs', 'No film from this year has finished its run yet.')}
      </div>
    </div>
  );
}

/** The column keeps an eye on career records: who is closing in, and on whom. */
export function RecordWatch() {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const rows = useMemo(() => recordWatch(ctx, g.world, g.save!), [ctx, g.world, g.save]);
  if (!rows.length) return null;
  const name = (id: string) => (id === YOU || (ctx.db.actors[id] ?? ctx.db.directors[id] ?? ctx.db.executives[id]) ? <PersonLink id={id} /> : <b>{ctx.db.studios[id]?.name}</b>);
  return <div className="rec-watch"><h4>Record watch</h4>{rows.map((r) => <p key={r.id + r.holderId}>{name(r.id)} {r.text} {name(r.holderId)}.</p>)}</div>;
}

/** Records on a person's page: standing ones as badges, then the ones they used to hold. */
export function RecordBadges({ id }: { id: string }) {
  const g = useGame();
  const led = useLedger();
  const held = led.held(id);
  if (!held.length) return null;
  const now = held.filter((h) => h.standing);
  const past = held.filter((h) => !h.standing).slice(0, 4);
  return (
    <section className="pn">
      <h3 className="bar">Records<small>{now.length ? `${now.length} standing` : 'none standing'}</small></h3>
      <div className="rec-badges">
        {now.map((h) => <button key={h.def.id + h.group} className="rec-badge" onClick={() => g.setView({ kind: 'records', tab: 'people' })}><b>{recordPhrase(h.def, h.group)}</b><span>{recordValueText(h.def, h.reign.value)}, since {recordDate(h.reign.from).year}</span></button>)}
        {past.map((h) => <p key={h.def.id + h.group} className="sub">Held the {recordPhrase(h.def, h.group)}, {years(h.reign.from, h.reign.until!)}</p>)}
      </div>
    </section>
  );
}
