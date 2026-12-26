import { posterFor } from '../../../engine';
import { drawnRecord, logoUrl, posterOfRecord, PosterThumb, StudioPlate } from '../design/art';
import { useMemo, useState } from 'react';
import {
  YOU, comingFrom, headOf, feudRecord, fromAbsWeek, industryYear, isWorking, studioFilms, type FilmToDate, type IndustryRow,
  leadOnFilm,
} from '../../../engine';
import { SortHead, Stat } from '../components/bits';
import { dateLabel, money } from '../game/format';
import { ctxOf, gameOf, useGame } from '../game/store';
import { PersonLink } from './Talent';
import { RightsMap } from './RightsMap';
import { cofinanceOn, playContext, rivalShows, stakeOffers } from '../../../engine';

export const TIER: Record<string, string> = { major: 'Major', mini_major: 'Mini-major', indie: 'Independent' };
const FILMS_SHOWN = 20;
const pct = (v: number) => `${(100 * v).toFixed(v > 0 && v < 0.1 ? 1 : 0)}%`;

/** A studio's name, opening its page. */
export function StudioLink({ id, short }: { id: string; short?: boolean }) {
  const g = useGame();
  const s = g.base?.db.studios[id];
  if (!s) return <>Independent</>;
  return <button type="button" className="namelink" onClick={(e) => { e.stopPropagation(); g.setView({ kind: 'studio', studioId: id }); }}>{short ? s.shortName : s.name}</button>;
}

const Swatch = ({ id }: { id: string }) => {
  const s = useGame().base?.db.studios[id];
  return <i className="swatch" style={{ background: s?.colors.primary, borderColor: s?.colors.secondary }} />;
};

const VALUE: Record<string, (r: IndustryRow) => number> = {
  gross: (r) => r.gross, releases: (r) => r.releases, critics: (r) => r.critics ?? -1, prestige: (r) => r.studio.prestige,
};

/** Every studio in town, side by side: this year's money, critics, biggest film and your record against them. */
export function Industry() {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const save = g.save!;
  const game = gameOf(g)!;
  const [year, setYear] = useState(save.date.year);
  const [tab, setTab] = useState<'studios' | 'rights' | 'stakes'>('studios');
  const [sort, setSort] = useState('gross');
  const { rows, feuds, signed } = useMemo(() => {
    const signedBy = new Map<string, Set<string>>();
    for (const b of save.bookings) if (ctx.db.actors[b.personId]) (signedBy.get(b.studioId) ?? signedBy.set(b.studioId, new Set()).get(b.studioId)!).add(b.personId);
    return {
      rows: industryYear(ctx, game, year), signed: signedBy,
      feuds: new Map(Object.keys(ctx.db.studios).filter((id) => id !== save.studioId).map((id) => [id, feudRecord(ctx, game, save.studioId, id)])),
    };
  }, [ctx.db, save, g.world, year]);
  const shown = [...rows].sort((a, b) => VALUE[sort]!(b) - VALUE[sort]!(a));
  const top = Math.max(1, ...rows.map((r) => r.gross));
  const now = year === save.date.year;
  return (
    <div className="h-sheet h-page industry">
      <div className="h-sheet-head">
        <h1>Industry</h1>
        <div className="tabs" role="tablist">{([['studios', 'Studios'], ['rights', 'Rights'], ...(cofinanceOn(ctx) ? [['stakes', 'Shares in films']] : [])] as [typeof tab, string][]).map(([t, l]) => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{l}</button>)}</div>
        {tab === 'studios' && <>
        <span className="calyear">
          <button className="h-btn ghost" onClick={() => setYear(year - 1)} disabled={year <= 1970} aria-label="Year before">←</button>
          <b>{year}</b>
          <button className="h-btn ghost" onClick={() => setYear(year + 1)} disabled={now} aria-label="Year after">→</button>
        </span>
        <span className="sub">{now ? 'So far this year. Films still playing count what they have taken to date.' : 'The full year.'}</span></>}
      </div>
      {tab === 'rights' ? <RightsMap /> : tab === 'stakes' ? <Stakes /> : <>
      <table className="h-table num">
        <thead><tr>
          <th title="By domestic box office">#</th><th>Studio</th><th>Known for</th>
          <SortHead id="gross" label="Domestic" sort={sort} onSort={setSort} className="r" /><th className="wide">Share of the market</th>
          <SortHead id="releases" label="Films" sort={sort} onSort={setSort} className="r" /><SortHead id="critics" label="Critics" title="Average review score" sort={sort} onSort={setSort} className="r" />
          <th>Biggest film</th><SortHead id="prestige" label="Prestige" sort={sort} onSort={setSort} className="r" />
          <th className="r" title="Actors booked on their films now or soon">Signed</th><th className="r" title="Weekends you both opened a film: yours bigger, theirs bigger">Us v them</th>
        </tr></thead>
        <tbody>{shown.map((r) => {
          const f = feuds.get(r.studio.id);
          const move = r.lastRank === null || !r.releases ? 0 : r.lastRank - r.rank;
          return (
            <tr key={r.studio.id} className={`link ${r.studio.id === save.studioId ? 'you' : ''}`} onClick={() => g.setView({ kind: 'studio', studioId: r.studio.id })}>
              <td>{r.rank}{move !== 0 && <i className={`trend ${move > 0 ? 'good' : 'bad'}`} title={`${r.lastRank}${r.lastRank === 1 ? 'st' : r.lastRank === 2 ? 'nd' : r.lastRank === 3 ? 'rd' : 'th'} the year before`}>{move > 0 ? `▲${move}` : `▼${-move}`}</i>}</td>
              <td>{logoUrl(r.studio, save.date) ? <StudioPlate studio={r.studio} date={save.date} short className="logochip" /> : <Swatch id={r.studio.id} />}<b><StudioLink id={r.studio.id} /></b><div className="sub">{TIER[r.studio.tier]}</div></td>
              <td>{topGenres(r, ctx.db.genres)}</td>
              <td className="r">{r.releases ? money(r.gross) : '—'}</td>
              <td className="wide"><span className="sharebar"><i style={{ width: `${(100 * r.gross) / top}%` }} /></span><span className="sub">{pct(r.share)}</span></td>
              <td className="r">{r.releases || '—'}</td><td className="r">{r.critics === null ? '—' : Math.round(r.critics)}</td>
              <td>{r.best ? <>{r.best.film.title} <span className="sub">{money(r.best.domestic)}{r.best.running && ', still playing'}</span></> : '—'}</td>
              <td className="r"><Stat v={r.studio.prestige} /></td>
              <td className="r">{signed.get(r.studio.id)?.size ?? 0}</td>
              <td className="r">{f ? (f.bouts.length ? `${f.wins}–${f.losses}` : '—') : ''}</td>
            </tr>
          );
        })}</tbody>
      </table>
      <p className="fin-note">What the trades can see. Rivals keep their costs and cash to themselves. Click a studio for its films, dates and your history with it.</p></>}
    </div>
  );
}

