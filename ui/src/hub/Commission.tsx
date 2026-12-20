import { useState } from 'react';
import {
  commissionProblems, commissionQuote, isWorking, studioFocus, type CommissionScope, type SimContext,
} from '../../../engine';
import { money, personName } from '../game/format';
import { ctxOf, useGame } from '../game/store';

const SCOPES: { id: CommissionScope; label: string; note: string }[] = [
  { id: 'small', label: 'Small', note: 'a modest picture, cheaper to make' },
  { id: 'standard', label: 'Standard', note: 'the usual size for the genre' },
  { id: 'big', label: 'Big', note: 'an event picture; takes longer to write' },
];

/**
 * Commission a script: genre, scope and optionally a director to develop it with. The fee is paid
 * now; the script arrives in a couple of months. It's the script you asked for, not a better one.
 */
export function CommissionDesk() {
  const g = useGame();
  const ctx = ctxOf(g) as SimContext;
  const save = g.save!;
  const focus = studioFocus(ctx, save);
  const genres = Object.values(ctx.db.genres).sort((a, b) => (focus.weights[b.id] ?? 0) - (focus.weights[a.id] ?? 0) || a.name.localeCompare(b.name));
  const [genre, setGenre] = useState(genres[0]?.id ?? '');
  const [scope, setScope] = useState<CommissionScope>('standard');
  const [directorId, setDirectorId] = useState('');
  const req = { genre, scope, ...(directorId ? { directorId } : {}) };
  const q = commissionQuote(ctx, save, req);
  const problems = commissionProblems(ctx, save, req);
  const directors = Object.values(ctx.db.directors)
    .filter((d) => isWorking(ctx.cfg, d, save.date.year))
    .map((d) => ({ d, fit: d.genres[genre] ?? 0 }))
    .sort((a, b) => b.fit - a.fit || personName(a.d).localeCompare(personName(b.d)))
    .slice(0, 30);

  return (
    <div className="h-greenlight">
      <div className="h-sheet-head"><h1>Commission a script</h1><button className="h-btn ghost" onClick={() => g.setView({ kind: 'hub' })}>Back to the office</button></div>
      <div className="desk">
        <section className="panel">
          <h2>What kind of picture</h2>
          <div className="opt-grid">
            {genres.map((x) => (
              <label key={x.id} className="opt-row">
                <input type="radio" name="genre" checked={genre === x.id} onChange={() => setGenre(x.id)} /> {x.name}
                {focus.weights[x.id] ? <span className="sub"> · our kind of picture</span> : null}
              </label>
            ))}
          </div>
          <h2>How big</h2>
          {SCOPES.map((s) => (
            <label key={s.id} className="opt-row"><input type="radio" name="scope" checked={scope === s.id} onChange={() => setScope(s.id)} /> <b>{s.label}</b> <span className="sub">{s.note}</span></label>
          ))}
          <h2>Develop it with a director <span className="sub">(optional)</span></h2>
          <select value={directorId} onChange={(e) => setDirectorId(e.target.value)} aria-label="Director">
            <option value="">No director: the writers work alone</option>
            {directors.map(({ d, fit }) => <option key={d.id} value={d.id}>{personName(d)}{fit > 0 ? ' · knows the genre' : ''}</option>)}
          </select>
          <p className="sub">The script is written for them, takes a few weeks longer, and their fee is locked today. You still book them at greenlight, so they must be free then.</p>
        </section>
        <aside className="sheet panel">
          <table className="kv"><tbody>
            <tr><td>Fee, due now</td><td className={q.fee > save.cash ? 'bad' : ''}>{money(q.fee)}</td></tr>
            <tr><td>Arrives in</td><td>{q.weeks[0]}–{q.weeks[1]} weeks</td></tr>
            <tr><td>Budget it will need</td><td>{money(q.budgetNeeded)}</td></tr>
            {q.directorFee !== undefined && <tr><td>Director's fee (locked)</td><td>{money(q.directorFee)}</td></tr>}
          </tbody></table>
          <p className="sub">You get the script you asked for, not a better one: its quality is as uncertain as anything on the desk. It holds a development slot while it's written, and the fee is gone if you pass on it.</p>
          {problems.map((p) => <p key={p} className="bad">{p}</p>)}
          <button className="primary" disabled={problems.length > 0} onClick={() => { g.commission(req); g.setView({ kind: 'hub' }); }}>Commission it</button>
        </aside>
      </div>
    </div>
  );
}
