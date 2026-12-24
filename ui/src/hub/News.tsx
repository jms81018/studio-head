import { useMemo, useState, type ReactNode } from 'react';
import { absWeek, activeSources, fromAbsWeek, sourceCards, type Rumor } from '../../../engine';
import { dateLabel, personName } from '../game/format';
import { ctxOf, useGame } from '../game/store';
import { Portrait } from '../components/Portrait';
import { StudioLink } from './Industry';
import { PersonLink } from './Talent';

const WEEKS_SHOWN = 8;
const RUMORS_SHOWN = 30;
const KIND: Record<Rumor['kind'], string> = { set: 'Trouble on set', rival: 'Rival pictures', casting: 'Casting', behaviour: 'Who behaves', date: 'Release dates', award: 'Awards talk' };
const BEAT: Record<string, string> = { sets: 'sets', rivals: 'rival pictures', casting: 'casting', behaviour: 'who behaves', dates: 'schedules' };
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Turns the names of people and studios in a line of news into links to their pages. */
export function useLinked(): (text: string) => ReactNode {
  const db = useGame((g) => ctxOf(g)?.db);
  return useMemo(() => {
    const names = new Map<string, ReactNode>();
    if (db) {
      for (const s of Object.values(db.studios)) names.set(s.name, <StudioLink id={s.id} />);
      for (const p of [...Object.values(db.actors), ...Object.values(db.directors)]) names.set(personName(p), <PersonLink id={p.id} />);
    }
    if (!names.size) return (t: string) => t;
    const re = new RegExp(`(?<![\\p{L}])(${[...names.keys()].sort((a, b) => b.length - a.length).map(escape).join('|')})(?![\\p{L}])`, 'gu');
    return (text: string) => text.split(re).map((part, i) => (i % 2 ? <span key={i}>{names.get(part) ?? part}</span> : part));
  }, [db]);
}

/** A small picture of the first person a story names, when a pack has one. */
export function useNewsFace(): (text: string) => ReactNode {
  const db = useGame((g) => ctxOf(g)?.db);
  return useMemo(() => {
    const people = db ? [...Object.values(db.actors), ...Object.values(db.directors)].filter((p) => p.portrait) : [];
    if (!people.length) return () => null;
    const byName = new Map(people.map((p) => [personName(p), p]));
    const re = new RegExp(`(?<![\\p{L}])(${[...byName.keys()].sort((a, b) => b.length - a.length).map(escape).join('|')})(?![\\p{L}])`, 'u');
    return (text: string) => { const p = byName.get(re.exec(text)?.[1] ?? ''); return p ? <span className="news-face"><Portrait person={p} size={30} /></span> : null; };
  }, [db]);
}

/** Everything the trades have printed and everything the column has whispered, with who got it right. */
export function News() {
  const g = useGame();
  const [tab, setTab] = useState<'news' | 'gossip' | 'sources'>('news');
  const hasGossip = !!g.save!.gossip;
  const [source, setSource] = useState('');
  return (
    <div className="h-sheet h-page newspage">
      <div className="h-sheet-head">
        <h1>News and gossip</h1>
        <div className="ig-tabs inline">
          <button className={tab === 'news' ? 'on' : ''} onClick={() => setTab('news')}>The trades</button>
          {hasGossip && <button className={tab === 'gossip' ? 'on' : ''} onClick={() => setTab('gossip')}>Rumors</button>}
          {hasGossip && <button className={tab === 'sources' ? 'on' : ''} onClick={() => setTab('sources')}>Sources</button>}
        </div>
      </div>
      {tab === 'news' ? <Archive /> : tab === 'gossip' ? <Rumors source={source} setSource={setSource} /> : <Sources open={(id) => { setSource(id); setTab('gossip'); }} />}
    </div>
  );
}

