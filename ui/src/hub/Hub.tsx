import { RatingsTable, ShowsPage } from './Shows';
import { commissionLine, ceremonyNow, playContext as tvCtx, rivalTvOn } from '../../../engine';
import { DealsPage } from './Deals';
import { CharactersPage } from './Characters';
import { UniversePage } from './Universe';
import { PlayerPage } from './PlayerPage';
import { posterFor } from '../../../engine';
import { useEffect, useMemo, useState } from 'react';
import { historyFilms,
  absWeek, agentMemoSender, developmentCap, developmentUsed, filmCap, filmsInProgress, fromAbsWeek, frontPage, goalProgress, hypeEnabled, hypeMeter, incidentChoices, isWorking,
  ledgerProfit, openIncidents, openingStory, personStatsAt, rivalSlate, sourceCards, stageOf, submissionsSetting,
  type Actor, type ChartRow, type FilmRecord, type FrontPage, type Game, type InboxItem, type PitchOffer, type PlaySave, type Production, type SimContext,
  leadOnFilm,
} from '../../../engine';
import { RecordWatch } from './PeopleRecords';
import { AwardsPage, AwardWatch, Ceremony } from './Awards';
import { Portrait } from '../components/Portrait';
import { drawnRecord, drawnScript, leadIds, Photo, posterOfRecord, posterOfScript, PosterThumb, RecordPoster, type DrawnFilm } from '../design/art';
import { FightBanner, Tape, type Corner, type TapeRow } from '../design/Banner';
import { SkinScope, useSkin } from '../design/theme';
import { dateLabel, money, personName } from '../game/format';
import { openingKey, useSeen } from '../game/seen';
import { ctxOf, draftFor, gameOf, useGame } from '../game/store';
import { AgentsPage, OfferActions } from './Agents';
import { BoardPage } from './BoardPage';
import { Calendar } from './Calendar';
import { CampaignDesk } from './CampaignDesk';
import { CommissionDesk } from './Commission';
import { Finances } from './Finances';
import { GreenlightFlow } from './Greenlight';
import { Industry, StudioPage } from './Industry';
import { News, useNewsFace } from './News';
import { OpeningEvent } from './OpeningEvent';
import { Projects } from './Projects';
import { FilmResults, Records } from './Results';
import { bookingOf, PersonLink, PersonPage, Talent } from './Talent';

/** Every page of a running game. */
export function Hub() {
  const g = useGame();
  if (!g.base) return <div className="panel">Loading…</div>;
  if (!g.save) return null;
  return (
    <SkinScope className="page">
      {g.view.kind === 'hub' && <HubDesk />}
      {g.view.kind === 'greenlight' && (
        <div className="h-greenlight">
          <div className="h-sheet-head"><h1>Greenlight a film</h1><button className="h-btn ghost" onClick={() => g.setView({ kind: 'hub' })}>Back to the office</button></div>
          <GreenlightFlow />
        </div>
      )}
      {g.view.kind === 'commission' && <CommissionDesk />}
      {g.view.kind === 'campaign' && <CampaignDesk key={g.view.productionId} productionId={g.view.productionId} />}
      {g.view.kind === 'results' && <FilmResults filmId={g.view.filmId} />}
      {g.view.kind === 'records' && <Records initialTab={g.view.tab} />}
      {g.view.kind === 'projects' && <Projects />}
      {g.view.kind === 'awards' && <AwardsPage key={g.view.tab} initialTab={g.view.tab} />}
      {g.view.kind === 'ceremony' && <Ceremony key={g.view.awardId} awardId={g.view.awardId} />}
      {g.view.kind === 'talent' && <Talent />}
      {g.view.kind === 'calendar' && <Calendar />}
      {g.view.kind === 'finances' && <Finances />}
      {g.view.kind === 'industry' && <Industry />}
      {g.view.kind === 'studio' && <StudioPage key={g.view.studioId} studioId={g.view.studioId} />}
      {g.view.kind === 'news' && <News />}
      {g.view.kind === 'board' && <BoardPage />}
      {g.view.kind === 'deals' && <DealsPage />}
      {g.view.kind === 'shows' && <ShowsPage />}
      {g.view.kind === 'universe' && <UniversePage />}
      {g.view.kind === 'agents' && <AgentsPage agentId={g.view.agentId} />}
      {g.view.kind === 'person' && <PersonPage personId={g.view.personId} />}
      {g.view.kind === 'player' && <PlayerPage />}
      {g.view.kind === 'characters' && <CharactersPage characterId={g.view.characterId} />}
      {g.view.kind === 'event' && <OpeningEvent productionId={g.view.productionId} />}
    </SkinScope>
  );
}

