import { isGone } from '../../../engine';
import { DealBox } from './Deals';
import { wantedFor } from '../../../engine';
import { drawnRecord, posterOfRecord, PosterThumb } from '../design/art';
import { useEffect, useMemo, useRef, useState } from 'react';
import { RecordBadges } from './PeopleRecords';
import { AwardBadges } from './Awards';
import { create } from 'zustand';
import {
  YOU, absWeek, agentOf, agentsEnabled, actorFee, directorFee, genreSkills, hiddenRanges, historyFilms, isWorking, personStatsAt,
  type Actor, type Booking, type Director, type PlaySave, contractsOn, marketCtx, openDeals } from '../../../engine';
import { GENRE_NOTE, SKILL_NOTE, SkillKey, GenreCells, GenreHeads, RangeBar, SortHead, Stat } from '../components/bits';
import { Portrait } from '../components/Portrait';
import { Photo } from '../design/art';
import { dateLabel, money, personName } from '../game/format';
import { ctxOf, useGame } from '../game/store';
import { ExecutivePage } from './PlayerPage';

type Kind = 'actor' | 'director';
/** One set of search and filters, shared by the Talent page and the list beside a person, so moving between them keeps your place. */
export const useTalentFilter = create<{ kind: Kind; q: string; free: boolean; starred: boolean }>(() => ({ kind: 'actor', q: '', free: false, starred: false }));

/** What someone is booked on now, or else next. */
export const bookingOf = (save: PlaySave, id: string, now = absWeek(save.date)): Booking | undefined =>
  save.bookings.find((x) => x.personId === id && x.from <= now && x.to > now)
  ?? save.bookings.filter((x) => x.personId === id && x.from > now).sort((a, b) => a.from - b.from)[0];

/** A name that opens the person's page. */
export function PersonLink({ id }: { id: string }) {
  const g = useGame();
  const p = g.base?.db.actors[id] ?? g.base?.db.directors[id] ?? g.base?.db.executives[id];
  const you = id === YOU || (!!g.save?.player?.personId && id === g.save.player.personId);
  if (you) return <button type="button" className="namelink" onClick={(e) => { e.stopPropagation(); g.setView({ kind: 'player' }); }}>{g.save?.player?.name ?? 'You'}</button>;
  if (!p) return <>Unknown</>;
  return <button type="button" className="namelink" onClick={(e) => { e.stopPropagation(); g.setView({ kind: 'person', personId: id }); }}>{personName(p)}</button>;
}

function ShortlistStar({ id }: { id: string }) {
  const g = useGame();
  const on = !!g.save?.shortlist?.includes(id);
  return <button type="button" className={`starbtn ${on ? 'on' : ''}`} aria-pressed={on} aria-label={on ? 'Remove from the shortlist' : 'Add to the shortlist'} title={on ? 'On your shortlist' : 'Add to the shortlist'}
    onClick={(e) => { e.stopPropagation(); g.toggleShortlist(id); }}>{on ? '★' : '☆'}</button>;
}

function Status({ save, id }: { save: PlaySave; id: string }) {
  const g = useGame();
  const now = absWeek(save.date);
  const b = bookingOf(save, id, now);
  if (!b) return <span className="good">Free</span>;
  const whose = b.studioId === save.studioId ? 'yours' : g.base?.db.studios[b.studioId]?.shortName ?? 'a rival';
  return b.from <= now
    ? <span className="bad" title={`‘${b.title}’ (${whose})`}>Busy {b.to - now} wk <span className="sub">‘{b.title}’</span></span>
    : <span title={`‘${b.title}’ (${whose})`}>Free {b.from - now} wk <span className="sub">then ‘{b.title}’</span></span>;
}

const ACTOR_COLS = [['draw', 'Draw'], ['charisma', 'Char'], ['range', 'Range'], ['action', 'Action'], ['comedy', 'Comedy'], ['drama', 'Drama']] as const;
const DIRECTOR_COLS = [['vision', 'Vis'], ['craft', 'Craft'], ['actorDirection', 'Actors'], ['commercial', 'Comm']] as const;

