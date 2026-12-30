import { useSteps } from '../components/bits';
import { useMemo, useState } from 'react';
import { absWeek, askNote, asksOn, episodeCost, episodeFee, fullOrder, tryProblem, usualOrder, fromAbsWeek, liveShows, networksOn, pilotCost, playContext, regularOptions, regularsCost, rerunOutlook, seasonOf, showCap, showConcepts, showMood, showProblems, showrunners, tvOn, viewersOf, type Show } from '../../../engine';
import { dateLabel, money } from '../game/format';
import { ctxOf, useGame } from '../game/store';
import { PersonLink } from './Talent';
import { StudioLink } from './Industry';
import { mayDecisions, ratingsChart, seasonChart, rivalShows, rivalTvOn, type MayShow, type PlaySave, type SimContext } from '../../../engine';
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

/** How many episodes to ask for: the network's usual, or a number of ours. */
function AskFor({ networkId, value, change, label }: { networkId: string; value: number | undefined; change: (n: number | undefined) => void; label: string }) {
  const g = useGame(), ctx = playContext(ctxOf(g)!, g.save!), c = ctx.cfg.tv.asks, usual = usualOrder(ctx, networkId);
  if (!asksOn(ctx)) return null;
  return <label title={value === undefined ? undefined : askNote(ctx, networkId, value)}>{label} <select value={value ?? ''} onChange={(e) => change(e.target.value ? Number(e.target.value) : undefined)}>
    <option value="">Their usual, {usual}</option>{Array.from({ length: c.max - c.min + 1 }, (_, i) => c.min + i).map((n) => <option key={n} value={n}>{n} episodes</option>)}</select></label>;
}

/** The network ordered another number than we asked for: take it, or ask elsewhere. */
function Haggle({ show, run }: { show: Show; run: (f: () => void) => void }) {
  const g = useGame(), ctx = playContext(ctxOf(g)!, g.save!), save = g.save!, x = seasonOf(show);
  const [to, setTo] = useState('');
  if (x?.asked === undefined || show.state !== 'ordered') return null;
  if (show.trying) return <p>{ctx.db.networks[show.trying.networkId]?.name} answers by {dateLabel(fromAbsWeek(show.trying.week))}. The order for {x.order} stands meanwhile.</p>;
  if (tryProblem(ctx, save, show)) return null;
  return <><p>We asked for {x.asked}, they ordered {x.order}. Their order stands unless another network does better.</p>
    <select aria-label={`Ask another network about ${show.title}`} value={to} onChange={(e) => setTo(e.target.value)}><option value="">Ask another network…</option>{networksOn(ctx, save.date.year).filter((o) => !tryProblem(ctx, save, show, o.id)).map((o) => <option key={o.id} value={o.id}>{o.name}, usually {usualOrder(ctx, o.id)}</option>)}</select>
    <button type="button" disabled={!to} onClick={() => run(() => { g.tv({ do: 'try', id: show.id, networkId: to }); setTo(''); })}>Ask for {x.asked}</button></>;
}

/** What an episode loses today beside what reruns should pay for it later. */
function RerunRows({ show, each }: { show: Parameters<typeof rerunOutlook>[2]; each: number }) {
  const g = useGame(), ctx = playContext(ctxOf(g)!, g.save!), r = rerunOutlook(ctx, g.save!, show, g.save!.date.year);
  const years = Math.round(ctx.cfg.tv.reruns.quarters / 4);
  return <>
    <tr><td>{each < 0 ? 'We lose on each' : 'We make on each'}</td><td className={each < 0 ? 'bad' : 'good'}>{money(Math.abs(each))}</td></tr>
    {!r ? <tr><td>Reruns</td><td>none: streaming keeps the rights</td></tr> : <>
      <tr><td>Reruns should pay</td><td className="good" title="At today's ratings, or at the network's hopes for a show nobody has seen yet">{money(r.perEpisode)} an episode</td></tr>
      <tr><td>{r.toGo ? `If it reaches ${r.from}` : 'Next package'}</td><td>{r.toGo ? `${money(r.worth)} over ${years} years, ${r.toGo} episodes to go` : r.worth > 0 ? `${money(r.worth)} at the end of the season` : 'after the next season'}</td></tr>
      {r.owed > 0 && <tr><td>Still owed to us</td><td>{money(r.owed)}</td></tr>}
    </>}
  </>;
}