/** Fired or bankrupt: the career in one page, and the way back to the menu. */
function GameOver({ ctx, save }: { ctx: SimContext; save: PlaySave }) {
  const g = useGame();
  const studio = ctx.db.studios[save.studioId]!;
  const over = save.over!;
  const films = save.films;
  const best = [...films].sort((a, b) => b.worldwide - a.worldwide)[0];
  const profit = save.ledger.reduce((t, l) => t + ledgerProfit(l), 0);
  return (
    <section className="pn h-over">
        <h1 className="bar">{over.reason === 'fired' ? `${studio.name} shows its president the door` : `${studio.name} goes under`}</h1>
        <p className="lede">{over.text}</p>
        <table className="kv"><tbody>
          <tr><td>In the chair</td><td>{save.startYear} to {over.date.year}</td></tr>
          <tr><td>Films released</td><td>{films.length}</td></tr>
          <tr><td>Profit over the years</td><td className={profit < 0 ? 'bad' : ''}>{money(profit)}</td></tr>
          {best && <tr><td>Biggest picture</td><td>{best.title} ({best.release.year}), {money(best.worldwide)} worldwide</td></tr>}
          <tr><td>Board confidence</td><td>{save.board?.confidence ?? '—'}</td></tr>
        </tbody></table>
        <p className="sub">Later versions will offer you a smaller studio after a firing. For now: back to the menu, where this save stays to look through.</p>
        <p><button className="h-btn" onClick={() => g.setView({ kind: 'records', tab: 'ours' })}>Look at our records</button>{' '}
          <button className="h-btn primary" onClick={() => g.setScreen('menu')}>Back to the menu</button></p>
      </section>
  );
}

// ─── The hub ────────────────────────────────────────────────────────────────

export const studioShort = (ctx: SimContext, id: string) => ctx.db.studios[id]?.shortName ?? 'Indie';

/** The star of a film: from its credits or, before it opens, from who is booked on it. */
export function starOf(ctx: SimContext, save: PlaySave, f: FilmRecord): Actor | undefined {
  const c = f.credits.find((x) => x.role === 'lead' || x.role === 'voice')?.personId
    ?? save.bookings.find((b) => b.filmId === f.id && (b.role === 'lead' || b.role === 'voice'))?.personId
    ?? leadOnFilm(ctx.db, f)?.id;
  return c ? ctx.db.actors[c] : undefined;
}
const leadOf = (ctx: SimContext, p: Production): Actor | undefined => {
  const c = p.cast.find((x) => x.role === 'lead' || x.role === 'voice');
  return c && ctx.db.actors[c.personId];
};
const posterOf = (ctx: SimContext, f: FilmRecord) => <RecordPoster film={f} db={ctx.db} studio={studioShort(ctx, f.studioId)} />;
const drawAt = (ctx: SimContext, a: Actor | undefined, date: PlaySave['date']) => (a ? Math.round(personStatsAt(ctx.cfg, a, date, ctx.statChanges).stats.draw ?? 0) : '–');

function HubDesk() {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const game = gameOf(g)!;
  const save = game.play;
  const { seen, closed, see } = useSeen();
  const page = useMemo(() => frontPage(ctx, game), [ctx, game.play, game.world]);
  if (save.over) return <GameOver ctx={ctx} save={save} />;
  const now = absWeek(save.date);
  const opened = save.slate.filter((p) => p.result && absWeek(p.release) === now);
  const key = (p: Production) => openingKey(save.saveSeed, p.id);
  const big = opened.find((p) => !seen.includes(key(p)));
  if (big) return <Takeover ctx={ctx} game={game} p={big} onClose={() => see(key(big))} />;
  const small = opened.find((p) => !closed.includes(key(p)));
  return (
    <div className="hub">
      <div className="hub-l"><InTray ctx={ctx} save={save} /><GoalsPanel save={save} /></div>
      <div className="hub-c"><Feature ctx={ctx} game={game} page={page} opened={small} /><OurFilms ctx={ctx} save={save} /></div>
      <div className="hub-r"><Chart ctx={ctx} rows={page.chart} /><NewsPanel ctx={ctx} save={save} page={page} /></div>
    </div>
  );
}

/** Both corners and the figures of an opening that has happened. */
function openingCard(ctx: SimContext, game: Game, p: Production): { us: Corner; them?: Corner; rows: TapeRow[] } | null {
  const save = game.play;
  const story = openingStory(ctx, game, p.id);
  if (!story || !p.result) return null;
  const star = leadOf(ctx, p), rv = story.rival, rStar = rv && starOf(ctx, save, rv.film);
  return {
    us: { title: p.pitch.script.title, studio: studioShort(ctx, save.studioId), star },
    them: rv && { title: rv.film.title, studio: studioShort(ctx, rv.film.studioId), star: rStar, poster: posterOf(ctx, rv.film) },
    rows: [
      [money(p.result.boxOffice.openingWeekend), 'Opened to', rv ? money(rv.film.opening) : '–'],
      [money(story.tracking.opening), 'Tracking', rv ? money(rv.tracking) : '–'],
      [drawAt(ctx, star, p.release), 'Star draw', rv ? drawAt(ctx, rStar, p.release) : '–'],
      [ctx.db.genres[p.pitch.script.genre]?.name ?? '', 'Genre', rv ? ctx.db.genres[rv.film.genre]?.name ?? '' : '–'],
      [p.result.criticScore, 'Critics', rv ? rv.film.criticScore : '–'],
      [p.result.audienceScore, 'Audiences', rv ? rv.film.audienceScore : '–'],
    ],
  };
}

