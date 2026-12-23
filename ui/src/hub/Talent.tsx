import { useMemo, useState } from 'react';
import {
  absWeek, agentOf, agentsEnabled, actorFee, directorFee, genreSkills, hiddenRanges, historyFilms, isWorking, personStatsAt,
  type Actor, type Booking, type Director, type PlaySave,
} from '../../../engine';
import { GENRE_NOTE, SKILL_NOTE, SkillKey, GenreCells, GenreHeads, GenreList, RangeBar, SortHead, Stat } from '../components/bits';
import { Portrait } from '../components/Portrait';
import { dateLabel, money, personName } from '../game/format';
import { ctxOf, useGame } from '../game/store';

/** What someone is booked on now, or else next. */
export const bookingOf = (save: PlaySave, id: string, now = absWeek(save.date)): Booking | undefined =>
  save.bookings.find((x) => x.personId === id && x.from <= now && x.to > now)
  ?? save.bookings.filter((x) => x.personId === id && x.from > now).sort((a, b) => a.from - b.from)[0];

/** A name that opens the person's page. */
export function PersonLink({ id }: { id: string }) {
  const g = useGame();
  const p = g.base?.db.actors[id] ?? g.base?.db.directors[id];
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
  const [kind, setKind] = useState<'actor' | 'director'>('actor');
  const [sort, setSort] = useState('');
  const [q, setQ] = useState('');
  const [freeOnly, setFree] = useState(false);
  const [starred, setStarred] = useState(false);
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
  const pick = (k: 'actor' | 'director') => { setKind(k); setSort(''); };
  return (
    <div className="h-sheet tex h-page">
      <div className="h-sheet-head">
        <h1>Talent</h1>
        <div className="ig-tabs inline">
          <button className={kind === 'actor' ? 'on' : ''} onClick={() => pick('actor')}>Actors</button>
          <button className={kind === 'director' ? 'on' : ''} onClick={() => pick('director')}>Directors</button>
          {agentsEnabled(ctx) && <button onClick={() => g.setView({ kind: 'agents' })}>Agents</button>}
        </div>
        <span className="h-filters">
          <input type="search" placeholder="Find a name" aria-label="Find a name" value={q} onChange={(e) => setQ(e.target.value)} />
          <label><input type="checkbox" checked={freeOnly} onChange={(e) => setFree(e.target.checked)} /> Free now</label>
          <label><input type="checkbox" checked={starred} onChange={(e) => setStarred(e.target.checked)} /> ★ Shortlist</label>
          <span className="sub">{rows.length} of {all.length}</span>
        </span>
      </div>
      <SkillKey kind={kind} />
      <div className="h-scrollbox">
        <table className="h-table num talent">
          <thead>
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
                <td><Portrait person={r.p} size={20} /></td>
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
  if (!p) return <div className="h-sheet tex"><p>No such person in this game.</p></div>;
  const kind = actor ? 'actor' : 'director';
  const stats = personStatsAt(ctx.cfg, p, save.date, ctx.statChanges).stats as Record<string, number>;
  const hidden = hiddenRanges(ctx, save, p);
  const agent = agentsEnabled(ctx) && isWorking(ctx.cfg, p, save.date.year, 0) ? agentOf(ctx, p.id, save.date.year) : undefined;
  const now = absWeek(save.date);
  const booked = save.bookings.filter((b) => b.personId === personId && b.to > now).sort((a, b) => a.from - b.from);
  const working = isWorking(ctx.cfg, p, save.date.year, 0);
  const first = Math.max(p.debutYear, save.date.year - 20);
  const drawYears = actor ? Array.from({ length: Math.max(1, save.date.year - first + 1) }, (_, i) => {
    const year = first + i;
    return { year, draw: personStatsAt(ctx.cfg, p, { year, week: year === save.date.year ? save.date.week : 52 }, ctx.statChanges).stats.draw ?? 0 };
  }) : [];
  const ours = films.filter((f) => f.studioId === save.studioId).length;
  return (
    <div className="h-sheet tex h-page person">
      <div className="h-sheet-head">
        <Portrait person={p} size={72} />
        <div>
          <div className="h-kicker">{kind === 'actor' ? 'Actor' : 'Director'}{!working && ' · not working now'}</div>
          <h1>{personName(p)} <ShortlistStar id={p.id} /></h1>
          <div className="sub">{save.date.year - p.birthYear} years old · debut {p.debutYear} · {films.length} film{films.length === 1 ? '' : 's'}{ours > 0 && `, ${ours} with us`} · <Status save={save} id={p.id} /></div>
          {typeof p.ext?.photo === 'string' && <div className="sub photo-credit">{p.ext.photo}</div>}
        </div>
        <button className="h-btn ghost" onClick={() => g.setView({ kind: 'talent' })}>All talent</button>
      </div>
      {p.bio && <p className="h-deck">{p.bio}</p>}
      <div className="person-grid">
        <section>
          {stats.draw !== undefined && <><h3 className="h-kicker">Fame</h3><div className="genrelist one"><div><span>Draw</span><Stat v={stats.draw} /><i /></div></div></>}
          <h3 className="h-kicker">{kind === 'actor' ? 'Acting skills' : 'Directing skills'}</h3>
          <p className="skillnote">{SKILL_NOTE[kind]}</p>
          <div className="genrelist one">{Object.entries(stats).filter(([k]) => k !== 'draw').map(([k, v]) => <div key={k}><span>{LABEL[k] ?? k}</span><Stat v={v} /><i /></div>)}</div>
          <h3 className="h-kicker">What you know about them</h3>
          {Object.entries(hidden).map(([k, r]) => <RangeBar key={k} label={LABEL[k] ?? k} r={r} bad={k === 'ego' || k === 'leakRisk'} />)}
        </section>
        <section>
          <h3 className="h-kicker">Genre fit</h3>
          <p className="skillnote">{GENRE_NOTE[kind]}</p>
          <GenreList skills={genreSkills(ctx, kind, p, save.date)} />
        </section>
        <section>
          <h3 className="h-kicker">Asks for</h3>
          <div className="genrelist one">
            {actor ? (['lead', 'co_lead', 'supporting', 'ensemble', 'voice', 'cameo'] as const).filter((r) => ctx.cfg.casting.ensembles || (r !== 'co_lead' && r !== 'ensemble')).map((r) => <div key={r}><span>{r === 'co_lead' ? 'Co-lead' : r[0]!.toUpperCase() + r.slice(1)}</span><b>{money(actorFee(ctx, actor, r, save.date))}</b><i /></div>)
              : <div><span>Per film</span><b>{money(directorFee(ctx, director!, save.date))}</b><i /></div>}
          </div>
          {agent && <p className="skillnote">Agent: <button type="button" className="namelink" onClick={() => g.setView({ kind: 'agents', agentId: agent.id })}>{agent.name}</button>, {agent.agency}</p>}
          <h3 className="h-kicker">Booked</h3>
          {booked.length ? booked.map((b) => <div key={b.filmId + b.from}>‘{b.title}’, {ctx.db.studios[b.studioId]?.shortName ?? 'Indie'} <span className="sub">{b.from <= now ? `until week ${b.to - now} from now` : `starts in ${b.from - now} wk`}</span></div>) : <p className="h-empty">Nothing on the books.</p>}
          {drawYears.length > 1 && (
            <>
              <h3 className="h-kicker">Draw by year</h3>
              <div className="drawbars" role="img" aria-label={`Draw from ${drawYears[0]!.year} to ${drawYears.at(-1)!.year}: ${drawYears.map((d) => Math.round(d.draw)).join(', ')}`}>
                {drawYears.map((d) => <i key={d.year} style={{ height: `${Math.max(3, d.draw)}%` }} title={`${d.year}: ${Math.round(d.draw)}`} />)}
              </div>
              <div className="drawaxis"><span>{drawYears[0]!.year}</span><span>{drawYears.at(-1)!.year}</span></div>
            </>
          )}
        </section>
      </div>
      <h3 className="h-kicker">Filmography</h3>
      {films.length ? (
        <table className="h-table num">
          <thead><tr><th>Year</th><th>Film</th><th>Part</th><th>Studio</th><th>Genre</th><th className="r">Worldwide</th><th className="r">Critics</th><th className="r">Audiences</th></tr></thead>
          <tbody>{films.map((f) => {
            const mine = f.source === 'player' && save.films.some((x) => x.id === f.id);
            const showing = f.source !== 'pack' && absWeek({ year: f.year, week: f.week }) > now - 12;
            return (
              <tr key={f.id} className={`${mine ? 'link' : ''} ${f.studioId === save.studioId ? 'you' : ''}`} onClick={() => mine && g.setView({ kind: 'results', filmId: f.id })}>
                <td title={dateLabel({ year: f.year, week: f.week })}>{f.year}</td><td><b>{f.title}</b></td>
                <td>{[...new Set(f.credits.filter((c) => c.personId === personId).map((c) => (c.as ? `${c.as} (${c.role.replace('_', '-')})` : c.role.replace('_', '-'))))].join(', ')}</td>
                <td>{ctx.db.studios[f.studioId]?.shortName ?? 'Indie'}</td><td>{ctx.db.genres[f.genre]?.name}</td>
                <td className="r">{showing ? 'in theaters' : money(f.domestic + f.international)}</td><td className="r">{f.criticScore}</td><td className="r">{f.audienceScore}</td>
              </tr>
            );
          })}</tbody>
        </table>
      ) : <p className="h-empty">No films yet.</p>}
    </div>
  );
}