/** Everyone working in the business, with every skill, their price and whether they're free. */
export function Talent() {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const save = g.save!;
  const { kind, q, free: freeOnly, starred } = useTalentFilter();
  const set = useTalentFilter.setState;
  const [sort, setSort] = useState('');
  const cols = kind === 'actor' ? ACTOR_COLS : DIRECTOR_COLS;
  const key = sort || (kind === 'actor' ? 'draw' : 'craft');
  const genres = Object.values(ctx.db.genres);
  const all = useMemo(() => {
    const lastYear = { year: save.date.year - 1, week: save.date.week };
    const people: (Actor | Director)[] = Object.values(kind === 'actor' ? ctx.db.actors : ctx.db.directors);
    const together = new Map<string, number>();
    for (const f of g.world.films) if (f.studioId === save.studioId) for (const c of new Set(f.credits.map((x) => x.personId))) together.set(c, (together.get(c) ?? 0) + 1);
    return people.filter((p) => isWorking(ctx.cfg, p, save.date.year, kind === 'actor' ? 8 : 0)).map((p) => {
      const before = personStatsAt(ctx.cfg, p, lastYear, ctx.statChanges).stats.draw ?? 0;
      const stats = personStatsAt(ctx.cfg, p, save.date, ctx.statChanges).stats as Record<string, number>;
      return {
        p, stats, age: save.date.year - p.birthYear, trend: Math.round((stats.draw ?? 0) - before),
        skills: genreSkills(ctx, kind, p, save.date), together: together.get(p.id) ?? 0,
        fee: kind === 'actor' ? actorFee(ctx, p as Actor, 'lead', save.date) : directorFee(ctx, p as Director, save.date),
      };
    });
  }, [ctx.db, ctx.cfg, save.date, save.statChanges, kind, g.world.films]);
  const value = (r: (typeof all)[number]) => key === 'fee' ? r.fee : key === 'age' ? r.age : key === 'together' ? r.together : r.stats[key] ?? r.skills.find((k) => k.genreId === key)?.value ?? 0;
  const busy = new Set(save.bookings.filter((b) => b.from <= absWeek(save.date) && b.to > absWeek(save.date)).map((b) => b.personId));
  const rows = all
    .filter((r) => (!q || personName(r.p).toLowerCase().includes(q.toLowerCase())) && (!freeOnly || !busy.has(r.p.id)) && (!starred || save.shortlist?.includes(r.p.id)))
    .sort((a, b) => value(b) - value(a));
  const pick = (k: Kind) => { set({ kind: k }); setSort(''); };
  return (
    <div className="h-sheet h-page talentpage">
      <div className="h-sheet-head">
        <h1>Talent</h1>
        <div className="ig-tabs inline">
          <button className={kind === 'actor' ? 'on' : ''} onClick={() => pick('actor')}>Actors</button>
          <button className={kind === 'director' ? 'on' : ''} onClick={() => pick('director')}>Directors</button>
          {agentsEnabled(ctx) && <button onClick={() => g.setView({ kind: 'agents' })}>Agents</button>}
          {contractsOn(ctx) && <button onClick={() => g.setView({ kind: 'deals' })}>Deals{openDeals(save).length > 0 && ` (${openDeals(save).length})`}</button>}
        </div>
        <span className="h-filters">
          <input type="search" placeholder="Find a name" aria-label="Find a name" value={q} onChange={(e) => set({ q: e.target.value })} />
          <label><input type="checkbox" checked={freeOnly} onChange={(e) => set({ free: e.target.checked })} /> Free now</label>
          <label><input type="checkbox" checked={starred} onChange={(e) => set({ starred: e.target.checked })} /> ★ Shortlist</label>
          <span className="sub">{rows.length} of {all.length}</span>
        </span>
      </div>
      <SkillKey kind={kind} />
      <div className="h-scrollbox">
        <table className="h-table num talent">
          <thead className="stick">
            <tr className="groups">
              <th colSpan={kind === 'actor' ? 5 : 4} /><th colSpan={cols.length - (kind === 'actor' ? 1 : 0)}>{kind === 'actor' ? 'Acting skills' : 'Directing skills'}</th>
              <th colSpan={genres.length}>Genre fit · ▲ strength ▼ weakness</th><th colSpan={3} />
            </tr>
            <tr>
              <th /><th /><th>Name</th><SortHead id="age" label="Age" sort={key} onSort={setSort} />
              {cols.map(([id, label]) => <SortHead key={id} id={id} label={label} sort={key} onSort={setSort} />)}
              <GenreHeads genres={genres} sort={key} onSort={setSort} />
              <SortHead id="fee" label={kind === 'actor' ? 'Lead fee' : 'Fee'} sort={key} onSort={setSort} />
              <SortHead id="together" label="With us" title="Films made with your studio" sort={key} onSort={setSort} />
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.p.id} className="link" onClick={() => g.setView({ kind: 'person', personId: r.p.id })}>
                <td><ShortlistStar id={r.p.id} /></td>
                <td><Portrait person={r.p} size={26} /></td>
                <td className="nm"><b><PersonLink id={r.p.id} /></b></td>
                <td>{r.age}</td>
                {cols.map(([id]) => <td key={id}><Stat v={r.stats[id]!} />{id === 'draw' && r.trend !== 0 && <i className={`trend ${r.trend > 0 ? 'good' : 'bad'}`} title="Change over the last year">{r.trend > 0 ? '+' : ''}{r.trend}</i>}</td>)}
                <GenreCells skills={r.skills} />
                <td>{money(r.fee)}</td>
                <td>{r.together || ''}</td>
                <td className="st"><Status save={save} id={r.p.id} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="h-empty">{starred && !save.shortlist?.length ? 'Your shortlist is empty. Click a ☆ to add someone.' : 'Nobody matches.'}</p>}
      </div>
    </div>
  );
}

