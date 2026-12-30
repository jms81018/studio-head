import { useSteps } from '../components/bits';
import { useMemo, useState, type ReactNode } from 'react';
import {
  absWeek, awardBodies, awardHistory, awardName, awardNight, categoryName, historyFilms, honours, nominationWeek, raceOdds, raceWeek,
  type AwardBody, type AwardRecord, type AwardSeason, type FilmRecord, type Nominee,
} from '../../../engine';
import { Photo, RecordPoster } from '../design/art';
import { dateLabel, personName } from '../game/format';
import { ctxOf, useGame, type HubView } from '../game/store';
import { studioShort } from './Hub';
import { PersonLink } from './Talent';

/** Everything the awards screens read: the bodies, every award ever given, and films by id. */
export function useAwards() {
  const g = useGame();
  const ctx = ctxOf(g)!, save = g.save!, world = g.world;
  const films = useMemo(() => new Map(historyFilms(ctx.db, world, save.startYear).map((f) => [f.id, f])), [ctx, world, save.startYear]);
  const records = useMemo(() => awardHistory(ctx, save, world), [ctx, world, save.startYear, save.date.year]);
  return { g, ctx, save, films, records, bodies: awardBodies(ctx) };
}

const dateOf = (w: number) => dateLabel({ year: Math.floor(w / 52), week: (w % 52) + 1 });
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const pct = (x: number) => (x < 0.01 ? 'under 1%' : x > 0.99 ? 'over 99%' : `${Math.round(x * 100)}%`);

/** A film's title, opening its page when there is one. */
function FilmName({ f, name }: { f: FilmRecord | undefined; name?: string | undefined }) {
  const g = useGame();
  if (!f) return <span className={name ? '' : 'sub'}>{name ?? 'A film'}</span>;
  return f.source === 'player' ? <button className="namelink" onClick={() => g.setView({ kind: 'results', filmId: f.id })}>{f.title}</button> : <span>{f.title}</span>;
}

type Tab = 'season' | 'past' | 'most';

