import { useMemo, useState } from 'react';
import { filmLink, fromAbsWeek, HOMEWORK, playContext, poolCharacter, promisePeople, canonOf, setupsFor, absWeek, timeline, timelineProblems, tvOn, type Homework } from '../../../engine';
import { dateLabel } from '../game/format';
import { ctxOf, useGame } from '../game/store';

/** Every film and season with a pool character in it, in order: who carries over, what is still open, and what a late date would break. */
export function UniversePage() {
  const g = useGame();
  const ctx = playContext(ctxOf(g)!, g.save!), save = g.save!;
  const [who, setWho] = useState('');
  const [error, setError] = useState('');
  const all = useMemo(() => timeline(ctx, save, g.world), [g.base, save, g.world]);
  if (!tvOn(ctx)) return <div className="h-sheet h-page"><p className="h-empty">There is no television in this game.</p></div>;
  const name = (id: string) => poolCharacter(ctx, save, id)?.name ?? 'Someone';
  const people = [...new Set(all.flatMap((e) => e.characters))].sort((a, b) => name(a).localeCompare(name(b)));
  const rows = all.filter((e) => !who || e.characters.includes(who)).reverse();
  const coming = save.slate.filter((p) => !p.result && p.cast.some((c) => c.characterId));
  const open = canonOf(save).promises.filter((p) => p.state === 'open' && (!who || promisePeople(save, p).includes(who)));
  const problems = timelineProblems(ctx, save);
  const on = ctx.cfg.tv.links.enabled;
  return (
    <div className="h-sheet h-page universepage">
      <div className="h-sheet-head"><h1>Universe</h1><span className="sub">Films and seasons that share characters</span>
        <span className="h-actions"><select aria-label="Follow one character" value={who} onChange={(e) => setWho(e.target.value)}><option value="">Everyone</option>{people.map((id) => <option key={id} value={id}>{name(id)}</option>)}</select></span></div>
      {error && <p role="alert" className="bad">{error}</p>}
      {problems.map((p) => <p key={p.filmId + p.showId} role="alert" className="bad">{p.text}</p>)}
      <div className="unisplit">
        <section className="panel"><h2>Timeline <small>{rows.length}</small></h2><div className="uniscroll"><table className="h-table num"><thead><tr><th>When</th><th>Title</th><th>Who is in it</th><th>Went down</th></tr></thead><tbody>
          {rows.map((e) => <tr key={e.id}><td>{dateLabel(fromAbsWeek(e.week))}</td><td><b>{e.title}</b> <span className="sub">{e.kind === 'film' ? 'film' : 'show'}</span></td>
            <td>{e.characters.map((id, i) => <span key={id}>{i ? ', ' : ''}<button type="button" className="namelink" onClick={() => g.setView({ kind: 'characters', characterId: id })}>{name(id)}</button></span>)}</td>
            <td className={e.liked === undefined ? '' : e.liked > 0.2 ? 'good' : e.liked < -0.2 ? 'bad' : ''}>{e.state === 'coming' ? 'coming' : e.liked === undefined ? 'just begun' : `${e.liked > 0.2 ? 'liked' : e.liked < -0.2 ? 'disliked' : 'so-so'}, ${e.seen! > 0.5 ? 'widely seen' : e.seen! > 0.25 ? 'seen by some' : 'seen by few'}`}</td></tr>)}
        </tbody></table>{!rows.length && <p className="h-empty">Nothing yet. Put a character from the pool in a film or a show.</p>}</div></section>
        <div>
          <section className="panel"><h2>Coming films</h2>{coming.length ? coming.map((p) => { const l = filmLink(ctx, save, g.world, p); return <div key={p.id} className="unifilm"><b>{p.pitch.script.title}</b> <span className="sub">{dateLabel(p.release)}</span>
            <p>{l ? <>Follows ‘{l.lead.from.title}’{on && l.points !== 0 && <span className={l.points > 0 ? 'good' : 'bad'}> {l.points > 0 ? '+' : ''}{l.points} hype</span>}</> : 'Nothing audiences have seen leads into it.'}{setupsFor(save, p.id, absWeek(p.release)).map((s) => <span key={s.show.id}> Set up by ‘{s.show.title}’{s.ready ? '.' : ', too late.'}</span>)}</p>
            {l && <label>The story <select value={p.homework ?? 'better'} onChange={(e) => { try { g.tv({ do: 'homework', filmId: p.id, homework: e.target.value as Homework }); setError(''); } catch (x) { setError((x as Error).message); } }}>{Object.entries(HOMEWORK).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>}</div>; }) : <p className="h-empty">None with a known character.</p>}</section>
          <section className="panel"><h2>Open questions <small>{open.length}</small></h2>{open.length ? open.map((p) => <div key={p.id} className="unifilm"><b>‘{p.title}’</b> {p.text}. <span className="sub">Until {dateLabel(fromAbsWeek(p.due))}</span></div>) : <p className="h-empty">Nothing left hanging.</p>}</section>
        </div>
      </div>
    </div>
  );
}