const LABEL: Record<string, string> = {
  draw: 'Draw', charisma: 'Charisma', range: 'Range', action: 'Action', comedy: 'Comedy', drama: 'Drama',
  vision: 'Vision', craft: 'Craft', actorDirection: 'Work with actors', commercial: 'Commercial sense',
  consistency: 'Steady', ego: 'Ego', leakRisk: 'Leaks', professionalism: 'Pro',
};

/** One person: who they are, what they can do, what you've learned, and everything they've made. */
export function PersonPage({ personId }: { personId: string }) {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const save = g.save!;
  const actor = ctx.db.actors[personId];
  const director = ctx.db.directors[personId];
  const p = actor ?? director;
  const films = useMemo(() => historyFilms(ctx.db, g.world, save.startYear)
    .filter((f) => f.credits.some((c) => c.personId === personId)).sort((a, b) => b.year - a.year || b.week - a.week), [ctx.db, g.world, save.startYear, personId]);
  if (!p && ctx.db.executives[personId]) return <ExecutivePage id={personId} />;
  if (!p) return <div className="h-sheet"><p>No such person in this game.</p></div>;
  const kind = actor ? 'actor' : 'director';
  const stats = personStatsAt(ctx.cfg, p, save.date, ctx.statChanges).stats as Record<string, number>;
  const hidden = hiddenRanges(ctx, save, p);
  const agent = agentsEnabled(ctx) && isWorking(ctx.cfg, p, save.date.year, 0) ? agentOf(ctx, p.id, save.date.year) : undefined;
  const now = absWeek(save.date);
  const market = marketCtx(ctx);
  const booked = save.bookings.filter((b) => b.personId === personId && b.to > now).sort((a, b) => a.from - b.from);
  const working = isWorking(ctx.cfg, p, save.date.year, 0);
  const first = Math.max(p.debutYear, save.date.year - 20);
  const drawYears = actor ? Array.from({ length: Math.max(1, save.date.year - first + 1) }, (_, i) => {
    const year = first + i;
    return { year, draw: personStatsAt(ctx.cfg, p, { year, week: year === save.date.year ? save.date.week : 52 }, ctx.statChanges).stats.draw ?? 0 };
  }) : [];
  const ours = films.filter((f) => f.studioId === save.studioId).length;
  const skills = genreSkills(ctx, kind, p, save.date);
  const met = new Map<string, number>();
  for (const f of films) for (const id of new Set(f.credits.map((c) => c.personId))) if (id !== personId && (ctx.db.actors[id] ?? ctx.db.directors[id])) met.set(id, (met.get(id) ?? 0) + 1);
  const often = [...met].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const bar = (k: string, label: string, v: number, mark?: React.ReactNode) => [
    <span key={k}>{label} {mark}</span>, <div key={`${k}b`} className={`meter${v >= 80 ? ' hot' : ''}`}><i style={{ width: `${Math.min(100, v)}%` }} /></div>, <b key={`${k}v`}>{Math.round(v)}</b>];
  return (
    <div className="personpage">
      <PeopleList kind={kind} personId={personId} />
      <div className="mid">
        <section className="pn person">
          <h1 className="bar">{personName(p)} <ShortlistStar id={p.id} /><small>{kind === 'actor' ? 'Actor' : 'Director'}{p.died && isGone(ctx.db, p.id) ? `, died ${p.died.year}` : !working && (p.attachedTo?.length ? `, comes with ${p.attachedTo.map((f) => `‘${ctx.db.planned_films[f]?.title ?? 'one film'}’`).slice(0, 2).join(' and ')} only` : ', not working now')} · {save.date.year - p.birthYear} years old · debut {p.debutYear} · {films.length} film{films.length === 1 ? '' : 's'}{ours > 0 && `, ${ours} with us`}</small></h1>
          <div className="pcard">
            <div><div className="frame"><Photo person={p} year={save.date.year} /><b><Status save={save} id={p.id} /></b></div>
              {typeof p.ext?.photo === 'string' && <p className="sub photo-credit">{p.ext.photo}</p>}</div>
            <div>
              {stats.draw !== undefined && <><h3>Fame</h3><div className="sk">{bar('draw', 'Draw', stats.draw)}</div></>}
              <h3 title={SKILL_NOTE[kind]}>{kind === 'actor' ? 'Acting skills' : 'Directing skills'}</h3>
              <div className="sk">{Object.entries(stats).filter(([k]) => k !== 'draw').map(([k, v]) => bar(k, LABEL[k] ?? k, v))}</div>
              <h3>What you know about them</h3>
              {Object.entries(hidden).map(([k, r]) => <RangeBar key={k} label={LABEL[k] ?? k} r={r} bad={k === 'ego' || k === 'leakRisk'} />)}
            </div>
            <div>
              <h3 title={GENRE_NOTE[kind]}>Genre fit</h3>
              <div className="sk">{skills.map((k) => bar(k.genreId, ctx.db.genres[k.genreId]?.name ?? k.genreId, k.value, k.mark && <i className={`gmark ${k.mark}`} title={k.mark}>{k.mark === 'strength' ? '▲' : '▼'}</i>))}</div>
              <p className="skillnote">{GENRE_NOTE[kind]}</p>
            </div>
          </div>
          {wantedFor(ctx, save, p.id).map((w) => <p key={w.title + w.character} className="pbio">Fans want them as <b>{w.character}</b> in ‘{w.title}’ ({w.pick.share}% of the noise).</p>)}
          {p.bio && <p className="pbio">{p.bio}</p>}
        </section>
        <section className="pn">
          <h3 className="bar">Filmography<small>{films.length} film{films.length === 1 ? '' : 's'}</small></h3>
          <div className="well scrolltable">{films.length ? (
        <table className="h-table num">
          <thead><tr><th>Year</th><th>Film</th><th>Part</th><th>Studio</th><th>Genre</th><th className="r">Worldwide</th><th className="r">Critics</th><th className="r">Audiences</th></tr></thead>
          <tbody>{films.map((f) => {
            const mine = f.source === 'player' && save.films.some((x) => x.id === f.id);
            const showing = f.source !== 'pack' && absWeek({ year: f.year, week: f.week }) > now - 12;
            return (
              <tr key={f.id} className={`${mine ? 'link' : ''} ${f.studioId === save.studioId ? 'you' : ''}`} onClick={() => mine && g.setView({ kind: 'results', filmId: f.id })}>
                <td title={dateLabel({ year: f.year, week: f.week })}>{f.year}</td><td><PosterThumb db={ctx.db} poster={posterOfRecord(ctx.db, f)} film={drawnRecord(f)} /><b>{f.title}</b></td>
                <td>{[...new Set(f.credits.filter((c) => c.personId === personId).map((c) => (c.as ? `${c.as} (${c.role.replace('_', '-')})` : c.role.replace('_', '-'))))].join(', ')}</td>
                <td>{ctx.db.studios[f.studioId]?.shortName ?? 'Indie'}</td><td>{ctx.db.genres[f.genre]?.name}</td>
                <td className="r">{showing ? 'in theaters' : money(f.domestic + f.international)}</td><td className="r">{f.criticScore}</td><td className="r">{f.audienceScore}</td>
              </tr>
            );
          })}</tbody>
        </table>
      ) :<p className="story">No films yet.</p>}</div>
        </section>
      </div>
      <div className="side">
        <AwardBadges id={p.id} />
        <RecordBadges id={p.id} />
        <section className="pn">
          <h3 className="bar">Asks for</h3>
          <div className="sec">
            <table className="kv"><tbody>
              {actor ? (['lead', 'co_lead', 'supporting', 'ensemble', 'voice', 'cameo'] as const).filter((r) => ctx.cfg.casting.ensembles || (r !== 'co_lead' && r !== 'ensemble')).map((r) => <tr key={r}><td>{r === 'co_lead' ? 'Co-lead' : r[0]!.toUpperCase() + r.slice(1)}</td><td><b>{money(actorFee(market, actor, r, save.date))}</b></td></tr>)
                : <tr><td>Per film</td><td><b>{money(directorFee(market, director!, save.date))}</b></td></tr>}
              {agent && <tr><td>Agent</td><td><button type="button" className="namelink" onClick={() => g.setView({ kind: 'agents', agentId: agent.id })}>{agent.name}</button><div className="sub">{agent.agency}</div></td></tr>}
            </tbody></table>
          </div>
        </section>
        {contractsOn(ctx) && <DealBox key={p.id} personId={p.id} />}
        <section className="pn">
          <h3 className="bar">Booked</h3>
          <div className="sec">{booked.length ? booked.map((b) => <p key={b.filmId + b.from}><b>{b.title}</b>, {ctx.db.studios[b.studioId]?.shortName ?? 'Indie'} <span className="sub">{b.from <= now ? `for another ${b.to - now} wk` : `starts in ${b.from - now} wk`}</span></p>) : <p className="h-empty">Nothing on the books.</p>}</div>
        </section>
        {drawYears.length > 1 && (
          <section className="pn">
            <h3 className="bar">Draw by year</h3>
            <div className="sec">
              <div className="drawbars" role="img" aria-label={`Draw from ${drawYears[0]!.year} to ${drawYears.at(-1)!.year}: ${drawYears.map((d) => Math.round(d.draw)).join(', ')}`}>
                {drawYears.map((d) => <i key={d.year} style={{ height: `${Math.max(3, d.draw)}%` }} title={`${d.year}: ${Math.round(d.draw)}`} />)}
              </div>
              <div className="drawaxis"><span>{drawYears[0]!.year}</span><span>{drawYears.at(-1)!.year}</span></div>
            </div>
          </section>
        )}
        {often.length > 0 && (
          <section className="pn">
            <h3 className="bar">Works with most</h3>
            <table className="h-chart num"><tbody>{often.map(([id, n]) => <tr key={id}><td><span className="who"><Portrait person={(ctx.db.actors[id] ?? ctx.db.directors[id])!} size={20} /><PersonLink id={id} /></span></td><td className="r">{n} films</td></tr>)}</tbody></table>
          </section>
        )}
      </div>
    </div>
  );
}

