import { useMemo, useState } from 'react';
import { addPhase, addWorld, connectWorlds, dropEntry, entryState, joinableWorlds, linkEntry, moveEntry, planEntry, splitWorld, universesNow, worldName, filmLink, fromAbsWeek, HOMEWORK, playContext, poolCharacter, promisePeople, canonOf, setupsFor, absWeek, timeline, timelineProblems, tvOn, type Homework } from '../../../engine';
import { dateLabel } from '../game/format';
import { ctxOf, useGame } from '../game/store';

/** Every film and season with a pool character in it, in order: who carries over, what is still open, and what a late date would break. */
export function UniversePage() {
  const g = useGame();
  const ctx = playContext(ctxOf(g)!, g.save!), save = g.save!;
  const [who, setWho] = useState('');
  const [error, setError] = useState('');
  const all = useMemo(() => timeline(ctx, save, g.world), [g.base, save, g.world]);
  const name = (id: string) => poolCharacter(ctx, save, id)?.name ?? 'Someone';
  const people = [...new Set(all.flatMap((e) => e.characters))].sort((a, b) => name(a).localeCompare(name(b)));
  const rows = all.filter((e) => !who || e.characters.includes(who)).reverse();
  const coming = save.slate.filter((p) => !p.result && p.cast.some((c) => c.characterId));
  const open = canonOf(save).promises.filter((p) => p.state === 'open' && (!who || promisePeople(save, p).includes(who)));
  const problems = timelineProblems(ctx, save);
  const on = ctx.cfg.tv.links.enabled;
  return (
    <div className="h-sheet h-page universepage">
      <div className="h-sheet-head"><h1>Universe</h1><span className="sub">{tvOn(ctx) ? 'Films and seasons' : 'Films'} that share characters</span>
        <span className="h-actions"><select aria-label="Follow one character" value={who} onChange={(e) => setWho(e.target.value)}><option value="">Everyone</option>{people.map((id) => <option key={id} value={id}>{name(id)}</option>)}</select></span></div>
      {error && <p role="alert" className="bad">{error}</p>}
      {problems.map((p) => <p key={p.filmId + p.showId} role="alert" className="bad">{p.text}</p>)}
      <div className="unisplit">
        <section className="panel"><h2>Timeline <small>{rows.length}</small></h2><div className="uniscroll"><table className="h-table num"><thead><tr><th>When</th><th>Title</th><th>Who is in it</th><th>Went down</th></tr></thead><tbody>
          {rows.map((e) => <tr key={e.id}><td>{dateLabel(fromAbsWeek(e.week))}</td><td><b>{e.title}</b> <span className="sub">{e.kind === 'film' ? 'film' : 'show'}</span></td>
            <td>{e.characters.map((id, i) => <span key={id}>{i ? ', ' : ''}<button type="button" className="namelink" onClick={() => g.setView({ kind: 'characters', characterId: id })}>{name(id)}</button></span>)}</td>
            <td className={e.liked === undefined ? '' : e.liked > 0.2 ? 'good' : e.liked < -0.2 ? 'bad' : ''}>{e.state === 'coming' ? 'coming' : e.liked === undefined ? 'just begun' : `${e.liked > 0.2 ? 'liked' : e.liked < -0.2 ? 'disliked' : 'so-so'}, ${e.seen! > 0.5 ? 'widely seen' : e.seen! > 0.25 ? 'seen by some' : 'seen by few'}`}</td></tr>)}
        </tbody></table>{!rows.length && <p className="h-empty">Nothing yet. Put a character from the pool in a film{tvOn(ctx) ? ' or a show' : ''}.</p>}</div></section>
        <div>
          <Worlds />
          <section className="panel"><h2>Coming films</h2>{coming.length ? coming.map((p) => { const l = filmLink(ctx, save, g.world, p); return <div key={p.id} className="unifilm"><b>{p.pitch.script.title}</b> <span className="sub">{dateLabel(p.release)}</span>
            <p>{l ? <>Follows ‘{l.lead.from.title}’{on && l.points !== 0 && <span className={l.points > 0 ? 'good' : 'bad'}> {l.points > 0 ? '+' : ''}{l.points} hype</span>}</> : 'Nothing audiences have seen leads into it.'}{setupsFor(save, p.id, absWeek(p.release)).map((s) => <span key={s.show.id}> Set up by ‘{s.show.title}’{s.ready ? '.' : ', too late.'}</span>)}</p>
            {on && l && <label>The story <select value={p.homework ?? 'better'} onChange={(e) => { try { g.tv({ do: 'homework', filmId: p.id, homework: e.target.value as Homework }); setError(''); } catch (x) { setError((x as Error).message); } }}>{Object.entries(HOMEWORK).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>}</div>; }) : <p className="h-empty">None with a known character.</p>}</section>
          <section className="panel"><h2>Open questions <small>{open.length}</small></h2>{open.length ? open.map((p) => <div key={p.id} className="unifilm"><b>‘{p.title}’</b> {p.text}. <span className="sub">Until {dateLabel(fromAbsWeek(p.due))}</span></div>) : <p className="h-empty">Nothing left hanging.</p>}</section>
        </div>
      </div>
    </div>
  );
}

const STATE = { idea: 'an idea', coming: 'coming', out: 'out', gone: 'fell through', late: 'overdue' };

/** Universes: which worlds belong together, and what we plan for ours. */
function Worlds() {
  const g = useGame();
  const ctx = playContext(ctxOf(g)!, g.save!), save = g.save!;
  const all = universesNow(ctx, save), can = joinableWorlds(ctx, save), may = new Set(can.map((w) => w.id));
  const [open, setOpen] = useState(all[0]?.id ?? '');
  const [making, setMaking] = useState(false);
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [year, setYear] = useState(save.date.year + 1);
  const [error, setError] = useState('');
  const u = all.find((x) => x.id === open) ?? all[0];
  const run = (f: Parameters<typeof g.canon>[0]) => { try { g.canon(f); setError(''); return true; } catch (e) { setError((e as Error).message); return false; } };
  const works = [...save.slate.filter((p) => !p.result).map((p) => ({ id: p.id, title: p.pitch.script.title })), ...(save.tv?.shows ?? []).filter((s) => s.state !== 'over').map((s) => ({ id: s.id, title: s.title }))];
  return (
    <section className="panel worlds"><h2>Universes <small>{all.length}</small></h2>
      {error && <p role="alert" className="bad">{error}</p>}
      <div className="row"><select aria-label="Universe" value={u?.id ?? ''} onChange={(e) => setOpen(e.target.value)}>{all.length ? all.map((x) => <option key={x.id} value={x.id}>{x.name}{x.own ? '' : ' (as it came)'}</option>) : <option value="">None yet</option>}</select><button type="button" onClick={() => setMaking(!making)}>{making ? 'Close' : 'Join worlds'}</button></div>
      {making && <div className="joining"><input aria-label="Name of the universe" placeholder="Name of the universe" value={name} onChange={(e) => setName(e.target.value)} />
        <div className="joinlist">{can.map((w) => <label key={w.id}><input type="checkbox" checked={picked.includes(w.id)} onChange={() => setPicked(picked.includes(w.id) ? picked.filter((x) => x !== w.id) : [...picked, w.id])} /> {w.name}</label>)}{!can.length && <p className="sub">We have no characters of our own to join.</p>}</div>
        <button type="button" className="primary" disabled={picked.length < 2 || !name.trim()} onClick={() => { if (run((c, p) => connectWorlds(c, p, name, picked))) { setMaking(false); setName(''); setPicked([]); } }}>Join them</button></div>}
      {u && !making && <>
        <ul className="worldlist">{u.worlds.map((w) => <li key={w}>{worldName(ctx, save, w)}{may.has(w) && <button type="button" className="namelink" onClick={() => run((c, p) => splitWorld(c, p, w))}>Split off</button>}</li>)}</ul>
        {u.own && <select aria-label="Add a world" value="" onChange={(e) => { const w = e.target.value; if (w) run((c, p) => addWorld(c, p, u.id, w)); }}><option value="">Add another world…</option>{can.filter((w) => !u.worlds.includes(w.id)).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>}
        {u.phases.map((ph, i) => <div key={i} className="phase"><h3>{ph.name}</h3>
          {ph.entries.map((e, at) => { const s = entryState(save, e); return <div key={at} className="planned"><span><b>{e.title}</b> <span className={s.state === 'late' || s.state === 'gone' ? 'bad' : s.state === 'out' ? 'good' : 'sub'}>{s.year ?? e.year}, {STATE[s.state]}</span></span>
            <span className="planbtns">{!e.madeAs && works.length > 0 && <select aria-label={`${e.title} is`} value="" onChange={(x) => { const id = x.target.value; if (id) run((_, p) => linkEntry(p, u.id, i, at, id)); }}><option value="">is…</option>{works.map((w) => <option key={w.id} value={w.id}>{w.title}</option>)}</select>}
              <button type="button" aria-label={`Move ${e.title} up`} disabled={!at} onClick={() => run((_, p) => moveEntry(p, u.id, i, at, -1))}>Up</button><button type="button" aria-label={`Drop ${e.title}`} onClick={() => run((_, p) => dropEntry(p, u.id, i, at))}>Drop</button></span></div>; })}
        </div>)}
        {u.own && (u.phases.length > 0 ? <div className="row"><input aria-label="Working title" placeholder="Working title" value={title} onChange={(e) => setTitle(e.target.value)} /><input aria-label="Year" type="number" value={year} min={save.date.year} max={save.date.year + 15} onChange={(e) => setYear(Number(e.target.value))} /><button type="button" disabled={!title.trim()} onClick={() => { if (run((_, p) => planEntry(p, u.id, u.phases.length - 1, { title, year }))) setTitle(''); }}>Plan it</button></div> : null)}
        {u.own && <button type="button" onClick={() => run((_, p) => addPhase(p, u.id, ''))}>Start phase {u.phases.length + 1}</button>}
      </>}
    </section>
  );
}
