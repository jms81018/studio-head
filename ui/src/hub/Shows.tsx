import { useMemo, useState } from 'react';
import { episodeCost, episodeFee, fromAbsWeek, liveShows, networksOn, pilotCost, playContext, regularOptions, regularsCost, seasonOf, showCap, showConcepts, showMood, showProblems, showrunners, tvOn, viewersOf, type Show } from '../../../engine';
import { dateLabel, money } from '../game/format';
import { ctxOf, useGame } from '../game/store';
import { PersonLink } from './Talent';
import { commissionQuote, reviveQuote, runnerPrice, scriptConcepts, MOMENTS, momentOptions, momentText, poolCharacter, showCharacters } from '../../../engine';

const grade = (n: number) => (n >= 78 ? 'A' : n >= 66 ? 'B' : n >= 54 ? 'C' : n >= 42 ? 'D' : 'F');
const KIND = { broadcast: 'Broadcast', cable: 'Cable', premium: 'Premium cable', streaming: 'Streaming' };

/** Viewers week by week, against what the network hoped for (the line across). */
function Levels({ show }: { show: Show }) {
  const l = seasonOf(show)?.level ?? [];
  if (!l.length) return null;
  const top = Math.max(1.6, ...l), n = Math.max(l.length, seasonOf(show)!.order);
  return <svg className="tvline" viewBox={`0 0 ${n * 10} 40`} preserveAspectRatio="none" role="img" aria-label={`Viewers over ${l.length} episodes, against the network's hopes`}>
    <line x1="0" x2={n * 10} y1={40 - 40 / top} y2={40 - 40 / top} vectorEffect="non-scaling-stroke" />
    {l.map((v, i) => <rect key={i} x={i * 10 + 1} width="8" y={40 - (v / top) * 40} height={(v / top) * 40} className={v >= 1 ? 'up' : 'down'} />)}
  </svg>;
}