/** Everyone in the business down the left of a person's page: search, filter, and click through. */
function PeopleList({ kind, personId }: { kind: Kind; personId: string }) {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const save = g.save!;
  const f = useTalentFilter();
  const set = useTalentFilter.setState;
  const picked = useRef<HTMLButtonElement>(null);
  // Following a link to a director while the list shows actors brings the list along.
  useEffect(() => { if (f.kind !== kind) set({ kind }); }, [personId]);
  useEffect(() => { picked.current?.scrollIntoView({ block: 'nearest' }); }, [personId, f.kind]);
  const all = useMemo(() => {
    const people: (Actor | Director)[] = Object.values(f.kind === 'actor' ? ctx.db.actors : ctx.db.directors);
    return people.filter((p) => isWorking(ctx.cfg, p, save.date.year, f.kind === 'actor' ? 8 : 0)).map((p) => {
      const st = personStatsAt(ctx.cfg, p, save.date, ctx.statChanges).stats as Record<string, number>;
      return { p, v: Math.round((f.kind === 'actor' ? st.draw : st.craft) ?? 0), best: genreSkills(ctx, f.kind, p, save.date).filter((k) => k.mark === 'strength').map((k) => ctx.db.genres[k.genreId]?.name).join(', ') };
    }).sort((a, b) => b.v - a.v);
  }, [ctx.db, ctx.cfg, save.date, save.statChanges, f.kind]);
  const now = absWeek(save.date);
  const busy = useMemo(() => new Set(save.bookings.filter((b) => b.from <= now && b.to > now).map((b) => b.personId)), [save.bookings, now]);
  const rows = all.filter((r) => (!f.q || personName(r.p).toLowerCase().includes(f.q.toLowerCase())) && (!f.free || !busy.has(r.p.id)) && (!f.starred || save.shortlist?.includes(r.p.id)));
  return (
    <section className="pn plist">
      <h3 className="bar">Talent<small>{rows.length} of {all.length}</small></h3>
      <div className="plist-tools">
        <input type="search" placeholder="Find a name" aria-label="Find a name" value={f.q} onChange={(e) => set({ q: e.target.value })} />
        <select aria-label="Who to list" value={f.kind} onChange={(e) => set({ kind: e.target.value as Kind })}><option value="actor">Actors, by draw</option><option value="director">Directors, by craft</option></select>
        <label><input type="checkbox" checked={f.free} onChange={(e) => set({ free: e.target.checked })} /> Free now</label>
        <label><input type="checkbox" checked={f.starred} onChange={(e) => set({ starred: e.target.checked })} /> Shortlist</label>
      </div>
      <div className="well">
        {rows.map(({ p, v, best }) => (
          <button key={p.id} ref={p.id === personId ? picked : undefined} className={`pitem ${p.id === personId ? 'on' : ''}`} aria-current={p.id === personId ? 'true' : undefined} onClick={() => g.setView({ kind: 'person', personId: p.id })}>
            <Portrait person={p} size={32} /><span>{personName(p)}<small>{busy.has(p.id) ? 'Busy' : 'Free'}{best && ` · ${best}`}</small></span><b>{v}</b>
          </button>
        ))}
        {!rows.length && <p className="story">Nobody matches.</p>}
      </div>
    </section>
  );
}