/** Opening weekend, before it has been watched: the banner has the hub to itself, and gives nothing away. */
function Takeover({ ctx, game, p, onClose }: { ctx: SimContext; game: Game; p: Production; onClose: () => void }) {
  const g = useGame();
  const c = openingCard(ctx, game, p);
  if (!c) return null;
  return (
    <div className="takeover">
      <FightBanner kick={`Opening weekend · ${dateLabel(p.release)}`} us={c.us} them={c.them} rows={c.rows.slice(1, 4)} year={p.release.year}>
        <button className="go big" onClick={() => g.setView({ kind: 'event', productionId: p.id })}>Watch the weekend</button>
        <button className="big" onClick={onClose}>Close</button>
      </FightBanner>
      <Chart ctx={ctx} rows={frontPage(ctx, game).chart.filter((r) => r.productionId !== p.id && r.title !== c.them?.title)} title="Also playing this weekend" />
    </div>
  );
}

/** The head of the hub: last weekend's opening, else the next one, else the film everybody is seeing. */
function Feature({ ctx, game, page, opened }: { ctx: SimContext; game: Game; page: FrontPage; opened?: Production }) {
  const g = useGame();
  const save = game.play;
  const close = useSeen((s) => s.close);
  const card = useMemo(() => (opened ? openingCard(ctx, game, opened) : null), [ctx, game.play, opened]);
  const m = page.main;
  const h2h = (title: string, when: string, us: Corner, them: Corner | undefined, rows: TapeRow[], year: number, foot: React.ReactNode) => (
    <section className="pn feature">
      <h3 className="bar">{title}<small>{when}</small></h3>
      <div className="h2h">
        <div className="frame"><Photo person={us.star} year={year} />{us.star && <b><PersonLink id={us.star.id} /></b>}</div>
        <div>
          <div className="names"><div><h2>{us.title}</h2><span className="sub">{us.studio}</span></div><div><h2>{them?.title ?? 'The field'}</h2><span className="sub">{them?.studio ?? 'No major rival'}</span></div></div>
          <Tape rows={rows} />
        </div>
        <div className="frame">{them ? (them.star || !them.poster ? <Photo person={them.star} year={year} /> : them.poster) : <span className="photo none">Nobody against us</span>}{them?.star && <b><PersonLink id={them.star.id} /></b>}</div>
      </div>
      <div className="h2h-foot">{foot}</div>
    </section>
  );
  if (opened && card) {
    return h2h('Opening weekend', dateLabel(opened.release), card.us, card.them, card.rows, opened.release.year, <>
      <button onClick={() => g.setView({ kind: 'event', productionId: opened.id })}>Watch it again</button>
      <button onClick={() => close(openingKey(save.saveSeed, opened.id))}>Close</button></>);
  }
  if (m) {
    const p = m.production, r = m.rival?.film, star = leadOf(ctx, p), rStar = r && starOf(ctx, save, r);
    return h2h('Next opening', m.weeksAway === 0 ? 'this weekend' : `${dateLabel(p.release)}, in ${m.weeksAway} week${m.weeksAway > 1 ? 's' : ''}`,
      { title: p.pitch.script.title, studio: studioShort(ctx, save.studioId), star }, r && { title: r.title, studio: studioShort(ctx, r.studioId), star: rStar, poster: posterOf(ctx, r) }, [
        [money(m.tracking.opening), 'Tracking', m.rival ? money(m.rival.tracking) : '–'],
        [drawAt(ctx, star, p.release), 'Star draw', r ? drawAt(ctx, rStar, p.release) : '–'],
        [ctx.db.genres[p.pitch.script.genre]?.name ?? '', 'Genre', r ? ctx.db.genres[r.genre]?.name ?? '' : '–'],
        [m.tracking.heat, 'Heat', '–'],
      ], p.release.year, <>
        <p className="sub">{m.feud?.bouts.length ? `Head to head with ${studioShort(ctx, m.feud.rivalId)}: ${m.feud.wins}–${m.feud.losses}.` : `Moving it: ${m.tracking.parts.slice(0, 4).map((x) => `${x.label.toLowerCase()} ${x.value > 0 ? '+' : ''}${x.value}`).join(', ')}`}</p>
        {hypeEnabled(ctx) && <button className="go" onClick={() => g.setView({ kind: 'campaign', productionId: p.id })}>Open the campaign</button>}</>);
  }
  const top = page.chart[0];
  // A film still playing from before the game began is in the pack's history, not in the game's own book.
  const rec = top && (g.world.films.find((f) => f.id === top.filmId) ?? historyFilms(ctx.db, g.world, save.startYear).find((f) => f.id === top.filmId));
  const star = rec && starOf(ctx, save, rec);
  return (
    <section className="pn feature">
      <h3 className="bar">{top ? 'No. 1 this weekend' : 'Your office'}<small>nothing of ours opens soon</small></h3>
      <div className="lead1">
        <div className="frame">{rec && !star ? posterOf(ctx, rec) : <Photo person={star} year={save.date.year} />}</div>
        <div>{top ? <><h2>{top.title}</h2><p>{studioShort(ctx, top.studioId)}{star && <>, with <PersonLink id={star.id} /></>}{!star && studioShort(ctx, top.studioId).endsWith('.') ? '' : '.'} {money(top.weekend)} in its {top.weeks === 1 ? 'first weekend' : `week ${top.weeks}`}, {money(top.total)} in all.</p></> : <p>Press “Next week” and the box office will start to move.</p>}
          <button className="go" onClick={() => { g.setPhase('pitch'); g.setView({ kind: 'greenlight' }); }}>Greenlight a film</button></div>
        <div><HottestNames ctx={ctx} save={save} rows={5} /></div>
      </div>
    </section>
  );
}