export function AwardsPage({ initialTab = 'season' }: { initialTab?: Tab | undefined }) {
  const a = useAwards();
  const [tab, setTab] = useState<Tab>(initialTab);
  return (
    <div className="h-sheet awards">
      <div className="h-sheet-head">
        <div><div className="h-kicker">Awards season</div><h1 style={{ margin: 0 }}>Awards</h1></div>
        <button className="h-btn ghost" onClick={() => a.g.setView({ kind: 'hub' })}>Back to the office</button>
      </div>
      {!a.bodies.length ? <p>Nobody gives awards in this universe. A mod can add them with an awards.json file.</p> : <>
        <div className="ig-tabs">
          {([['season', 'This season'], ['past', 'Past winners'], ['most', 'Most honoured']] as [Tab, string][]).map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
        </div>
        {tab === 'season' ? <Season a={a} /> : tab === 'past' ? <PastWinners a={a} /> : <MostHonoured a={a} />}
      </>}
    </div>
  );
}

type A = ReturnType<typeof useAwards>;

function Season({ a: { g, ctx, save, films, bodies } }: { a: A }) {
  const now = absWeek(save.date);
  const running = save.awards?.find((s) => !s.done);
  const [pick, setPick] = useState<string>();
  const id = pick ?? running?.awardId ?? [...(save.awards ?? [])].sort((x, y) => awardNight(ctx.db.awards[y.awardId]!, y.year) - awardNight(ctx.db.awards[x.awardId]!, x.year))[0]?.awardId ?? bodies.find((b) => b.nominations !== undefined)?.id ?? bodies[0]!.id;
  const b = bodies.find((x) => x.id === id) ?? bodies[0]!, season = save.awards?.find((s) => s.awardId === b.id);
  const next = [save.date.year - 1, save.date.year].flatMap((y) => [nominationWeek(b, y), awardNight(b, y)].map((w, i) => ({ w, y, what: i ? 'Winners' : 'Nominees' }))).filter((x): x is { w: number; y: number; what: string } => x.w !== undefined && x.w > now).sort((x, y) => x.w - y.w);
  return (
    <>
      <div className="aw-bodies">
        {bodies.map((x) => <button key={x.id} className={`h-btn ${x.id === b.id ? 'primary' : 'ghost'}`} onClick={() => setPick(x.id)}>{x.name}</button>)}
        <span className="sub">{next.slice(0, 2).map((x) => `${x.what} for the films of ${x.y}: ${dateOf(x.w)}`).join(' · ')}</span>
      </div>
      <p className="sub aw-bio">{b.bio}</p>
      {!season ? <p>Nothing yet. {b.nominations === undefined ? 'It names no nominees: only the winners are announced.' : 'The nominees will be listed here, with the odds the trades give them.'}</p>
        : <>
          {season.done && b.nominations !== undefined && <p><button className="h-btn" onClick={() => g.setView({ kind: 'ceremony', awardId: b.id })}>Watch the night of {season.year} again</button></p>}
          <SeasonTable b={b} season={season} films={films} now={now} />
        </>}
    </>
  );
}

function SeasonTable({ b, season, films, now }: { b: AwardBody; season: AwardSeason; films: Map<string, FilmRecord>; now: number }) {
  const g = useGame(), ctx = ctxOf(g)!, save = g.save!;
  const weeks = season.done ? raceWeek(b, season.year, awardNight(b, season.year) - 1) : raceWeek(b, season.year, now);
  const odds = useMemo(() => season.categories.map((c) => raceOdds(b, season.year, save.saveSeed, c, weeks)), [b, season, weeks, save.saveSeed]);
  const won = (cat: string, n: Nominee) => !!season.done && g.world.awards.some((r) => r.won && r.awardId === b.id && r.year === season.year && r.category === cat && r.filmId === n.filmId && r.personId === n.personId);
  return (
    <div className="aw-grid">
      {season.categories.map((c, ci) => (
        <section key={c.id} className="pn">
          <h3 className="bar">{categoryName(b, c.id)}<small>{season.done ? `films of ${season.year}` : 'the trades say'}</small></h3>
          <table className="h-chart"><tbody>
            {c.nominees.map((n, i) => ({ n, p: odds[ci]![i]! })).filter(({ n }) => b.nominations !== undefined || won(c.id, n)).sort((x, y) => Number(won(c.id, y.n)) - Number(won(c.id, x.n)) || y.p - x.p).map(({ n, p }) => {
              const f = films.get(n.filmId), ours = f?.studioId === save.studioId;
              return (
                <tr key={n.filmId + (n.personId ?? '')} className={`${ours ? 'you' : ''} ${won(c.id, n) ? 'aw-won' : ''}`}>
                  <td>{(n.personId || n.person) && <>{n.personId ? <PersonLink id={n.personId} /> : <b>{n.person}</b>}<br /></>}<span className={n.personId || n.person ? 'sub' : ''}><FilmName f={f} name={n.film} />{f && <> · {studioShort(ctx, f.studioId)}</>}</span></td>
                  <td className="r">{season.done ? won(c.id, n) ? <b>Won</b> : '' : pct(p)}</td>
                </tr>
              );
            })}
          </tbody></table>
        </section>
      ))}
    </div>
  );
}

function PastWinners({ a: { ctx, save, films, records, bodies } }: { a: A }) {
  const [id, setId] = useState(bodies.find((b) => b.nominations !== undefined)?.id ?? bodies[0]!.id);
  const [cat, setCat] = useState('');
  const [q, setQ] = useState('');
  const b = bodies.find((x) => x.id === id)!;
  const text = (r: AwardRecord) => `${r.personId ? personLabel(ctx.db, r.personId) : ''} ${films.get(r.filmId ?? '')?.title ?? ''} ${r.year}`.toLowerCase();
  const rows = records.filter((r) => r.awardId === id && r.won && (!cat || r.category === cat) && (!q || text(r).includes(q.toLowerCase()))).reverse();
  const order = new Map(b.categories.map((c, i) => [c.id, i]));
  rows.sort((x, y) => y.year - x.year || (order.get(x.category) ?? 99) - (order.get(y.category) ?? 99));
  const [shown, more] = useSteps(rows, `${id}|${cat}|${q}`, 200);
  return (
    <>
      <div className="aw-bodies">
        {bodies.map((x) => <button key={x.id} className={`h-btn ${x.id === id ? 'primary' : 'ghost'}`} onClick={() => { setId(x.id); setCat(''); }}>{x.name}</button>)}
        <select aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Every category</option>{b.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <input type="search" placeholder="Find a name, film or year" aria-label="Find a name, film or year" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="h-scrollbox"><table className="h-table">
        <thead className="stick"><tr><th>Films of</th><th>Category</th><th>Winner</th><th>Film</th><th>Studio</th></tr></thead>
        <tbody>{shown.map((r) => {
          const f = films.get(r.filmId ?? '');
          return <tr key={r.category + r.year + (r.filmId ?? r.film ?? '') + (r.personId ?? r.person ?? '')} className={f?.studioId === save.studioId ? 'you' : ''}><td>{r.year}</td><td>{categoryName(b, r.category)}</td><td>{r.personId ? <PersonLink id={r.personId} /> : r.person ?? <FilmName f={f} name={r.film} />}</td><td>{(r.personId || r.person) && <FilmName f={f} name={r.film} />}</td><td>{studioShort(ctx, f?.studioId ?? '')}</td></tr>;
        })}</tbody>
      </table>{more}{!rows.length && <p className="h-empty">{records.some((r) => r.awardId === id) ? 'Nothing matches.' : b.past ? 'No winners yet.' : 'The years before this game aren’t in the database, so the list starts with the first night you see.'}</p>}</div>
    </>
  );
}

const personLabel = (db: ReturnType<typeof useAwards>['ctx']['db'], id: string) => { const p = db.actors[id] ?? db.directors[id]; return p ? personName(p) : ''; };

function MostHonoured({ a: { g, ctx, save, films, records } }: { a: A }) {
  const lists: { title: string; by: (r: AwardRecord) => string | undefined; name: (id: string) => ReactNode }[] = [
    { title: 'Actors', by: (r) => (r.personId && ctx.db.actors[r.personId] ? r.personId : undefined), name: (id) => <PersonLink id={id} /> },
    { title: 'Directors', by: (r) => (r.personId && ctx.db.directors[r.personId] ? r.personId : undefined), name: (id) => <PersonLink id={id} /> },
    { title: 'Films', by: (r) => r.filmId, name: (id) => <><FilmName f={films.get(id)} /> <span className="sub">{films.get(id)?.year}</span></> },
    { title: 'Studios', by: (r) => films.get(r.filmId ?? '')?.studioId, name: (id) => <button className="namelink" onClick={() => g.setView({ kind: 'studio', studioId: id })}>{ctx.db.studios[id]?.name ?? 'An independent'}</button> },
  ];
  const near = honours(records, (r) => r.personId).filter((h) => !h.wins).sort((x, y) => y.nominations - x.nominations).slice(0, 5);
  return (
    <>
      <div className="aw-grid four">
        {lists.map((l) => (
          <section key={l.title} className="pn"><h3 className="bar">{l.title}<small>wins / nominations</small></h3>
            <table className="h-chart num"><tbody>{honours(records, l.by).filter((h) => h.wins).slice(0, 12).map((h, i) => <tr key={h.id} className={h.id === save.studioId || films.get(h.id)?.studioId === save.studioId ? 'you' : ''}><td>{i + 1}</td><td>{l.name(h.id)}</td><td className="r"><b>{h.wins}</b> / {h.nominations}</td></tr>)}</tbody></table>
          </section>
        ))}
      </div>
      {near.length > 0 && <p className="aw-near">Most nominations without a win: {near.map((h, i) => <span key={h.id}>{i > 0 && ', '}<PersonLink id={h.id} /> ({h.nominations})</span>)}.</p>}
    </>
  );
}

/** Wins and nominations on a person's page. */
export function AwardBadges({ id }: { id: string }) {
  const { g, ctx, films, records } = useAwards();
  const mine = records.filter((r) => r.personId === id && ctx.db.awards[r.awardId]).reverse();
  if (!mine.length) return null;
  const won = mine.filter((r) => r.won), up = mine.filter((r) => !r.won);
  const say = (r: AwardRecord) => `${categoryName(ctx.db.awards[r.awardId], r.category)}, ${r.year}, ‘${films.get(r.filmId ?? '')?.title ?? 'a film'}’`;
  return (
    <section className="pn">
      <h3 className="bar">Awards<small>{won.length} won, {up.length} more nomination{up.length === 1 ? '' : 's'}</small></h3>
      <div className="rec-badges">
        {won.slice(0, 5).map((r) => <button key={r.awardId + r.category + r.year} className="rec-badge" onClick={() => g.setView({ kind: 'awards', tab: 'past' })}><b>{ctx.db.awards[r.awardId]?.trophy ?? 'Award'}</b><span>{say(r)}</span></button>)}
        {won.length > 5 && <p className="sub">And {won.length - 5} more win{won.length === 6 ? '' : 's'}.</p>}
        {up.slice(0, 3).map((r) => <p key={r.awardId + r.category + r.year + r.filmId} className="sub">Nominated: {say(r)}</p>)}
      </div>
    </section>
  );
}

/** A film's awards, on its results page. */
export function FilmAwards({ filmId }: { filmId: string }) {
  const { g, ctx, records } = useAwards();
  const mine = records.filter((r) => r.filmId === filmId && ctx.db.awards[r.awardId]), won = mine.filter((r) => r.won);
  if (!mine.length) return null;
  const say = (r: AwardRecord) => `${categoryName(ctx.db.awards[r.awardId], r.category)}${r.personId ? ` (${personLabel(ctx.db, r.personId)})` : ''}, ${awardName(ctx.db.awards[r.awardId]!)}`;
  return <p className="aw-near"><button className="link" onClick={() => g.setView({ kind: 'awards', tab: 'past' })}>Awards</button>: {won.length ? <b>won {won.map(say).join('; ')}</b> : 'no wins'}{mine.length > won.length && `, ${mine.length - won.length} more nomination${mine.length - won.length === 1 ? '' : 's'}`}.</p>;
}

/** The night itself, one envelope at a time, the top prize last. */
export function Ceremony({ awardId }: { awardId: string }) {
  const { g, ctx, save, films } = useAwards();
  const b = ctx.db.awards[awardId], season = save.awards?.find((s) => s.awardId === awardId && s.done);
  const [at, setAt] = useState(0);
  const [open, setOpen] = useState(false);
  const [onlyOurs, setOnlyOurs] = useState(false);
  const ours = (n: Nominee) => films.get(n.filmId)?.studioId === save.studioId;
  const all = useMemo(() => {
    const kind = (id: string) => b?.categories.find((c) => c.id === id);
    const big = (id: string) => { const c = kind(id); return c?.for === 'picture' && !c.genre ? 4 : c?.for === 'lead' ? 3 : c?.for === 'director' ? 2 : c?.for === 'supporting' ? 1 : 0; };
    return [...(season?.categories ?? [])].sort((x, y) => big(x.id) - big(y.id));
  }, [b, season]);
  const leave = (v: HubView) => g.setView(v);
  if (!b || !season) return <div className="h-sheet"><p>That night is over.</p><button className="h-btn" onClick={() => leave({ kind: 'awards' })}>Open Awards</button></div>;
  const mineOnly = all.filter((c) => c.nominees.some(ours));
  const show = onlyOurs && mineOnly.length ? mineOnly : all;
  const end = at >= show.length;
  const cat = show[Math.min(at, show.length - 1)]!;
  const won = (c: string, n: Nominee) => g.world.awards.some((r) => r.won && r.awardId === awardId && r.year === season.year && r.category === c && r.filmId === n.filmId && r.personId === n.personId);
  const odds = raceOdds(b, season.year, save.saveSeed, cat, raceWeek(b, season.year, awardNight(b, season.year) - 1));
  const wins = all.flatMap((c) => c.nominees.filter((n) => ours(n) && won(c.id, n)).map((n) => ({ c, n })));
  const ups = all.reduce((k, c) => k + c.nominees.filter(ours).length, 0);
  const winner = cat.nominees.find((n) => won(cat.id, n)), fav = cat.nominees[odds.indexOf(Math.max(...odds))];
  const step = () => { if (end) return leave({ kind: 'hub' }); if (!open) return setOpen(true); setOpen(false); setAt(at + 1); };
  const who = (n: Nominee) => (n.personId ? personLabel(ctx.db, n.personId) : films.get(n.filmId)?.title ?? '');
  return (
    <div className="ev aw-night" role="dialog" aria-label={`The night: ${b.name}`}>
      <div className="aw-top"><b>{b.name}</b><span>The films of {season.year}</span><span>{end ? 'The morning after' : `Envelope ${at + 1} of ${show.length}`}</span></div>
      <div className="ev-in">
        {end ? (
          <div className="ev-body aw-end">
            <h1>{wins.length ? `${wins.length} ${b.trophy}${wins.length === 1 ? '' : 's'} for ${ctx.db.studios[save.studioId]!.name}` : ups ? 'We go home empty-handed' : 'Not our night'}</h1>
            <p>{ups ? `${wins.length} of ${ups} nomination${ups === 1 ? '' : 's'}.` : 'We had nobody in the running.'}</p>
            <div className="aw-grid">
              {[...all].reverse().map((c) => { const w = c.nominees.find((n) => won(c.id, n))!; return <div key={c.id} className={`aw-line ${ours(w) ? 'you' : ''}`}><em>{categoryName(b, c.id)}</em><b>{who(w)}</b><span className="sub">{w.personId ? `‘${films.get(w.filmId)?.title}’, ` : ''}{studioShort(ctx, films.get(w.filmId)?.studioId ?? '')}</span></div>; })}
            </div>
          </div>
        ) : (
          <div className="ev-body" key={cat.id}>
            <h1 className="aw-cat">{categoryName(b, cat.id)}</h1>
            <div className="aw-five" style={{ gridTemplateColumns: `repeat(${cat.nominees.length}, minmax(0, 1fr))` }}>
              {cat.nominees.map((n, i) => {
                const f = films.get(n.filmId), p = n.personId ? ctx.db.actors[n.personId] ?? ctx.db.directors[n.personId] : undefined;
                return (
                  <figure key={n.filmId + (n.personId ?? '')} className={`${open ? (n === winner ? 'won' : 'lost') : ''} ${ours(n) ? 'you' : ''}`}>
                    <div className="pic">{p ? <Photo person={p} year={season.year} /> : f ? <RecordPoster film={f} db={ctx.db} studio={studioShort(ctx, f.studioId)} /> : null}</div>
                    <figcaption><b>{who(n)}</b><span>{p ? `‘${f?.title}’` : studioShort(ctx, f?.studioId ?? '')}</span><span className="sub">{open && n === winner ? 'Winner' : pct(odds[i]!)}{ours(n) ? ' · ours' : ''}</span></figcaption>
                  </figure>
                );
              })}
            </div>
            <p className="aw-call" aria-live="polite">{open ? <><b>{winner ? who(winner) : ''}</b>{winner !== fav ? ' That is not what the trades expected.' : ''}</> : 'The odds are what the trades say this morning.'}</p>
          </div>
        )}
      </div>
      <div className="ev-actions">
        <button type="button" className="big" onClick={() => leave({ kind: 'hub' })}>Back to the office</button>
        {!end && mineOnly.length > 0 && mineOnly.length < all.length && <label className="aw-only"><input type="checkbox" checked={onlyOurs} onChange={(e) => { setOnlyOurs(e.target.checked); setAt(0); setOpen(false); }} /> Only our categories</label>}
        {!end && <button type="button" className="big" onClick={() => setAt(show.length)}>All the results</button>}
        {end && <button type="button" className="big" onClick={() => leave({ kind: 'awards' })}>Open Awards</button>}
        {!end && <button type="button" className="go big" autoFocus onClick={step}>{!open ? 'Open the envelope' : at + 1 < show.length ? `Next: ${categoryName(b, show[at + 1]!.id)}` : 'The morning after'}</button>}
      </div>
    </div>
  );
}

/** On the hub while a race is on: what of ours is in it, and when the night is. */
export function AwardWatch() {
  const { g, ctx, save, films } = useAwards();
  const live = (save.awards ?? []).filter((s) => !s.done && ctx.db.awards[s.awardId]);
  if (!live.length) return null;
  return <>{live.map((s) => {
    const b = ctx.db.awards[s.awardId]!, n = s.categories.reduce((k, c) => k + c.nominees.filter((x) => films.get(x.filmId)?.studioId === save.studioId).length, 0);
    return <p key={s.awardId} className="rec-watch"><button className="link" onClick={() => g.setView({ kind: 'awards' })}>{cap(awardName(b))}</button>: {n ? `${n} nomination${n === 1 ? '' : 's'} of ours` : 'none of ours are up'}, winners {dateOf(awardNight(b, s.year))}.</p>;
  })}</>;
}