/** The studio's television: shows on the air, a new pilot, the networks. */
export function ShowsPage() {
  const g = useGame();
  const ctx = playContext(ctxOf(g)!, g.save!), save = g.save!, year = save.date.year;
  const [making, setMaking] = useState(false);
  const [error, setError] = useState('');
  const [to, setTo] = useState('');
  const [pastId, setPast] = useState('');
  const [tab, setTab] = useState<'ours' | 'ratings' | 'may'>('ours');
  if (!tvOn(ctx)) return <div className="h-sheet h-page"><div className="h-sheet-head"><h1>Shows</h1></div><p className="h-empty">There is no television in this game.</p></div>;
  const run = (f: () => void) => { try { f(); setError(''); } catch (e) { setError((e as Error).message); } };
  const live = liveShows(save), past = (save.tv?.shows ?? []).filter((s) => s.state === 'over').reverse(), cap = showCap(ctx, save);
  const net = (id: string) => ctx.db.networks[id];
  const genre = (id: string) => ctx.db.genres[id]?.name ?? '';
  return (
    <div className="h-sheet h-page showspage">
      <div className="h-sheet-head"><h1>Shows</h1>{rivalTvOn(ctx) && <div className="tabs" role="tablist">{([['ours', 'Ours'], ['ratings', 'Ratings'], ['may', 'May']] as const).map(([t, l]) => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{l}</button>)}</div>}<span className="sub">{live.length} of {cap} running</span><span className="h-actions">{!making && <button className="h-btn" disabled={live.length >= cap} onClick={() => setMaking(true)}>Make a pilot</button>}</span></div>
      {error && <p role="alert" className="bad">{error}</p>}
      {tab === 'ratings' && <Ratings />}{tab === 'may' && <May />}
      {tab === 'ours' && <>
      {making && <PilotForm close={() => setMaking(false)} />}
      {live.map((s) => { const x = seasonOf(s)!, n = net(s.networkId)!, last = x.level.at(-1), watching = last === undefined ? undefined : viewersOf(ctx, s, last, year), mood = showMood(ctx, s); return (
        <section className="panel showcard" key={s.id}><h2>{s.title} <small>{genre(s.genre)}, {s.minutes === 30 ? 'half hour' : 'hour'} on {n.shortName ?? n.name}</small></h2>
          <div className="showbody">
            <table className="kv"><tbody>
              <tr><td>{n.shortName ?? n.name}</td><td className={/delighted|happy/.test(mood) ? 'good' : /cancel|down/.test(mood) ? 'bad' : ''}>{mood}</td></tr>
              {s.state === 'pilot' || s.state === 'waiting' ? <tr><td>Answer by</td><td>{dateLabel(fromAbsWeek(s.answer!))}</td></tr> : x.order > 0 && <tr><td>Season {x.n}</td><td>{x.level.length ? `episode ${x.level.length} of ${x.order}${x.full && !x.settled ? `, ${x.full - x.order} more if it catches on` : ''}` : `starts ${dateLabel(fromAbsWeek(x.start))}`}</td></tr>}
              {last !== undefined && <tr><td>Last episode</td><td>{watching === undefined ? 'they won’t say' : `${watching.toFixed(1)}M watching`}</td></tr>}
              <tr><td>Episodes made</td><td>{s.made}{s.made < ctx.cfg.tv.reruns.from ? `, reruns from ${ctx.cfg.tv.reruns.from}` : ', in reruns'}</td></tr>
              <tr><td>An episode costs</td><td>{money(episodeCost(ctx, s, year, fullOrder(x)) + regularsCost(ctx, s, save.date))}, they pay {money(episodeFee(ctx, s, year))}</td></tr>
              <RerunRows show={s} each={episodeFee(ctx, s, year) - episodeCost(ctx, s, year, fullOrder(x)) - regularsCost(ctx, s, save.date)} />
            </tbody></table>
            <div>{ctx.cfg.tv.kinds[n.kind]!.secret ? <p className="sub">The network keeps the figures to itself.</p> : <Levels show={s} />}
              <p>{s.regulars.map((id, i) => <span key={id}>{i ? ', ' : ''}<PersonLink id={id} />{s.characters?.[id] && <span className="sub"> as {poolCharacter(ctx, save, s.characters[id]!)?.name}</span>}</span>)}{(() => { const rest = (s.planId ? ctx.db.shows[s.planId]?.cast ?? [] : []).filter((c) => !c.personId || !s.regulars.includes(c.personId)).map((c) => c.name); return rest.length ? <span className="sub">{s.regulars.length ? ', ' : ''}{rest.join(', ')}</span> : null; })()}{s.runnerId && <span className="sub">. Run by {(() => { const p = ctx.db.executives[s.runnerId]; return p ? `${p.name.first} ${p.name.last}` : 'nobody'; })()}</span>}</p>
              <p className="sub">{s.premise}</p><Moments show={s} run={run} /></div>
            <div className="showdo">
              <Haggle show={s} run={run} />
              {s.state === 'passed' && s.farewell && <button type="button" className="primary" disabled={absWeek(save.date) > s.farewell.week} onClick={() => run(() => g.tv({ do: 'farewell', id: s.id }))}>{absWeek(save.date) > s.farewell.week ? 'The goodbye offer has lapsed' : `Take ${s.farewell.order} last episodes, by ${dateLabel(fromAbsWeek(s.farewell.week))}`}</button>}
              {s.sure && <p className="sub">The season after this one is already ordered.</p>}
              {s.state !== 'passed' && !s.ending && <AskFor networkId={s.networkId} value={s.ask} label={s.state === 'pilot' ? 'Ask for' : 'Next season, ask for'} change={(n) => run(() => g.tv({ do: 'ask', id: s.id, ...(n === undefined ? {} : { n }) }))} />}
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
      </>}
    </div>
  );
}

/** The most watched shows this week as table rows, shared by the hub and this page. */
export function RatingsTable({ rows }: { rows?: number }) {
  const g = useGame();
  const ctx = playContext(ctxOf(g)!, g.save!), week = ratingsChart(ctx, g.save!, rows ?? 10), quiet = week.length < 8, chart = quiet ? seasonChart(ctx, g.save!, rows ?? 10) : week;
  if (!chart.length) return <p className="h-empty story">Nothing new on television this week.</p>;
  return <table className="h-chart num tvchart"><thead><tr><th>#</th><th>Show</th><th className="r">{quiet ? 'Average' : 'Viewers'}</th>{!quiet && <th className="r">Chg</th>}</tr></thead><tbody>
    {chart.map((r, i) => <tr key={r.id} className={r.mine ? 'you' : ''}><td>{i + 1}</td><td className="t"><b>{r.title}</b><small>{ctx.db.networks[r.networkId]?.shortName ?? ctx.db.networks[r.networkId]?.name}, {ctx.db.studios[r.studioId]?.shortName ?? 'independent'}</small></td>
      <td className="r">{r.viewers.toFixed(1)}M</td>{!quiet && <td className="r">{r.change === undefined ? <span className="neu">New</span> : `${r.change > 0 ? '+' : ''}${Math.round(r.change * 100)}%`}</td>}</tr>)}
  </tbody></table>;
}

/** This week's chart, and every rival show in town. */
function Ratings() {
  const g = useGame();
  const ctx = playContext(ctxOf(g)!, g.save!), save = g.save!, year = save.date.year;
  const [networkId, setNetwork] = useState('');
  const all = rivalShows(ctx, save).filter((v) => !networkId || v.show.networkId === networkId).sort((a, b) => ctx.db.networks[a.show.networkId]!.name.localeCompare(ctx.db.networks[b.show.networkId]!.name) || b.average - a.average);
  return <div className="showsplit ratings">
    <section className="panel"><h2>{ratingsChart(ctx, save, 8).length < 8 ? 'Most watched this season' : 'Most watched this week'}</h2><RatingsTable rows={20} /></section>
    <section className="panel"><h2>On the schedules <select aria-label="Network" value={networkId} onChange={(e) => setNetwork(e.target.value)}><option value="">Every network</option>{networksOn(ctx, year).map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}</select></h2>
      <table className="h-table num"><thead><tr><th>Show</th><th>Network</th><th>From</th><th className="r">Season</th><th className="r">Average</th><th>Standing</th></tr></thead><tbody>
        {all.map(({ show, season, state, average, onAir }) => { const v = viewersOf(ctx, show, average, year); return <tr key={show.id}><td><b>{show.title}</b><div className="sub">{ctx.db.genres[show.genre]?.name}{show.leadName && <>, with {show.leadName}</>}{show.leadId && !(save.tv?.shows ?? []).some((s) => s.state !== 'over' && s.regulars.includes(show.leadId!)) && <>, with <PersonLink id={show.leadId} /></>}</div></td>
          <td>{ctx.db.networks[show.networkId]?.shortName ?? ctx.db.networks[show.networkId]?.name}</td><td><StudioLink id={show.studioId} short /></td><td className="r">{season.n}</td><td className="r">{v === undefined ? 'kept quiet' : `${v.toFixed(1)}M`}</td>
          <td className={state === 'renewed' ? 'good' : state === 'cancelled' && !season.last ? 'bad' : ''}>{state === 'running' ? (onAir ? 'on the air' : 'waiting to hear') : season.goodbye ? 'back for a last season' : season.last ? 'ended' : season.two ? 'renewed for two' : state}</td></tr>; })}
      </tbody></table></section>
  </div>;
}

/** May: what every broadcast network kept, dropped and ordered. */
function May() {
  const g = useGame();
  const ctx = playContext(ctxOf(g)!, g.save!), save = g.save!;
  const [year, setYear] = useState(mayDecisions(ctx, save).length ? save.date.year : save.date.year - 1);
  const nets = mayDecisions(ctx, save, year), later = mayDecisions(ctx, save, year + 1).length > 0;
  const lines = (l: MayShow[], none: string) => l.length ? l.map((s) => <div key={s.title} className={s.mine ? 'mine' : ''}><b>{s.title}</b> <span className="sub">{ctx.db.studios[s.studioId]?.shortName ?? 'independent'}{s.seasons ? `, ${s.seasons} season${s.seasons === 1 ? '' : 's'}` : ''}{s.note && <>, {s.note === 'last' ? 'one last short season' : s.note === 'two' ? 'two more ordered' : 'ended as planned'}</>}</span></div>) : <span className="sub">{none}</span>;
  return <section className="maypage">
    <div className="maybar"><h2>May {year}: the networks decide</h2><span className="calyear"><button className="h-btn ghost" aria-label="Year before" disabled={year <= save.startYear - 5} onClick={() => setYear(year - 1)}>←</button><button className="h-btn ghost" aria-label="Year after" disabled={!later} onClick={() => setYear(year + 1)}>→</button></span></div>
    <table className="h-table maytable"><thead><tr><th>Network</th><th>Coming back</th><th>Cancelled</th><th>New this autumn</th></tr></thead><tbody>
      {nets.map((n) => <tr key={n.network.id}><td><b>{n.network.name}</b></td><td>{lines(n.renewed, 'Nothing')}</td><td className="gone">{lines(n.cancelled, 'Nothing')}</td><td>{lines(n.fresh, 'Nothing')}</td></tr>)}
    </tbody></table>
    <p className="sub">Cable, premium and streaming networks decide show by show, whenever a season ends.</p>
  </section>;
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

/** The people a planned show was meant for, as far as they are free. */
function planCast(ctx: SimContext, save: PlaySave, id?: string): string[] {
  const cast = id ? ctx.db.shows[id]?.cast ?? [] : [];
  if (!cast.length) return [];
  const free = new Set(regularOptions(ctx, save, ctx.db.shows[id!]!.genre).map((o) => o.actor.id));
  return cast.flatMap((c) => (c.personId && free.has(c.personId) ? [c.personId] : [])).slice(0, ctx.cfg.tv.regulars);
}

/** Idea, network, showrunner and three regulars. */
function PilotForm({ close }: { close: () => void }) {
  const g = useGame();
  const ctx = playContext(ctxOf(g)!, g.save!), save = g.save!;
  const ideas = [...showConcepts(ctx, save), ...scriptConcepts(save)], nets = networksOn(ctx, save.date.year);
  const [pick, setPick] = useState(ideas[0]?.id ?? '');
  const planNet = ctx.db.shows[ideas[0]?.planId ?? '']?.networkId;
  const [networkId, setNetwork] = useState((nets.find((x) => x.id === planNet) ?? nets[0])?.id ?? '');
  const [runnerId, setRunner] = useState('');
  const [cast, setCast] = useState<string[]>(() => planCast(ctx, save, ideas[0]?.planId));
  const [scale, setScale] = useState(1);
  const [ask, setAsk] = useState<number>();
  const [as, setAs] = useState<Record<string, string>>({});
  const [by, setBy] = useState<'fit' | 'draw' | 'fee'>('fit');
  const [error, setError] = useState('');
  const concept = ideas.find((c) => c.id === pick);
  const options = useMemo(() => (concept ? regularOptions(ctx, save, concept.genre) : []), [g.base, save, concept?.genre]);
  const [find, setFind] = useState('');
  const sorted = useMemo(() => options.filter((o) => !find || `${o.actor.name.first} ${o.actor.name.last}`.toLowerCase().includes(find.trim().toLowerCase())).sort((a, b) => (by === 'fee' ? a.fee - b.fee : b[by] - a[by])), [options, find, by]);
  const [shown, more] = useSteps(sorted, `${pick}|${by}|${find}`, 60);
  if (!concept) return <p className="h-empty">No ideas on the desk. New ones come each quarter. <button type="button" onClick={close}>Close</button></p>;
  const people = showCharacters(ctx, save), parts = Object.fromEntries(cast.flatMap((id) => (as[id] ? [[id, as[id]!]] : [])));
  const n = { concept, networkId, ...(runnerId ? { runnerId } : {}), regulars: cast, characters: parts, scale, ...(ask === undefined ? {} : { ask }) };
  const problems = showProblems(ctx, save, n), max = ctx.cfg.tv.regulars;
  const draft = { networkId, minutes: concept.minutes, scale, price: 1, regulars: cast, seasons: [] };
  const cost = episodeCost(ctx, draft, save.date.year, ask) + regularsCost(ctx, draft, save.date);
  return (
    <section className="panel pilotform"><h2>A new pilot</h2>
      <div className="pilotcols">
        <div>
          <h3>The idea</h3>
          {ideas.map((c) => <label key={c.id} className="pilotidea"><input type="radio" name="idea" checked={c.id === pick} onChange={() => { setPick(c.id); setCast(planCast(ctx, save, c.planId)); const x = c.planId && ctx.db.shows[c.planId]?.networkId; if (x && nets.some((q) => q.id === x)) setNetwork(x); }} /><span><b>{c.title}</b> <span className="sub">{ctx.db.genres[c.genre]?.name}, {c.minutes === 30 ? 'half hour' : 'hour'}, readers say {grade(c.read)}{c.scriptId && ', our film script'}{c.planId && ', due from us this year'}</span><br />{c.premise}</span></label>)}
          <h3 className="pilotmoney">The money</h3>
          <table className="kv"><tbody>
            <tr><td>Pilot, due now</td><td><b>{money(pilotCost(ctx, { networkId, scale, regulars: cast, minutes: concept.minutes }, save.date))}</b></td></tr>
            <tr><td>Each episode costs</td><td>{money(cost)}</td></tr><tr><td>They would pay</td><td>{money(episodeFee(ctx, draft, save.date.year))}</td></tr>
            <RerunRows show={draft} each={episodeFee(ctx, draft, save.date.year) - cost} />
          </tbody></table>
        </div>
        <div>
          <h3>Regulars <span className="sub">{cast.length} of {max}, the first one leads</span></h3>
          <p className="sortby">Sort by {(['fit', 'draw', 'fee'] as const).map((k) => <button type="button" key={k} className={by === k ? 'on' : ''} onClick={() => setBy(k)}>{k}</button>)} <input type="search" placeholder="Find a name" aria-label="Find an actor" value={find} onChange={(e) => setFind(e.target.value)} /></p>
          <div className="pilotcast"><table className="h-table num pick"><thead><tr><th>Actor</th><th className="r">Fit</th><th className="r">Draw</th><th className="r">An episode</th></tr></thead><tbody>
            {shown.map((o) => { const at = cast.indexOf(o.actor.id); return <tr key={o.actor.id} className={at >= 0 ? 'sel' : ''} onClick={() => setCast(at >= 0 ? cast.filter((x) => x !== o.actor.id) : cast.length < max ? [...cast, o.actor.id] : cast)}><td>{at >= 0 ? `${at + 1}. ` : ''}{o.actor.name.first} {o.actor.name.last}</td><td className="r">{o.fit}</td><td className="r">{o.draw}</td><td className="r">{money(o.fee)}</td></tr>; })}
          </tbody></table>{more}</div>
        </div>
        <div>
          <h3>The deal</h3>
          <label>Network <select value={networkId} onChange={(e) => setNetwork(e.target.value)}>{nets.map((x) => <option key={x.id} value={x.id}>{x.name}, {ctx.cfg.tv.kinds[x.kind]!.order} episodes</option>)}</select></label>
          <label>Showrunner <select value={runnerId} onChange={(e) => setRunner(e.target.value)}><option value="">The writers’ room</option>{showrunners(ctx, save).map((r) => <option key={r.person.id} value={r.person.id} disabled={r.busy}>{r.person.name.first} {r.person.name.last}{r.busy ? ' (busy)' : r.known ? `, ran a show for us: ${grade(r.known)}` : ''}</option>)}</select></label>
          <div className={asksOn(ctx) ? 'pilotpair' : undefined}><AskFor networkId={networkId} value={ask} change={setAsk} label="Ask for" /><label>Budget <select value={scale} onChange={(e) => setScale(Number(e.target.value))}><option value={0.8}>Tight</option><option value={1}>Usual</option><option value={1.3}>Generous</option></select></label></div>
          {asksOn(ctx) && ask !== undefined && <p className="sub">{askNote(ctx, networkId, ask)}</p>}
          {cast.map((id) => { const a = ctx.db.actors[id]!; return <label key={id}>{a.name.first} {a.name.last} plays <select value={as[id] ?? ''} onChange={(e) => setAs({ ...as, [id]: e.target.value })}><option value="">Someone new</option>{people.filter((c) => c.id === as[id] || !Object.values(parts).includes(c.id)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>; })}
          {problems.map((x) => <p key={x} className="bad">{x}</p>)}{error && <p role="alert" className="bad">{error}</p>}
          <div className="row"><button type="button" className="primary" disabled={problems.length > 0} onClick={() => { try { g.tv({ do: 'pilot', show: n }); close(); } catch (e) { setError((e as Error).message); } }}>Shoot the pilot</button><button type="button" onClick={close}>Not now</button></div>
        </div>
      </div>
    </section>
  );
}
