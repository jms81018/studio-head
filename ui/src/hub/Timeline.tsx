import { useSteps } from '../components/bits';
import { useMemo, useState } from 'react';
import { absWeek, decisionLine, fromAbsWeek, worldTimeline, type PlaySave, type SaveWorld, type TimelineChange, type TimelineRow, type TimelineSide } from '../../../engine';
import { dateLabel, money } from '../game/format';
import { ctxOf, useGame } from '../game/store';

export const hasTimeline = (play: PlaySave, world: SaveWorld) => !!play.planned || !!world.whatIf;

const BY = { you: 'You', rival: 'A rival', scenario: 'How it began' } as const;
type Show = 'different' | 'all';

/** Your world and the one it left, side by side: turning points, who played whom, what got made, box office. */
export function WorldTimeline() {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const save = g.save!;
  const [show, setShow] = useState<Show>('different');
  const [ahead, setAhead] = useState(false);
  const t = useMemo(() => worldTimeline(g.packBase!, ctx, save, g.world, g.reality, ahead), [g.packBase, ctx, save, g.world, g.reality, ahead]);
  const real = Object.keys(g.reality).length > 0;
  const other = real ? 'Real life' : 'As planned';
  const differs = (r: TimelineRow) => r.changes.some((c) => c !== 'results');
  const rows = t.rows.filter((r) => show === 'all' || differs(r)).reverse();
  const [shown, more] = useSteps(rows, `${show}|${ahead}`, 200);
  const share = t.apart.due ? Math.round((t.apart.differ / t.apart.due) * 100) : 0;
  const studio = (id: string) => ctx.db.studios[id]?.shortName ?? ctx.db.studios[id]?.name ?? 'Independent';
  const cell = (s: TimelineSide | undefined, r: TimelineRow, mine: boolean) => {
    if (!s) return <td colSpan={4} className="sub">Never made</td>;
    const hot = (c: TimelineChange) => (mine && r.changes.includes(c) ? 'tl-new' : '');
    return (
      <>
        <td className={hot('date')}>{dateLabel(s)}</td>
        <td className={hot('studio')}>{studio(s.studioId)}</td>
        <td><span className={hot('lead')}>{s.lead || '–'}</span><div className={`sub ${hot('director')}`}>{s.director ? `dir. ${s.director}` : ''}</div></td>
        <td className="r">{s.gross !== undefined ? money(s.gross) : s.opening !== undefined ? <>{money(s.opening)}<div className="sub">opening</div></> : <span className="sub">{mine || absWeek(s) > absWeek(save.date) ? 'not yet' : 'unknown'}</span>}</td>
      </>
    );
  };
  return (
    <div className="tl">
      <div className="tl-turns well">
        <h3>Turning points</h3>
        {!t.turns.length && <p className="sub">Nothing has gone differently yet.</p>}
        <ol>{[...t.turns].reverse().map((d, i) => <li key={i} className={d.by === 'you' ? 'mine' : ''}><span className="sub">{dateLabel(fromAbsWeek(d.week))} · {BY[d.by]}</span>{decisionLine(d)}</li>)}</ol>
      </div>
      <div className="tl-main">
        <p className="tl-apart"><b>{share}% apart.</b> {t.apart.due ? `${t.apart.differ} of the ${t.apart.due} films due so far went differently in who made them, when, or whether they were made at all.` : 'No films to compare yet.'}</p>
        <div className="lineage-pick">
          {([['different', 'What changed'], ['all', 'Every film']] as [Show, string][]).map(([k, l]) => <button key={k} className={`h-btn ${show === k ? 'primary' : 'ghost'}`} onClick={() => setShow(k)}>{l}</button>)}
          <label><input type="checkbox" checked={ahead} onChange={(e) => setAhead(e.target.checked)} /> Show films whose date hasn't come yet{real ? ' (spoils how they really did)' : ''}</label>
        </div>
        <div className="well"><table className="h-table num tl-table">
          <thead>
            <tr><th rowSpan={2}>Film</th><th colSpan={4}>Your world</th><th colSpan={4}>{other}</th></tr>
            <tr><th>Opens</th><th>Studio</th><th>Star</th><th className="r">Worldwide</th><th>Opened</th><th>Studio</th><th>Star</th><th className="r">Worldwide</th></tr>
          </thead>
          <tbody>
            {shown.map((r) => <tr key={r.id}><td><b>{r.title}</b></td>{cell(r.here, r, true)}{cell(r.there, r, false)}</tr>)}
            {!rows.length && <tr><td colSpan={9} className="sub">{show === 'different' ? 'So far everything due went as it would have.' : 'No films are due yet.'}</td></tr>}
          </tbody>
        </table>{more}</div>
      </div>
    </div>
  );
}