/** Rivals' films looking for a partner, and the shares we hold. */
function Stakes() {
  const g = useGame(), ctx = ctxOf(g)!, save = g.save!;
  const offers = useMemo(() => stakeOffers(ctx, save), [ctx.db, save]), ours = [...(save.stakes ?? [])].reverse();
  const studio = (id: string) => ctx.db.studios[id]?.shortName ?? ctx.db.studios[id]?.name;
  return (<>
    <h3 className="h-kicker">Looking for a partner</h3>
    {offers.length ? <table className="h-table num"><thead><tr><th>Opens</th><th>Film</th><th>Studio</th><th>Genre</th><th className="r">The trade expects, worldwide</th><th className="r">Share</th><th className="r">Price</th><th /></tr></thead>
      <tbody>{offers.map((o) => <tr key={o.filmId}><td>{dateLabel(fromAbsWeek(o.week))}</td><td><b>{o.title}</b></td><td><StudioLink id={o.studioId} /></td><td>{ctx.db.genres[o.genre]?.name}</td><td className="r">{money(o.expects)}</td><td className="r">{Math.round(o.share * 100)}%</td><td className="r">{money(o.price)}</td>
        <td className="r"><button className="h-btn small" disabled={o.price > save.cash} onClick={() => g.stake(o.filmId)}>Buy in</button></td></tr>)}</tbody></table> : <p className="h-empty">Nobody is looking this week.</p>}
    <p className="fin-note">You pay that share of the film’s cost now and earn the same share of what the studio takes home, which is well under half of the worldwide figure. Forecasts are often wrong, and buying into everything loses money.</p>
    <h3 className="h-kicker">Our shares</h3>
    {ours.length ? <table className="h-table num"><thead><tr><th>Opens</th><th>Film</th><th>Studio</th><th className="r">Share</th><th className="r">Paid</th><th className="r">Brings in</th><th className="r">Result</th></tr></thead>
      <tbody>{ours.map((s) => <tr key={s.filmId}><td>{dateLabel(fromAbsWeek(s.week))}</td><td><b>{s.title}</b></td><td>{studio(s.studioId)}</td><td className="r">{Math.round(s.share * 100)}%</td><td className="r">{money(s.paid)}</td>
        <td className="r">{s.income === undefined ? 'Not open yet' : s.back ? 'Money back' : money(s.income)}</td><td className="r">{s.income === undefined || s.back ? '—' : <span className={s.income >= s.paid ? 'good' : 'bad'}>{money(s.income - s.paid)}</span>}</td></tr>)}</tbody></table> : <p className="h-empty">None yet.</p>}
  </>);
}