function Chart({ ctx, rows, title }: { ctx: SimContext; rows: ChartRow[]; title?: string }) {
  const g = useGame();
  // My own films by production, everyone's by their record.
  const charted = (r: ChartRow): DrawnFilm => {
    const p = r.productionId ? g.save?.slate.find((x) => x.id === r.productionId) : undefined, rec = p ? undefined : g.world.films.find((f) => f.id === r.filmId);
    return p ? drawnScript(p.pitch.script, p.release.year, r.studioId, p.cast, p.directorId) : rec ? drawnRecord(rec) : { title: r.title, genre: r.genre, year: g.save?.date.year ?? 1985, studioId: r.studioId, people: [] };
  };
  const [tv, setTv] = useState(false), hasTv = !title && !!g.save && rivalTvOn(tvCtx(ctx, g.save));
  return (
    <section className="pn boxoffice">
      {hasTv ? <div className="tabs" role="tablist">{([[false, 'Weekend box office'], [true, 'Television']] as const).map(([t, l]) => <button key={l} role="tab" aria-selected={tv === t} className={tv === t ? 'on' : ''} onClick={() => setTv(t)}>{l}</button>)}</div>
        : <h3 className="bar">{title ?? 'Weekend box office'}</h3>}
      {hasTv && tv ? <RatingsTable /> : rows.length ? <table className="h-chart num">
        <thead><tr><th>#</th><th>Film</th><th className="r">Weekend</th><th className="r">Chg</th><th className="r">Total</th></tr></thead>
        <tbody>{rows.slice(0, 10).map((r) => (
          <tr key={r.filmId} className={`link ${r.productionId ? 'you' : ''}`} onClick={() => g.setView(r.productionId ? { kind: 'event', productionId: r.productionId } : { kind: 'studio', studioId: r.studioId })}>
            <td>{r.rank}</td><td className="t"><span className="filmcell"><PosterThumb db={ctx.db} poster={posterFor(ctx.db, { id: r.filmId, title: r.title })} film={charted(r)} /><span><b>{r.title}</b><small>{studioShort(ctx, r.studioId)}</small></span></span></td><td className="r">{money(r.weekend)}</td>
            <td className="r">{r.change === null ? <span className="neu">New</span> : `${Math.round(r.change * 100)}%`}</td><td className="r">{money(r.total)}</td>
          </tr>
        ))}</tbody>
      </table> : <p className="story">No films in release.</p>}
    </section>
  );
}

function GoalsPanel({ save }: { save: PlaySave }) {
  const g = useGame();
  const b = save.board;
  if (!b || !b.proposed.length) return <span />;
  const open = !b.goals.length;
  return (
    <section className="pn h-board">
      <h3 className="bar">{open ? 'The board proposes' : `Board goals ${b.year}`}<small><button className="namelink" onClick={() => g.setView({ kind: 'board' })}>Confidence {b.confidence}</button></small></h3>
      <div className="goals-mini">{open ? <div className="h-board-goal">{b.proposed.length} goals are on the table. Strike one in the in-tray.</div> : goalProgress(save, g.world).map((r) => <div key={r.goal.id} className="h-board-goal">{r.goal.text}{!open && <span className={`goalbar${r.met ? ' met' : ''}`}><i style={{ width: `${Math.round(r.share * 100)}%` }} /></span>}</div>)}</div>
    </section>
  );
}

type NewsTab = 'news' | 'gossip' | 'soon' | 'names';
function NewsPanel({ ctx, save, page }: { ctx: SimContext; save: PlaySave; page: FrontPage }) {
  const face = useNewsFace();
  const skin = useSkin();
  const [tab, setTab] = useState<NewsTab>('news');
  const stories = [...new Set([...page.headlines, ...page.wire])].slice(0, 14);
  const tabs: [NewsTab, string][] = [['news', 'Headlines'], ...(page.gossip.length ? [['gossip', skin?.trade.gossipTitle ?? 'Gossip'] as [NewsTab, string]] : []), ['soon', 'Opening'], ['names', 'Names']];
  const on = tabs.some(([t]) => t === tab) ? tab : 'news';
  return (
    <section className="pn">
      <div className="tabs" role="tablist">{tabs.map(([t, l]) => <button key={t} role="tab" aria-selected={on === t} className={on === t ? 'on' : ''} onClick={() => setTab(t)}>{l}</button>)}</div>
      <div className="well">
        {on === 'news' && <>
          {stories.map((h, i) => <article key={i} className="story">{face(h)}{h}</article>)}
          {!stories.length && <p className="story">Press “Next week” and the trades will have something to say.</p>}
          {page.history && <article className="story h-history"><b>This week in history</b><p>{page.history.text}</p></article>}
        </>}
        {on === 'gossip' && <div className="h-gossip">
          <RecordWatch />
          <AwardWatch />
          {page.gossip.map((x, i) => (
            <p key={i} className={`story ${x.settled ? `settled ${x.settled}` : ''}`}>{x.settled && <b className={x.settled === 'called' ? 'good' : 'bad'}>{x.settled === 'called' ? 'Called it. ' : 'Got it wrong. '}</b>}{x.text}
              <span className="sub">{x.source}{x.record.settled > 0 ? `, right ${x.record.called} times of ${x.record.settled} this past year` : ', no track record yet'}</span></p>
          ))}
          <SourceCards ctx={ctx} save={save} />
        </div>}
        {on === 'soon' && <OpeningSoon ctx={ctx} save={save} />}
        {on === 'names' && <HottestNames ctx={ctx} save={save} rows={20} />}
      </div>
    </section>
  );
}