/** The studio's television: shows on the air, a new pilot, the networks. */
export function ShowsPage() {
  const g = useGame();
  const ctx = playContext(ctxOf(g)!, g.save!), save = g.save!, year = save.date.year;
  const [making, setMaking] = useState(false);
  const [error, setError] = useState('');
  const [to, setTo] = useState('');
  const [pastId, setPast] = useState('');
  if (!tvOn(ctx)) return <div className="h-sheet h-page"><div className="h-sheet-head"><h1>Shows</h1></div><p className="h-empty">There is no television in this game.</p></div>;
  const run = (f: () => void) => { try { f(); setError(''); } catch (e) { setError((e as Error).message); } };
  const live = liveShows(save), past = (save.tv?.shows ?? []).filter((s) => s.state === 'over').reverse(), cap = showCap(ctx, save);
  const net = (id: string) => ctx.db.networks[id];
  const genre = (id: string) => ctx.db.genres[id]?.name ?? '';
  return (
    <div className="h-sheet h-page showspage">
      <div className="h-sheet-head"><h1>Shows</h1><span className="sub">{live.length} of {cap} running</span><span className="h-actions">{!making && <button className="h-btn" disabled={live.length >= cap} onClick={() => setMaking(true)}>Make a pilot</button>}</span></div>
      {error && <p role="alert" className="bad">{error}</p>}
      {making && <PilotForm close={() => setMaking(false)} />}
      {live.map((s) => { const x = seasonOf(s)!, n = net(s.networkId)!, last = x.level.at(-1), watching = last === undefined ? undefined : viewersOf(ctx, s, last, year), mood = showMood(ctx, s); return (
        <section className="panel showcard" key={s.id}><h2>{s.title} <small>{genre(s.genre)}, {s.minutes === 30 ? 'half hour' : 'hour'} on {n.name}</small></h2>
          <div className="showbody">
            <table className="kv"><tbody>
              <tr><td>{n.shortName ?? n.name}</td><td className={/delighted|happy/.test(mood) ? 'good' : /cancel|down/.test(mood) ? 'bad' : ''}>{mood}</td></tr>
              {s.state === 'pilot' || s.state === 'waiting' ? <tr><td>Answer by</td><td>{dateLabel(fromAbsWeek(s.answer!))}</td></tr> : x.order > 0 && <tr><td>Season {x.n}</td><td>{x.level.length ? `episode ${x.level.length} of ${x.order}` : `starts ${dateLabel(fromAbsWeek(x.start))}`}</td></tr>}
              {last !== undefined && <tr><td>Last episode</td><td>{watching === undefined ? 'they won’t say' : `${watching.toFixed(1)}M watching`}</td></tr>}
              <tr><td>Episodes made</td><td>{s.made}{s.made < ctx.cfg.tv.reruns.from ? `, reruns from ${ctx.cfg.tv.reruns.from}` : ', in reruns'}</td></tr>
              <tr><td>An episode costs</td><td>{money(episodeCost(ctx, s, year) + regularsCost(ctx, s, save.date))}, they pay {money(episodeFee(ctx, s, year))}</td></tr>
            </tbody></table>
            <div>{ctx.cfg.tv.kinds[n.kind]!.secret ? <p className="sub">The network keeps the figures to itself.</p> : <Levels show={s} />}
              <p>{s.regulars.map((id, i) => <span key={id}>{i ? ', ' : ''}<PersonLink id={id} />{s.characters?.[id] && <span className="sub"> as {poolCharacter(ctx, save, s.characters[id]!)?.name}</span>}</span>)}{s.runnerId && <span className="sub">. Run by {(() => { const p = ctx.db.executives[s.runnerId]; return p ? `${p.name.first} ${p.name.last}` : 'nobody'; })()}</span>}</p>
              <p className="sub">{s.premise}</p><Moments show={s} run={run} /></div>
            <div className="showdo">
              {s.state === 'passed' && !s.moved && <><select aria-label={`Offer ${s.title} to`} value={to} onChange={(e) => setTo(e.target.value)}><option value="">Another network…</option>{networksOn(ctx, year).filter((o) => o.id !== s.networkId).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
                <button type="button" disabled={!to} onClick={() => run(() => { g.tv({ do: 'shop', id: s.id, networkId: to }); setTo(''); })}>Offer it</button></>}
              {(s.state === 'passed' || s.state === 'pilot') ? <button type="button" onClick={() => run(() => g.tv({ do: 'end', id: s.id, on: true }))}>Let it go</button>
                : <button type="button" onClick={() => run(() => g.tv({ do: 'end', id: s.id, on: !s.ending }))}>{s.ending ? 'Carry on after all' : 'Make it the last season'}</button>}
              {s.made > 0 && s.state !== 'passed' && <label>Next season’s showrunner <select value={s.runnerId ?? ''} title={`Settling with the old one costs ${money(runnerPrice(ctx, s, year))}`} onChange={(e) => run(() => g.tv({ do: 'runner', id: s.id, ...(e.target.value ? { runnerId: e.target.value } : {}) }))}><option value="">The writers’ room</option>{showrunners(ctx, save).filter((r) => !r.busy || r.person.id === s.runnerId).map((r) => <option key={r.person.id} value={r.person.id}>{r.person.name.first} {r.person.name.last}{r.known ? `, ${grade(r.known)}` : ''}</option>)}</select></label>}
              {s.made > 0 && !s.film && <button type="button" onClick={() => run(() => g.tv({ do: 'film', id: s.id, scope: 'standard' }))}>Order the film, {money(commissionQuote(ctx, save, { genre: s.genre, scope: 'standard' }).fee)}</button>}
              {s.price === 1 && s.state !== 'pilot' && s.state !== 'passed' && <button type="button" title="They pay less from now on, and are likelier to renew" onClick={() => run(() => g.tv({ do: 'cut', id: s.id }))}>Cut our price 10%</button>}
            </div>
          </div></section>); })}
      {!live.length && !making && <p className="h-empty">{past.length ? 'Nothing running.' : 'No shows yet.'} A pilot costs about as much as one and a half episodes. If a network likes it, it pays most of each episode, and the money is made when a show lasts.</p>}
      <div className={past.length ? 'showsplit' : undefined}>
        <section className="panel"><h2>Networks</h2><table className="h-table"><thead><tr><th>Network</th><th>Kind</th><th>Wants</th><th>Avoids</th><th>Patience</th></tr></thead><tbody>
          {networksOn(ctx, year).map((n) => { const t = Object.entries(n.tastes).sort((a, b) => b[1] - a[1]); return <tr key={n.id} title={n.bio}><td>{n.name}</td><td>{KIND[n.kind]}</td><td>{t.filter((x) => x[1] > 0).map((x) => genre(x[0])).join(', ') || '—'}</td><td>{t.filter((x) => x[1] < 0).map((x) => genre(x[0])).join(', ') || '—'}</td><td>{n.patience >= 68 ? 'long' : n.patience >= 50 ? 'fair' : 'short'}</td></tr>; })}
        </tbody></table></section>
        {past.length > 0 && <section className="panel"><h2>Past shows</h2><table className="h-table num"><thead><tr><th>Show</th><th>Network</th><th className="r">Episodes</th><th className="r">Result</th><th>How it ended</th></tr></thead><tbody>
          {past.map((s) => { const r = s.seasons.reduce((t, x) => t + x.income - x.cost, 0); return <tr key={s.id} className={s.id === pastId ? 'sel' : ''}><td><button type="button" className="namelink" onClick={() => setPast(s.id === pastId ? '' : s.id)}>{s.title}</button></td><td>{net(s.networkId)?.shortName}</td><td className="r">{s.made}</td><td className={`r ${r < 0 ? 'bad' : 'good'}`} title="Before reruns and the pilot">{money(r)}</td><td>{showMood(ctx, s)}</td></tr>; })}
        </tbody></table>{(() => { const s = past.find((x) => x.id === pastId); return s ? <PastShow key={s.id} show={s} run={run} /> : <p className="sub">Pick a show to bring it back or make its film.</p>; })()}</section>}
      </div>
    </div>
  );
}

/** A show that is over: bring it back, or order its film. */
function PastShow({ show, run }: { show: Show; run: (f: () => void) => void }) {
  const g = useGame();
  const ctx = playContext(ctxOf(g)!, g.save!), save = g.save!, q = reviveQuote(ctx, save, show);
  const [to, setTo] = useState('');
  const names = q.missing.map((id) => { const a = ctx.db.actors[id]; return a ? `${a.name.first} ${a.name.last}` : 'someone'; });
  return <div className="pastdo">
    <p>{q.problem ?? `Bringing back ‘${show.title}’ costs ${money(q.cost)} now.${names.length ? ` Without ${names.join(' and ')}, who can’t return.` : ''}`}</p>
    <div className="row">{!q.problem && <><select aria-label={`Bring ${show.title} back on`} value={to} onChange={(e) => setTo(e.target.value)}><option value="">Offer it to…</option>{networksOn(ctx, save.date.year).map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}</select><button type="button" disabled={!to} onClick={() => run(() => g.tv({ do: 'revive', id: show.id, networkId: to }))}>Bring it back</button></>}
      {show.made > 0 && !show.film && <button type="button" onClick={() => run(() => g.tv({ do: 'film', id: show.id, scope: 'standard' }))}>Order the film, {money(commissionQuote(ctx, save, { genre: show.genre, scope: 'standard' }).fee)}</button>}</div>
  </div>;
}

/** This season's big moments: what is booked, and what could be. */
function Moments({ show, run }: { show: Show; run: (f: () => void) => void }) {
  const g = useGame();
  const ctx = playContext(ctxOf(g)!, g.save!), save = g.save!;
  const [pick, setPick] = useState('');
  const x = seasonOf(show), options = momentOptions(ctx, save, g.world, show), booked = [...(x?.moments ?? [])].sort((a, b) => a.ep - b.ep);
  if (!options.length && !booked.length) return null;
  const chosen = options[Number(pick)];
  return <div className="moments">
    {booked.map((m) => <div key={m.kind}><b>Episode {m.ep}</b> {momentText(ctx, save, m)}{m.done ? <span className="sub"> aired</span> : <> <button type="button" className="namelink" onClick={() => run(() => g.tv({ do: 'drop', id: show.id, kind: m.kind }))}>Drop</button></>}</div>)}
    {options.length > 0 && <div className="row"><select aria-label={`Book a moment in ${show.title}`} value={pick} onChange={(e) => setPick(e.target.value)}><option value="">Book a big moment…</option>
      {Object.entries(MOMENTS).map(([k, label]) => { const l = options.map((o, i) => ({ o, i })).filter(({ o }) => o.kind === k); return l.length ? <optgroup key={k} label={label}>{l.map(({ o, i }) => <option key={i} value={i}>{o.label}{o.fee ? `, ${money(o.fee)}` : ''}</option>)}</optgroup> : null; })}</select>
      <button type="button" disabled={!chosen} onClick={() => run(() => { g.tv({ do: 'moment', id: show.id, moment: chosen! }); setPick(''); })}>Book it</button></div>}
  </div>;
}

/** Idea, network, showrunner and three regulars. */
function PilotForm({ close }: { close: () => void }) {
  const g = useGame();
  const ctx = playContext(ctxOf(g)!, g.save!), save = g.save!;
  const ideas = [...showConcepts(ctx, save), ...scriptConcepts(save)], nets = networksOn(ctx, save.date.year);
  const [pick, setPick] = useState(ideas[0]?.id ?? '');
  const [networkId, setNetwork] = useState(nets[0]?.id ?? '');
  const [runnerId, setRunner] = useState('');
  const [cast, setCast] = useState<string[]>([]);
  const [scale, setScale] = useState(1);
  const [as, setAs] = useState<Record<string, string>>({});
  const [by, setBy] = useState<'fit' | 'draw' | 'fee'>('fit');
  const [error, setError] = useState('');
  const concept = ideas.find((c) => c.id === pick);
  const options = useMemo(() => (concept ? regularOptions(ctx, save, concept.genre) : []), [g.base, save, concept?.genre]);
  const shown = [...options].sort((a, b) => (by === 'fee' ? a.fee - b.fee : b[by] - a[by])).slice(0, 60);
  if (!concept) return <p className="h-empty">No ideas on the desk. New ones come each quarter. <button type="button" onClick={close}>Close</button></p>;
  const people = showCharacters(ctx, save), parts = Object.fromEntries(cast.flatMap((id) => (as[id] ? [[id, as[id]!]] : [])));
  const n = { concept, networkId, ...(runnerId ? { runnerId } : {}), regulars: cast, characters: parts, scale };
  const problems = showProblems(ctx, save, n), max = ctx.cfg.tv.regulars;
  const draft = { networkId, minutes: concept.minutes, scale, price: 1, regulars: cast, seasons: [] };
  const cost = episodeCost(ctx, draft, save.date.year) + regularsCost(ctx, draft, save.date);
  return (
    <section className="panel pilotform"><h2>A new pilot</h2>
      <div className="pilotcols">
        <div>
          <h3>The idea</h3>
          {ideas.map((c) => <label key={c.id} className="pilotidea"><input type="radio" name="idea" checked={c.id === pick} onChange={() => { setPick(c.id); setCast([]); }} /><span><b>{c.title}</b> <span className="sub">{ctx.db.genres[c.genre]?.name}, {c.minutes === 30 ? 'half hour' : 'hour'}, readers say {grade(c.read)}{c.scriptId && ', our film script'}</span><br />{c.premise}</span></label>)}
        </div>
        <div>
          <h3>Regulars <span className="sub">{cast.length} of {max}, the first one leads</span></h3>
          <p className="sortby">Sort by {(['fit', 'draw', 'fee'] as const).map((k) => <button type="button" key={k} className={by === k ? 'on' : ''} onClick={() => setBy(k)}>{k}</button>)}</p>
          <div className="pilotcast"><table className="h-table num pick"><thead><tr><th>Actor</th><th className="r">Fit</th><th className="r">Draw</th><th className="r">An episode</th></tr></thead><tbody>
            {shown.map((o) => { const at = cast.indexOf(o.actor.id); return <tr key={o.actor.id} className={at >= 0 ? 'sel' : ''} onClick={() => setCast(at >= 0 ? cast.filter((x) => x !== o.actor.id) : cast.length < max ? [...cast, o.actor.id] : cast)}><td>{at >= 0 ? `${at + 1}. ` : ''}{o.actor.name.first} {o.actor.name.last}</td><td className="r">{o.fit}</td><td className="r">{o.draw}</td><td className="r">{money(o.fee)}</td></tr>; })}
          </tbody></table></div>
        </div>
        <div>
          <h3>The deal</h3>
          <label>Network <select value={networkId} onChange={(e) => setNetwork(e.target.value)}>{nets.map((x) => <option key={x.id} value={x.id}>{x.name}, {ctx.cfg.tv.kinds[x.kind]!.order} episodes</option>)}</select></label>
          <label>Showrunner <select value={runnerId} onChange={(e) => setRunner(e.target.value)}><option value="">The writers’ room</option>{showrunners(ctx, save).map((r) => <option key={r.person.id} value={r.person.id} disabled={r.busy}>{r.person.name.first} {r.person.name.last}{r.busy ? ' (busy)' : r.known ? `, ran a show for us: ${grade(r.known)}` : ''}</option>)}</select></label>
          <label>Budget <select value={scale} onChange={(e) => setScale(Number(e.target.value))}><option value={0.8}>Tight</option><option value={1}>Usual</option><option value={1.3}>Generous</option></select></label>
          {cast.map((id) => { const a = ctx.db.actors[id]!; return <label key={id}>{a.name.first} {a.name.last} plays <select value={as[id] ?? ''} onChange={(e) => setAs({ ...as, [id]: e.target.value })}><option value="">Someone new</option>{people.filter((c) => c.id === as[id] || !Object.values(parts).includes(c.id)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>; })}
          <table className="kv"><tbody>
            <tr><td>Pilot, due now</td><td><b>{money(pilotCost(ctx, { networkId, scale, regulars: cast, minutes: concept.minutes }, save.date))}</b></td></tr>
            <tr><td>Each episode costs</td><td>{money(cost)}</td></tr><tr><td>They would pay</td><td>{money(episodeFee(ctx, draft, save.date.year))}</td></tr>
          </tbody></table>
          {problems.map((x) => <p key={x} className="bad">{x}</p>)}{error && <p role="alert" className="bad">{error}</p>}
          <div className="row"><button type="button" className="primary" disabled={problems.length > 0} onClick={() => { try { g.tv({ do: 'pilot', show: n }); close(); } catch (e) { setError((e as Error).message); } }}>Shoot the pilot</button><button type="button" onClick={close}>Not now</button></div>
        </div>
      </div>
    </section>
  );
}