const topGenres = (r: IndustryRow, genres: Record<string, { name: string }>) =>
  Object.entries(r.studio.genreSpecialties).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => genres[id]?.name ?? '').filter(Boolean).join(', ');

const BRAND: Record<string, string> = { familyFriendly: 'Family friendly', prestige: 'Prestige', edgy: 'Edgy', blockbuster: 'Blockbuster' };

/** One studio: who they are, what they have dated, what they have made, and every weekend you met. */
export function StudioPage({ studioId }: { studioId: string }) {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const save = g.save!;
  const game = gameOf(g)!;
  const [all, setAll] = useState(false);
  const [sort, setSort] = useState('date');
  const studio = ctx.db.studios[studioId];
  const ours = studioId === save.studioId;
  const { films, coming, feud, people } = useMemo(() => {
    const count = new Map<string, { n: number; last: number }>();
    const films = studioFilms(ctx, game, studioId);
    for (const { film } of films) for (const id of new Set(film.credits.filter((c) => ['lead', 'co_lead', 'voice', 'director'].includes(c.role)).map((c) => c.personId))) {
      const x = count.get(id) ?? { n: 0, last: film.year };
      x.n++; count.set(id, x);
    }
    const working = (id: string) => { const p = ctx.db.actors[id] ?? ctx.db.directors[id]; return !!p && isWorking(ctx.cfg, p, save.date.year, 0); };
    return {
      films, coming: comingFrom(ctx, game, studioId), feud: ours ? undefined : feudRecord(ctx, game, save.studioId, studioId),
      people: [...count].filter(([id, x]) => x.n > 1 && working(id)).sort((a, b) => b[1].n - a[1].n || b[1].last - a[1].last).slice(0, 8),
    };
  }, [ctx.db, save, g.world, studioId]);
  if (!studio) return <div className="h-sheet"><p>No such studio in this game.</p></div>;
  const shows = rivalShows(playContext(ctx, save), save).filter((v) => v.show.studioId === studioId && v.state !== 'cancelled');
  const head = ours ? undefined : headOf(ctx.db, studioId, save.date.year);
  const profile = (studio.ext as { profile?: { signature?: string; reputation?: string } } | undefined)?.profile;
  const by: Record<string, (f: FilmToDate) => number> = { date: (f) => f.film.year * 100 + f.film.week, gross: (f) => f.worldwide, critics: (f) => f.film.criticScore, audiences: (f) => f.film.audienceScore };
  const rows = [...films].sort((a, b) => by[sort]!(b) - by[sort]!(a));
  const genres = [...films.filter((f) => f.film.year > save.date.year - 5).reduce((m, f) => m.set(f.film.genre, (m.get(f.film.genre) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const most = genres[0]?.[1] ?? 1;
  return (
    <div className="h-sheet h-page person studiopage">
      <div className="h-sheet-head">
        <StudioPlate studio={studio} date={save.date} short className="studio-plate" />
        <div>
          <div className="h-kicker">{TIER[studio.tier]}{ours && ' · yours'}</div>
          <h1>{studio.name}</h1>
          <div className="sub">Founded {studio.founded} · prestige {studio.prestige} · {films.length} film{films.length === 1 ? '' : 's'} in the book{(ours || head) && <> · run by <PersonLink id={ours ? save.player?.personId ?? YOU : head!.person.id} /></>}</div>
        </div>
        <span className="h-actions"><button className="h-btn ghost" onClick={() => g.setView({ kind: 'industry' })}>All studios</button></span>
      </div>
      {studio.bio && <p className="h-deck">{studio.bio}</p>}
      <div className="studio-cols">
        <section>
          <h3 className="h-kicker">Standing</h3>
          <div className="genrelist one">
            {Object.entries(studio.brand).map(([k, v]) => <div key={k}><span>{BRAND[k] ?? k}</span><Stat v={v} /><i /></div>)}
            <div><span>Reach at home</span><Stat v={studio.distribution.domestic} /><i /></div>
            <div><span>Reach abroad</span><Stat v={studio.distribution.international} /><i /></div>
          </div>
          </section>
        {profile?.reputation && <section><h3 className="h-kicker">What the town says</h3><p className="fin-note">{profile.reputation}</p></section>}
        <section>
          <h3 className="h-kicker">Dated, next six months</h3>
          {coming.length ? coming.map((f) => {
            const lead = f.people.find((b) => b.role === 'lead' || b.role === 'voice');
            const dir = f.people.find((b) => b.role === 'director');
            return (
              <div key={f.id} className="comingrow"><span>{dateLabel(fromAbsWeek(f.week)).replace(/,.*/, '')}</span>
                <div><PosterThumb db={ctx.db} poster={posterFor(ctx.db, { id: f.id, title: f.title })} film={{ title: f.title, genre: f.genre, year: fromAbsWeek(f.week).year, studioId: studio.id, people: f.people }} /><b>{f.title}</b> <span className="sub">{ctx.db.genres[f.genre]?.name}</span>{(lead || dir) && <div className="sub">{lead && <PersonLink id={lead.personId} />}{lead && dir && ', '}{dir && <>directed by <PersonLink id={dir.personId} /></>}</div>}</div></div>
            );
          }) : <p className="h-empty">Nothing dated.</p>}
        </section>
        {feud && (
          <section>
              <h3 className="h-kicker">Us against them</h3>
              {feud.bouts.length ? (
                <>
                  <p className="fin-note"><b className="feudscore">{feud.wins}–{feud.losses}</b> on weekends we both opened a film.</p>
                  {feud.bouts.slice(0, 5).map((b) => (
                    <div key={`${b.year}-${b.week}`} className="past-goal"><b className={b.won ? 'good' : 'bad'}>{b.won ? 'W' : 'L'}</b> {b.year}: {b.ours} {money(b.oursOpening)} <span className="sub">v</span> {b.theirs} {money(b.theirsOpening)}</div>
                  ))}
                </>
              ) : <p className="h-empty">You have never opened against each other.</p>}
          </section>
        )}
        <section>
          <h3 className="h-kicker">What they make, last five years</h3>
          {genres.length ? genres.map(([id, n]) => <div key={id} className="mixrow"><span>{ctx.db.genres[id]?.name}</span><span className="sharebar"><i style={{ width: `${(100 * n) / most}%` }} /></span><span>{n}</span></div>) : <p className="h-empty">Nothing yet.</p>}
        </section>
        {shows.length > 0 && <section><h3 className="h-kicker">On television</h3>{shows.map(({ show, season }) => <div key={show.id}><b>{show.title}</b> <span className="sub">{ctx.db.networks[show.networkId]?.shortName ?? ctx.db.networks[show.networkId]?.name}, season {season.n}</span></div>)}</section>}
        {people.length > 0 && <section><h3 className="h-kicker">Regulars</h3>{people.map(([id, x]) => <div key={id}><PersonLink id={id} /> <span className="sub">{x.n} films, last in {x.last}</span></div>)}</section>}
      </div>
      <h3 className="h-kicker">Films</h3>
      {rows.length ? (
        <table className="h-table num">
          <thead><tr><SortHead id="date" label="Opened" sort={sort} onSort={setSort} /><th>Film</th><th>Genre</th><th>Rated</th><th>Lead</th><th className="r">Opening</th><SortHead id="gross" label="Worldwide" sort={sort} onSort={setSort} className="r" /><SortHead id="critics" label="Critics" sort={sort} onSort={setSort} className="r" /><SortHead id="audiences" label="Audiences" sort={sort} onSort={setSort} className="r" /></tr></thead>
          <tbody>{(all ? rows : rows.slice(0, FILMS_SHOWN)).map(({ film: f, worldwide, running }) => {
            const lead = leadOnFilm(ctx.db, f);
            const partners = (ctx.db.planned_films[f.id]?.partners ?? []).map((p) => ctx.db.studios[p]?.shortName ?? p);
            const mine = save.films.some((x) => x.id === f.id);
            return (
              <tr key={f.id} className={mine ? 'link' : ''} onClick={() => mine && g.setView({ kind: 'results', filmId: f.id })}>
                <td>{dateLabel({ year: f.year, week: f.week })}</td><td><PosterThumb db={ctx.db} poster={posterOfRecord(ctx.db, f)} film={drawnRecord(f)} /><b>{f.title}</b>{partners.length > 0 && <span className="sub"> with {partners.join(', ')}</span>}</td><td>{ctx.db.genres[f.genre]?.name}</td><td>{f.rating}</td>
                <td>{lead ? lead.id ? <PersonLink id={lead.id} /> : lead.name : <span className="sub">Unknowns</span>}</td><td className="r">{money(f.opening)}</td>
                <td className="r">{money(worldwide)}{running && <span className="sub"> so far</span>}</td><td className="r">{f.criticScore}</td><td className="r">{f.audienceScore}</td>
              </tr>
            );
          })}</tbody>
        </table>
      ) : <p className="h-empty">Nothing released yet.</p>}
      {rows.length > FILMS_SHOWN && <button className="h-btn ghost" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${rows.length}`}</button>}
    </div>
  );
}