/** Who's who in the column: each source's beat, leanings and track record. Reliability itself stays hidden. */
function SourceCards({ ctx, save }: { ctx: SimContext; save: PlaySave }) {
  const cards = sourceCards(ctx, save);
  if (!cards.length) return null;
  const BEAT: Record<string, string> = { sets: 'sets', rivals: 'rival pictures', casting: 'casting', behaviour: 'who behaves', dates: 'schedules' };
  return (
    <details className="sources">
      <summary>The sources</summary>
      {cards.map((c) => (
        <div key={c.source.id} className="h-source story">
          <b>{c.source.name}</b> <i>{c.source.outlet}</i>
          <div>{c.source.bio}</div>
          <div className="sub">
            Covers {c.source.beats.map((b) => BEAT[b] ?? b).join(', ')}
            {c.leanings.length > 0 && <> · {c.leanings.map((l) => `${l.lean > 0 ? 'soft on' : 'hard on'} ${l.studio}`).join(', ')}</>}
          </div>
          <div className="sub">
            Last 12 months: {c.recent.settled ? `called ${c.recent.called} of ${c.recent.settled}` : 'nothing settled yet'}
            {c.years.length > 0 && <> · {c.years.slice(0, 4).map((y) => `${y.year}: ${y.called}/${y.called + y.missed}`).join(' · ')}</>}
          </div>
        </div>
      ))}
    </details>
  );
}

/** The release schedule for the next few weekends: every wide release, yours highlighted. */
function OpeningSoon({ ctx, save, weeks = 8 }: { ctx: SimContext; save: PlaySave; weeks?: number }) {
  const now = absWeek(save.date);
  const rows = useMemo(() => {
    const out: { w: number; title: string; studio: string; genre: string; mine: boolean; strength: number }[] = [];
    for (const y of new Set([save.date.year, fromAbsWeek(now + weeks).year])) {
      for (const f of rivalSlate(ctx, save, y)) {
        const w = absWeek({ year: y, week: f.record.week });
        if (w > now && w <= now + weeks) out.push({ w, title: f.record.title, studio: studioShort(ctx, f.record.studioId), genre: ctx.db.genres[f.record.genre]?.name ?? '', mine: false, strength: f.strength });
      }
    }
    for (const p of save.slate) {
      const w = absWeek(p.release);
      if (w > now && w <= now + weeks) out.push({ w, title: p.pitch.script.title, studio: studioShort(ctx, save.studioId), genre: ctx.db.genres[p.pitch.script.genre]?.name ?? '', mine: true, strength: 99 });
    }
    return out.sort((a, b) => a.w - b.w || b.strength - a.strength).slice(0, 40);
  }, [ctx, save, now, weeks]);
  return (
    <>
      {rows.length ? (
        <table className="h-chart num"><tbody>
          {rows.map((r) => (
            <tr key={`${r.w}-${r.title}`} className={r.mine ? 'you' : ''}>
              <td className="t" style={{ width: 54 }}>{dateLabel(fromAbsWeek(r.w)).split(',')[0]}</td>
              <td className="t"><b>{r.title}</b> · {r.studio}</td>
              <td>{r.genre}</td>
            </tr>
          ))}
        </tbody></table>
      ) : <p className="story">No wide releases dated yet.</p>}
    </>
  );
}

/** The business's biggest box office draws right now, and whether they can be hired. */
function HottestNames({ ctx, save, rows }: { ctx: SimContext; save: PlaySave; rows: number }) {
  const now = absWeek(save.date);
  const list = useMemo(() => Object.values(ctx.db.actors).filter((a) => isWorking(ctx.cfg, a, save.date.year))
    .map((a) => ({ a, draw: Number(drawAt(ctx, a, save.date)) })).sort((x, y) => y.draw - x.draw).slice(0, rows), [ctx, save.date, save.statChanges, rows]);
  return (
    <table className="h-chart num"><thead><tr><th>Hottest names</th><th className="r">Draw</th><th>Status</th></tr></thead><tbody>
      {list.map(({ a, draw }) => {
        const b = bookingOf(save, a.id, now);
        return <tr key={a.id}><td><span className="who"><Portrait person={a} size={18} /><PersonLink id={a.id} /></span></td><td className="r">{draw}</td><td title={b && `${studioShort(ctx, b.studioId)}, ${b.title}`}>{b ? <span className="sub"><span className="busyfor">{b.studioId === save.studioId ? 'Ours' : studioShort(ctx, b.studioId)}, </span>{b.to - now} wk</span> : <span className="good">Free</span>}</td></tr>;
      })}
    </tbody></table>
  );
}

// ─── Our films ──────────────────────────────────────────────────────────────

export const STAGE_LABEL: Record<string, string> = {
  'pre-production': 'pre-production', shooting: 'shooting', 'post-production': 'post-production', ready: 'in the can', campaign: 'campaign', 'in release': 'in theaters',
};

