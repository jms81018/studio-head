import type { StoryReport } from '../../../engine';
import { SEGMENT_NAMES } from '../play/StoryStep';
import { ctxOf, useGame } from '../game/store';

const signed = (x: number) => `${x > 0 ? '+' : x < 0 ? '\u2212' : ''}${Math.abs(x).toFixed(1)}`;
const verdict = (x: number) => (x >= 0.5 ? 'Landed' : x <= -0.5 ? 'Missed' : 'Did its job');

/** A film's story after release: what each choice was worth, and why. */
export function StoryReportCard({ told }: { told: StoryReport }) {
  const g = useGame();
  const ctx = ctxOf(g);
  return (
    <div className="st-report">
      {told.total !== undefined && <p>Your version of the story: <b className={told.total > 0 ? 'good' : told.total < 0 ? 'bad' : ''}>{signed(told.total)} quality</b> against the script's own.</p>}
      <table className="kv st-read"><tbody>
        {told.moments.map((m, i) => (
          <tr key={i}><td>{told.moments[i - 1]?.segment === m.segment ? '' : SEGMENT_NAMES[m.segment]}</td><td>{m.text}.
            {m.points !== undefined && <div><b className={m.points >= 0.5 ? 'good' : m.points <= -0.5 ? 'bad' : ''}>{verdict(m.points)}, {signed(m.points)}.</b> <span className="sub">{m.why}</span></div>}</td></tr>
        ))}
      </tbody></table>
      {told.combos.map((c) => <p key={c.id}><b className={c.good ? 'good' : 'bad'}>{c.name}{c.found ? ' (new to your playbook)' : ''}.</b> {c.line}.</p>)}
      {told.voices.map((v) => <p key={v.criticId}>“{v.text}” <span className="sub">{ctx?.db.critics[v.criticId]?.name}</span></p>)}
      {told.advice && <p className="sub">{told.advice}</p>}
    </div>
  );
}

/** Every combination the studio has found, and how many are still out there. */
export function Playbook() {
  const g = useGame();
  const ctx = ctxOf(g)!, save = g.save!;
  const all = Object.values(ctx.db.story_combos);
  const have = all.filter((c) => c.known || save.playbook?.includes(c.id));
  const uses = new Map<string, { n: number; points: number; rated: number }>();
  for (const f of save.films) for (const m of f.told?.moments ?? []) if (m.points !== undefined) { const u = uses.get(m.segment) ?? { n: 0, points: 0, rated: 0 }; uses.set(m.segment, { n: u.n + 1, points: u.points + m.points, rated: u.rated + Number(m.points >= 0.5) }); }
  return (
    <div className="two-up">
      <div className="well pad"><h3>Moments that go together <span className="sub">{have.length} of {all.length} found</span></h3>
        <table className="h-table"><tbody>{have.map((c) => (
          <tr key={c.id}><td><b className={c.points > 0 ? 'good' : 'bad'}>{c.name}</b><div className="sub">{c.beats.map((b) => ctx.db.story_beats[b]?.name).join(' + ')}</div></td><td>{c.points > 0 ? 'Works' : 'Clashes'}<div className="sub">{save.playbook?.includes(c.id) ? 'found by you' : 'everybody knows'}</div></td></tr>
        ))}</tbody></table>
        <p className="sub">Put two moments in one film and see. The rest turn up here when a film proves them.</p></div>
      <div className="well pad"><h3>Your choices so far</h3>
        {uses.size === 0 ? <p className="sub">Nothing yet: book a story of your own on the Story step.</p> : <table className="h-table num"><thead><tr><th>Part of the film</th><th className="r">Changed</th><th className="r">Landed</th><th className="r">Average</th></tr></thead>
          <tbody>{(Object.keys(SEGMENT_NAMES) as (keyof typeof SEGMENT_NAMES)[]).flatMap((k) => { const u = uses.get(k); return u ? [<tr key={k}><td>{SEGMENT_NAMES[k]}</td><td className="r">{u.n}</td><td className="r">{u.rated}</td><td className="r">{signed(u.points / u.n)}</td></tr>] : []; })}</tbody></table>}</div>
    </div>
  );
}