function Archive() {
  const g = useGame();
  const face = useNewsFace();
  const ctx = ctxOf(g)!;
  const save = g.save!;
  const linked = useLinked();
  const [q, setQ] = useState('');
  const [studio, setStudio] = useState('');
  const [star, setStar] = useState(false);
  const [shown, setShown] = useState(WEEKS_SHOWN);
  const { weekly, years } = g.world.chronicle;
  const weeks = useMemo(() => {
    const s = ctx.db.studios[studio];
    const ours = studio === save.studioId ? [...save.films.map((f) => f.title), ...save.slate.map((p) => p.pitch.script.title)] : [];
    const wanted = s ? [s.name, s.shortName, ...ours] : [];
    const names = star ? (save.shortlist ?? []).map((id) => ctx.db.actors[id] ?? ctx.db.directors[id]).filter((p) => !!p).map((p) => personName(p!)) : [];
    const by = new Map<number, string[]>();
    for (const e of weekly) {
      if (e.kind !== 'headline') continue;
      if (q && !e.text.toLowerCase().includes(q.trim().toLowerCase())) continue;
      if (s && !wanted.some((w) => e.text.includes(w))) continue;
      if (star && !names.some((n) => e.text.includes(n))) continue;
      const k = absWeek(e.date);
      by.set(k, [...(by.get(k) ?? []), e.text]);
    }
    return [...by].sort((a, b) => b[0] - a[0]);
  }, [weekly, ctx.db, q, studio, star, save.films, save.slate, save.shortlist]);
  const older = [...years].sort((a, b) => b.year - a.year).filter((y) => y.highlights.length);
  const total = weeks.reduce((t, [, l]) => t + l.length, 0);
  return (
    <>
      <div className="newsbar h-filters">
        <input type="search" placeholder="Find a name or film" aria-label="Search the news" value={q} onChange={(e) => { setQ(e.target.value); setShown(WEEKS_SHOWN); }} />
        <label>About <select value={studio} onChange={(e) => { setStudio(e.target.value); setShown(WEEKS_SHOWN); }}>
          <option value="">everyone</option><option value={save.studioId}>us and our films</option>
          {Object.values(ctx.db.studios).filter((s) => s.id !== save.studioId).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select></label>
        <label><input type="checkbox" checked={star} onChange={(e) => setStar(e.target.checked)} /> ★ Shortlist</label>
        <span className="sub">{total} headline{total === 1 ? '' : 's'}</span>
      </div>
      <div className="newsweeks">
        {weeks.slice(0, shown).map(([w, lines]) => (
          <section key={w}><h3 className="h-kicker">{dateLabel(fromAbsWeek(w))}</h3>{lines.map((t, i) => <p key={i} style={{ overflow: 'hidden' }}>{face(t)}{linked(t)}</p>)}</section>
        ))}
      </div>
      {!weeks.length && <p className="h-empty">{weekly.length ? (star && !save.shortlist?.length ? 'Your shortlist is empty.' : 'Nothing matches.') : 'The first edition comes out next week.'}</p>}
      {weeks.length > shown && <button className="h-btn ghost" onClick={() => setShown(shown + 12)}>Older weeks</button>}
      {older.length > 0 && !q && !studio && !star && weeks.length <= shown && (
        <>
          <h3 className="h-kicker">Older years, the headlines kept</h3>
          <div className="newsweeks">{older.map((y) => <section key={y.year}><h3 className="h-kicker">{y.year}</h3>{y.highlights.map((t, i) => <p key={i}>{linked(t)}</p>)}</section>)}</div>
        </>
      )}
    </>
  );
}

type Standing = 'open' | 'called' | 'missed' | 'dropped';
const STANDING: Record<Standing, { label: string; tone: string }> = {
  open: { label: 'Open', tone: '' }, called: { label: 'Called it', tone: 'good' }, missed: { label: 'Got it wrong', tone: 'bad' }, dropped: { label: 'Never settled', tone: 'sub' },
};

function Rumors({ source, setSource }: { source: string; setSource: (id: string) => void }) {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const save = g.save!;
  const linked = useLinked();
  const [kind, setKind] = useState('');
  const [state, setState] = useState('');
  const [shown, setShown] = useState(RUMORS_SHOWN);
  const now = absWeek(save.date);
  const standing = (r: Rumor): Standing => r.settled ?? (now > r.settleBy ? 'dropped' : 'open');
  const all = save.gossip!.rumors;
  const rows = all.filter((r) => (!source || r.sourceId === source) && (!kind || r.kind === kind) && (!state || standing(r) === state)).sort((a, b) => b.week - a.week);
  const sources = [...new Set([...activeSources(ctx, save.date.year).map((s) => s.id), ...all.map((r) => r.sourceId)])];
  return (
    <>
      <div className="newsbar h-filters">
        <label>From <select value={source} onChange={(e) => setSource(e.target.value)}><option value="">every source</option>{sources.map((id) => <option key={id} value={id}>{ctx.db.gossip_sources[id]?.name ?? 'A source'}</option>)}</select></label>
        <label>About <select value={kind} onChange={(e) => setKind(e.target.value)}><option value="">everything</option>{Object.entries(KIND).map(([k, t]) => <option key={k} value={k}>{t.toLowerCase()}</option>)}</select></label>
        <label>Standing <select value={state} onChange={(e) => setState(e.target.value)}><option value="">any</option>{Object.entries(STANDING).map(([k, t]) => <option key={k} value={k}>{t.label.toLowerCase()}</option>)}</select></label>
        <span className="sub">{rows.length} of {all.length}</span>
      </div>
      {rows.length ? (
        <table className="h-table rumors">
          <thead><tr><th>Ran</th><th>Rumor</th><th>About</th><th>Source</th><th>Standing</th></tr></thead>
          <tbody>{rows.slice(0, shown).map((r) => {
            const s = standing(r);
            return (
              <tr key={r.id}>
                <td className="nm">{dateLabel(fromAbsWeek(r.week))}</td><td className="rumortext">{linked(r.text)}</td><td className="nm">{KIND[r.kind]}</td>
                <td className="nm"><button type="button" className="namelink" onClick={() => setSource(r.sourceId)}>{ctx.db.gossip_sources[r.sourceId]?.name ?? 'A source'}</button></td>
                <td className="nm"><b className={STANDING[s].tone}>{STANDING[s].label}</b>{s === 'open' && <div className="sub">within {Math.max(1, r.settleBy - now)} wk</div>}</td>
              </tr>
            );
          })}</tbody>
        </table>
      ) : <p className="h-empty">{all.length ? 'Nothing matches.' : 'The column has nothing yet. Give it a week.'}</p>}
      {rows.length > shown && <button className="h-btn ghost" onClick={() => setShown(shown + RUMORS_SHOWN)}>Older rumors</button>}
      <p className="fin-note">Settled rumors stay for about a year; after that only each source's score is kept.</p>
    </>
  );
}

function Sources({ open }: { open: (id: string) => void }) {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const cards = sourceCards(ctx, g.save!);
  const years = [...new Set(cards.flatMap((c) => c.years.map((y) => y.year)))].sort((a, b) => b - a).slice(0, 5);
  const score = (called: number, settled: number) => (settled ? `${called} of ${settled}` : '—');
  return (
    <>
      <table className="h-table num">
        <thead><tr><th>Source</th><th>Covers</th><th>Leanings</th><th className="r">Last 12 months</th>{years.map((y) => <th key={y} className="r">{y}</th>)}<th className="r">All time</th><th /></tr></thead>
        <tbody>{cards.map((c) => {
          const called = c.years.reduce((t, y) => t + y.called, 0), settled = c.years.reduce((t, y) => t + y.called + y.missed, 0);
          return (
            <tr key={c.source.id}>
              <td><b>{c.source.name}</b> <span className="sub">{c.source.outlet}</span><div className="sub">{c.source.bio}</div></td>
              <td>{c.source.beats.map((b) => BEAT[b] ?? b).join(', ')}</td>
              <td>{c.leanings.length ? c.leanings.map((l) => <div key={l.studio}>{l.lean > 0 ? 'soft on' : 'hard on'} {l.studio}</div>) : '—'}</td>
              <td className="r"><b>{score(c.recent.called, c.recent.settled)}</b></td>
              {years.map((y) => { const x = c.years.find((z) => z.year === y); return <td key={y} className="r">{x ? score(x.called, x.called + x.missed) : '—'}</td>; })}
              <td className="r">{score(called, settled)}</td>
              <td className="r"><button className="h-btn ghost" onClick={() => open(c.source.id)}>Rumors</button></td>
            </tr>
          );
        })}</tbody>
      </table>
      <p className="fin-note">A score counts only rumors that settled. Nobody prints how reliable a source is, and it drifts over the years, so the score is what you have to go on.</p>
    </>
  );
}