export function cardNote(ctx: SimContext, save: PlaySave, p: Production): string {
  const now = absWeek(save.date);
  const sc = p.schedule;
  const r = absWeek(p.release);
  switch (stageOf(ctx, p, save.date)) {
    case 'pre-production': return `Cameras roll in ${sc.shootStart - now} wk`;
    case 'shooting': return `Wraps in ${sc.wrap - now} wk`;
    case 'post-production': return `Post ends in ${sc.ready - now} wk · opens ${dateLabel(p.release)}`;
    case 'ready': return `Finished, ${r - sc.ready} wk to spare · opens ${dateLabel(p.release)}`;
    case 'campaign': return `Campaign on. Opens in ${r - now} wk`;
    default: {
      const res = p.result;
      if (!res) return 'Opening';
      const k = Math.min(res.boxOffice.weekly.length, now - r + 1);
      return `Wk ${k}: ${money(res.boxOffice.weekly.slice(0, k).reduce((a, x) => a + x, 0))}`;
    }
  }
}

/** Prep, shoot, post and spare weeks as one strip, with today marked. */
export function ScheduleStrip({ p, now }: { p: Production; now: number }) {
  const g = absWeek(p.greenlit);
  const r = absWeek(p.release);
  const sc = p.schedule;
  const span = Math.max(1, r - g);
  const pct = (a: number, b: number) => `${(Math.max(0, b - a) / span) * 100}%`;
  return (
    <div className="h-sched" title={`Prep ${sc.shootStart - g} wk · shoot ${sc.wrap - sc.shootStart} wk · post ${sc.ready - sc.wrap} wk · ${Math.max(0, r - sc.ready)} wk to spare`}>
      <i className="prep" style={{ width: pct(g, sc.shootStart) }} />
      <i className="shoot" style={{ width: pct(sc.shootStart, sc.wrap) }} />
      <i className="post" style={{ width: pct(sc.wrap, Math.min(sc.ready, r)) }} />
      <i className="spare" style={{ width: pct(sc.ready, r) }} />
      {now >= g && now < r && <b style={{ left: `${((now - g) / span) * 100}%` }} />}
    </div>
  );
}

/** Everything in production, one row each, with the scripts on the desk underneath. */
function OurFilms({ ctx, save }: { ctx: SimContext; save: PlaySave }) {
  const g = useGame();
  const now = absWeek(save.date);
  const studio = ctx.db.studios[save.studioId];
  const films = [...save.slate].sort((a, b) => Number(!!a.result) - Number(!!b.result) || absWeek(a.release) - absWeek(b.release));
  const open = (o: PitchOffer) => { g.setDraft(draftFor(ctx, save, o)); g.setPhase('pitch'); g.setView({ kind: 'greenlight' }); };
  const scripts = [
    ...(save.projects ?? []).map((o) => ({ o: o as PitchOffer, cls: 'held', status: `Our own, for ${dateLabel(o.release)}`, price: o.paid ? 'paid' : money(o.price) })),
    ...save.development.map((o) => ({ o: o as PitchOffer, cls: 'held', status: o.commissioned ? 'Commissioned, ours' : 'Held, ours', price: 'paid' })),
    ...save.desk.offers.map((o) => ({ o, cls: 'offer', status: 'Offered', price: money(o.price) })),
  ];
  return (
    <section className="pn ourfilms">
      <h3 className="bar">Our films<small>{filmsInProgress(save.slate)} of {filmCap(ctx, studio)} production slots · {developmentUsed(save)} of {developmentCap(ctx, studio)} scripts held or being written</small></h3>
      <div className="well scrolltable">
        <table className="h-table num">
          <thead><tr><th>Film</th><th>Stage</th><th>Schedule</th><th>Opens</th><th>Star</th><th className="r">Hype</th><th className="r">Cost</th></tr></thead>
          <tbody>
            {films.map((p) => {
              const star = leadOf(ctx, p);
              const todo = openIncidents(save, p).length;
              return (
                <tr key={p.id} className="link film" title={p.result ? 'Watch the opening weekend again' : 'Hype, trailer, press tour, spend and date'}
                  onClick={() => (p.result ? g.setView({ kind: 'event', productionId: p.id }) : hypeEnabled(ctx) && g.setView({ kind: 'campaign', productionId: p.id }))}>
                  <td><PosterThumb db={ctx.db} poster={posterOfScript(ctx.db, p.pitch.script, leadIds(p.cast))} film={drawnScript(p.pitch.script, p.release.year, save.studioId, p.cast, p.directorId)} /><b>{p.pitch.script.title}</b><div className="sub">{ctx.db.genres[p.pitch.script.genre]?.name} · script {p.pitch.coverage}</div>{todo > 0 && <div className="h-alert">Decision needed: see the in-tray</div>}</td>
                  <td>{STAGE_LABEL[stageOf(ctx, p, save.date)]}</td>
                  <td>{!p.result && <ScheduleStrip p={p} now={now} />}<div className="sub">{cardNote(ctx, save, p)}</div></td>
                  <td>{dateLabel(p.release)}</td>
                  <td>{star && <span className="who"><Portrait person={star} size={24} /><PersonLink id={star.id} /></span>}</td>
                  <td className="r">{!p.result && hypeEnabled(ctx) ? hypeMeter(ctx, save, p) : ''}</td>
                  <td className="r">{money(p.costs.script + p.costs.production + p.costs.fees + p.costs.marketing)}</td>
                </tr>
              );
            })}
            {(save.commissions ?? []).map((c) => (
              <tr key={c.id} className="writing"><td><b>{c.title ?? 'Untitled script'}</b><div className="sub">{commissionLine(ctx, save, c)}</div></td><td>being written</td><td className="sub">Arrives in {Math.max(1, c.due - now)} wk</td><td>{dateLabel(fromAbsWeek(c.due))}</td><td /><td /><td className="r">{money(c.fee)}</td></tr>
            ))}
            {[...save.films].sort((a, b) => absWeek(b.release) - absWeek(a.release)).slice(0, 8).map((f, i) => (
              <tr key={f.id ?? i} className={f.id ? 'link done' : ''} onClick={() => f.id && g.setView({ kind: 'results', filmId: f.id })}><td><b>{f.title}</b><div className="sub">{ctx.db.genres[f.genre]?.name}</div></td><td>finished</td><td className="sub">{money(f.worldwide)} worldwide</td><td>{dateLabel(f.release)}</td><td colSpan={2} className={f.profit >= 0 ? 'good' : 'bad'}>{f.verdict}, {money(f.profit)}</td><td className="r">{money(f.cost)}</td></tr>
            ))}
          </tbody>
        </table>
        {!films.length && !save.films.length && <p className="story">Nothing in production yet. Greenlight a film to start.</p>}
        <h3 className="bar scripts">Scripts on the desk</h3>
        {scripts.length ? <table className="h-table num scripttable">
          <thead><tr><th>Script</th><th>Genre</th><th>Coverage</th><th>Status</th><th className="r">Price</th></tr></thead>
          <tbody>{scripts.map(({ o, cls, status, price }) => (
            <tr key={o.pitch.script.id} className={`link ${cls}`} title={o.pitch.script.logline} onClick={() => open(o)}>
              <td><b>{o.pitch.script.title}</b></td><td>{ctx.db.genres[o.pitch.script.genre]?.name}</td><td><b className="grade">{o.pitch.coverage}</b></td>
              <td>{status}</td><td className="r">{price}</td>
            </tr>
          ))}</tbody>
        </table> : <p className="story">{submissionsSetting(ctx, save) === 'off' ? 'Submissions are off: commission what you want.' : 'No new scripts on the desk. You can commission one.'}</p>}
      </div>
    </section>
  );
}

// ─── The in-tray ────────────────────────────────────────────────────────────

const MEMO_FROM: Record<string, string> = {
  rights: 'Legal', story: 'Story department', welcome: 'The chairman', scripts: 'Story department', production: 'Head of production', campaign: 'Marketing',
  opening: 'Distribution', results: 'Accounting', money: 'Accounting', board: 'Chairman of the board',
};
/** Who signs a memo: a named member of staff from the pack (headlines.staff.<kind>), steady per memo. */
const senderOf = (ctx: SimContext, i: InboxItem) => {
  if (i.kind === 'deal') return 'Business affairs';
  if (i.kind === 'awards') return 'Publicity';
  if (i.kind === 'agent') return agentMemoSender(ctx, i) ?? 'An agent';
  const staff = ctx.db.lists[`headlines.staff.${i.kind}`] ?? [];
  return staff.length ? staff[(i.id * 7 + i.kind.length) % staff.length]! : MEMO_FROM[i.kind];
};

/** Whether a message is still waiting for an answer. */
function waiting(save: PlaySave, i: InboxItem): boolean {
  if (i.incidentId) { const p = save.slate.find((x) => x.id === i.filmId); return !!p && openIncidents(save, p).some((x) => x.id === i.incidentId); }
  if (i.offerId) { const o = save.agents?.offers.find((x) => x.id === i.offerId); return !!o && !o.answer && o.until >= absWeek(save.date); }
  return !!i.boardStrike && !!save.board && !save.board.goals.length && save.board.proposed.length > 0 && save.board.year === i.date.year;
}

/** The messages as a list, and the one being read below it. What needs an answer is picked first. */
function InTray({ ctx, save }: { ctx: SimContext; save: PlaySave }) {
  const g = useGame();
  const skin = useSkin();
  const [all, setAll] = useState(false);
  // Newest first. Whatever still waits for an answer is always in the list, however old.
  const items = useMemo(() => [...save.inbox].reverse().filter((i, n) => all || n < 40 || waiting(save, i)), [save, all]);
  const todo = items.filter((i) => waiting(save, i));
  const [picked, setPicked] = useState<number | null>(null);
  const now = absWeek(save.date);
  useEffect(() => setPicked(null), [now]);
  const fresh = (i: InboxItem) => absWeek(i.date) === now;
  // This week's decisions first, then this week's big news, then letters still waiting.
  const sel = items.find((i) => i.id === picked) 
    ?? todo.find((i) => fresh(i) && !i.offerId) ?? items.find((i) => fresh(i) && (i.kind === 'results' || i.kind === 'opening')) ?? todo[0] ?? items[0];
  const action = (i: InboxItem) => {
    if (i.kind === 'opening' && i.filmId && save.slate.some((p) => p.id === i.filmId && p.result)) return <button className="h-stamp" onClick={() => g.setView({ kind: 'event', productionId: i.filmId! })}>Replay the opening</button>;
    if (i.kind === 'results' && i.filmId) return <button className="h-stamp" onClick={() => g.setView({ kind: 'results', filmId: i.filmId! })}>Open the books</button>;
    if (i.incidentId && i.filmId) {
      const p = save.slate.find((x) => x.id === i.filmId);
      const inc = p && openIncidents(save, p).find((x) => x.id === i.incidentId);
      if (p && inc) {
        const film = { budget: p.budget, directorId: p.directorId, cast: p.cast, greenlit: p.greenlit };
        const left = p.contingency ? Math.max(0, p.contingency.held - p.contingency.used) : 0;
        return (
          <div className="h-choices">
            {incidentChoices(ctx, inc, film).map((c, k) => (
              <button key={c.id} className="h-stamp" title={c.detail} onClick={() => g.decide(p.id, inc.id, c.id)}>
                {c.label}{c.cost ? ` · ${money(c.cost)}` : ''}{c.weeks ? ` · +${c.weeks} wk` : ''}{c.waste ? ` · ${money(c.waste)} wasted` : ''}{k === 0 ? ' (default)' : ''}
              </button>
            ))}
            <span className="h-contingency">Contingency left: {money(left)}. If you don't decide this week, the line producer takes the default.</span>
          </div>
        );
      }
      const done = p?.incidents?.find((x) => x.id === i.incidentId);
      return done?.choice ? <span className="h-decided">{done.byDefault ? 'Line producer\'s call' : 'Decided'}: {incidentChoices(ctx, done, { budget: p!.budget, directorId: p!.directorId, cast: p!.cast, greenlit: p!.greenlit }).find((c) => c.id === done.choice)?.label}</span> : null;
    }
    if (i.offerId) return <OfferActions ctx={ctx} save={save} id={i.offerId} />;
    if (i.kind === 'deal' && i.personId) return <button type="button" className="h-btn" onClick={() => g.setView({ kind: 'person', personId: i.personId! })}>Open their page</button>;
    if (i.kind === 'awards') {
      const night = ceremonyNow(ctx, { ...save, date: i.date }, g.world);
      return <>{night && <button type="button" className="h-btn primary" onClick={() => g.setView({ kind: 'ceremony', awardId: night })}>Watch the night</button>} <button type="button" className="h-btn" onClick={() => g.setView({ kind: 'awards' })}>Open Awards</button></>;
    }
    if (i.kind === 'tv') return <button type="button" className="h-btn" onClick={() => g.setView({ kind: 'shows' })}>Open Shows</button>;
    if (i.boardStrike) {
      const b = save.board;
      if (b && !b.goals.length && b.proposed.length) {
        return (
          <div className="h-choices">
            {b.proposed.map((goal) => (
              <button key={goal.id} className="h-stamp" title={goal.text} onClick={() => g.strike(goal.id)}>Strike: {goal.text}</button>
            ))}
          </div>
        );
      }
      const current = b && b.year === i.date.year;
      const struck = current ? b.struck : b?.history.find((h) => h.year === i.date.year)?.struck;
      const text = current ? b.proposed.find((x) => x.id === struck)?.text : undefined;
      return struck ? <span className="h-decided">Struck: {text ?? 'one goal'}</span> : null;
    }
    if (i.kind === 'campaign' && i.filmId && hypeEnabled(ctx) && save.slate.some((p) => p.id === i.filmId && !p.result)) return <button className="h-stamp" onClick={() => g.setView({ kind: 'campaign', productionId: i.filmId! })}>Open the campaign</button>;
    if (i.kind === 'scripts' || i.kind === 'welcome') return <button className="h-stamp" onClick={() => { g.setPhase('pitch'); g.setView({ kind: 'greenlight' }); }}>Read the scripts</button>;
    return null;
  };
  const film = sel?.filmId ? save.slate.find((p) => p.id === sel.filmId) : undefined;
  const offered = sel?.offerId ? save.agents?.offers.find((o) => o.id === sel.offerId)?.people[0] : undefined;
  const about = offered ? ctx.db.actors[offered] ?? ctx.db.directors[offered] : film && leadOf(ctx, film);
  return (
    <section className="pn h-tray">
      <h3 className="bar">{skin?.panels.inbox.label ?? 'In-tray'}<small>{todo.length ? `${todo.length} need${todo.length === 1 ? 's' : ''} an answer` : 'nothing waiting'}</small></h3>
      <div className="well">
        {items.map((i) => (
          <button key={i.id} className={`item memo ${i.kind} ${i.id === sel?.id ? 'on' : ''} ${waiting(save, i) ? 'todo' : ''}`} onClick={() => setPicked(i.id)}><span className="d">{dateLabel(i.date).replace(/,.*/, '')}</span><span className="t">{i.title}</span></button>
        ))}
        {items.length < save.inbox.length && <button className="morerows" onClick={() => setAll(true)}>Older messages ({save.inbox.length - items.length})</button>}
        {!items.length && <p className="story">Nothing in the tray.</p>}
      </div>
      {sel && (
        // An answered message stays on screen, so its outcome can be read.
        <div className={`read h-memo ${sel.kind}`} onClickCapture={() => setPicked(sel.id)}>
          <div className="read-text">
            {about && <Portrait person={about} size={54} />}
            <div className="subj">{sel.title}</div>
            <div className="sub">{senderOf(ctx, sel)} · {dateLabel(sel.date)}</div>
            <p>{sel.body}</p>
          </div>
          {action(sel) && <div className="h-stamps">{action(sel)}</div>}
        </div>
      )}
    </section>
  );
}
