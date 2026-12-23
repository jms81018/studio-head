import { AgentsPage, OfferActions } from './Agents';
import { BoardPage } from './BoardPage';
import { Finances } from './Finances';
import { Industry, StudioPage } from './Industry';
import { News, useNewsFace } from './News';
import { useMemo } from 'react';
import {
  agentMemoSender,
  sourceCards, goalProgress, boardMood,
  absWeek, committedSpend, developmentCap, developmentUsed, submissionsSetting, incidentChoices, openIncidents, filmCap, filmsInProgress, fromAbsWeek, frontPage, headline, isWorking, ledgerProfit, moneyOwed, personStatsAt, rivalSlate, Rng, stageOf, stageProgress,
  type ChartRow, type EraSkin, type FrontPage as Paper, type InboxItem, type MainEvent, type PitchOffer, type PlaySave, type Production, type SimContext,
} from '../../../engine';
import { dateLabel, money, personName } from '../game/format';
import { ctxOf, gameOf, useGame } from '../game/store';
import { GreenlightFlow } from './Greenlight';
import { CampaignDesk } from './CampaignDesk';
import { hypeEnabled, hypeMeter } from '../../../engine';
import { CommissionDesk } from './Commission';
import { FilmPoster, RecordPoster } from '../design/art';
import { SkinScope, useSkin } from '../design/theme';
import { HeatDial, HeatParts } from '../design/widgets';
import { OpeningEvent } from './OpeningEvent';
import { FilmResults, Records } from './Results';
import { Calendar } from './Calendar';
import { Projects } from './Projects';
import { bookingOf, PersonLink, PersonPage, Talent } from './Talent';

/** The weekly hub: the studio office with the trade paper on the desk. */
export function Hub() {
  const g = useGame();
  if (!g.base) return <div className="panel">Loading…</div>;
  if (!g.save) return null;
  return (
    <SkinScope>
      <OfficeStrip />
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
      {g.view.kind === 'talent' && <Talent />}
      {g.view.kind === 'calendar' && <Calendar />}
      {g.view.kind === 'finances' && <Finances />}
      {g.view.kind === 'industry' && <Industry />}
      {g.view.kind === 'studio' && <StudioPage key={g.view.studioId} studioId={g.view.studioId} />}
      {g.view.kind === 'news' && <News />}
      {g.view.kind === 'board' && <BoardPage />}
      {g.view.kind === 'agents' && <AgentsPage agentId={g.view.agentId} />}
      {g.view.kind === 'person' && <PersonPage key={g.view.personId} personId={g.view.personId} />}
      {g.view.kind === 'event' && <OpeningEvent productionId={g.view.productionId} />}
      <Wire />
    </SkinScope>
  );
}

// ─── The office strip ───────────────────────────────────────────────────────

/** The board's goals for the year and its mood. Information only until step 8. */
function BoardStrip() {
  const g = useGame();
  const save = g.save!;
  const b = save.board;
  if (!b || !b.proposed.length) return null;
  const rows = goalProgress(save, g.world!);
  const open = !b.goals.length;
  return (
    <div className="h-board tex" title={rows.map((r) => r.goal.text).join('\n')}>
      <div className="h-board-head"><b>Board</b> {b.confidence} · {boardMood(b.confidence)}</div>
      {open ? <div className="h-board-open">Strike one of {b.proposed.length} goals (in-tray)</div> : rows.map((r) => (
        <div key={r.goal.id} className={`h-board-goal${r.met ? ' met' : ''}`}>
          <span className="h-board-bar"><i style={{ width: `${Math.round(r.share * 100)}%` }} /></span>
          <span className="h-board-label">{r.goal.kind === 'genre_profit' || r.goal.kind === 'genre_hit' ? 'brand' : r.goal.kind}</span>
        </div>
      ))}
    </div>
  );
}

function OfficeStrip() {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const save = g.save!;
  const studio = ctx.db.studios[save.studioId]!;
  const [mon, rest] = dateLabel(save.date).split(' ');
  const day = rest!.replace(',', '');
  const year = save.ledger.find((l) => l.year === save.date.year);
  return (
    <>
      <header className="h-top">
        <div className="h-plate"><b>{studio.name}</b>Office of the President</div>
        <div className="h-cal" aria-label={dateLabel(save.date)}><div className="m">{mon}</div><div className="d">{day}</div><div className="y">Week {save.date.week} · {save.date.year}</div></div>
        <div className="h-ledger tex">
          <span>Cash</span><b className={save.cash < 0 ? 'bad' : ''}>{money(save.cash)}</b>
          <span>Owed to us</span><b>{money(moneyOwed(save))}</b>
          <span>Committed</span><b>{money(committedSpend(save))}</b>
          {(save.finance?.debt ?? 0) > 0 && <><span>Owed the bank</span><b className="bad">{money(save.finance!.debt)}</b></>}
          <span>{save.date.year} so far</span><b className={year && ledgerProfit(year) < 0 ? 'bad' : ''}>{money(year ? ledgerProfit(year) : 0)}</b>
        </div>
        <BoardStrip />
        <div className="h-go">
          <button className="h-btn week" onClick={g.nextWeek} disabled={!!save.over}>Next week</button>
          <button className="h-btn sim" onClick={g.simUntil} disabled={!!save.over}>Sim until something needs me</button>
        </div>
      </header>
      {g.last && g.last.weeks > 1 && <div className="h-last">{g.last.weeks} weeks went by. {g.last.reason ? `Stopped for: ${g.last.reason}.` : ''}</div>}
    </>
  );
}

// ─── Game over ──────────────────────────────────────────────────────────────

/** Fired or bankrupt: the career in one page, and the way back to the menu. */
function GameOver({ ctx, save }: { ctx: SimContext; save: PlaySave }) {
  const g = useGame();
  const studio = ctx.db.studios[save.studioId]!;
  const over = save.over!;
  const films = save.films;
  const best = [...films].sort((a, b) => b.worldwide - a.worldwide)[0];
  const profit = save.ledger.reduce((t, l) => t + ledgerProfit(l), 0);
  return (
    <main className="h-desk">
      <section className="h-paper h-over">
        <h1>{over.reason === 'fired' ? `${studio.name} shows its president the door` : `${studio.name} goes under`}</h1>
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
    </main>
  );
}

// ─── The desk: paper on the left, slate and in-tray on the right ────────────

function HubDesk() {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const game = gameOf(g)!;
  const skin = useSkin();
  const page = useMemo(() => frontPage(ctx, game), [ctx, game.play, game.world]);
  if (!skin) return null;
  if (game.play.over) return <GameOver ctx={ctx} save={game.play} />;
  return (
    <main className="h-desk">
      <FrontPage ctx={ctx} save={game.play} page={page} skin={skin} />
      <aside className="h-wall">
        <SlateBoard ctx={ctx} save={game.play} skin={skin} />
        <InTray ctx={ctx} save={game.play} skin={skin} />
      </aside>
    </main>
  );
}

const studioName = (ctx: SimContext, id: string) => ctx.db.studios[id]?.name ?? 'Independent';
export const studioShort = (ctx: SimContext, id: string) => ctx.db.studios[id]?.shortName ?? 'Indie';

function FrontPage({ ctx, save, page, skin }: { ctx: SimContext; save: PlaySave; page: Paper; skin: EraSkin }) {
  const face = useNewsFace();
  const m = page.main;
  const rng = new Rng(`${save.saveSeed}:paper:${absWeek(save.date)}`);
  const studio = ctx.db.studios[save.studioId]!;
  let banner: string;
  let deck: string;
  if (m && m.rival) {
    banner = headline(ctx.db, rng, 'showdown', {
      title: m.production.pitch.script.title, studio: studio.shortName, rival: m.rival.film.title, rivalStudio: studioShort(ctx, m.rival.film.studioId),
    }, `‘${m.production.pitch.script.title}’ vs ‘${m.rival.film.title}’`);
    deck = headline(ctx.db, rng, 'showdown_deck', {});
  } else if (m) {
    banner = `‘${m.production.pitch.script.title}’ ${m.weeksAway === 0 ? 'opens this weekend' : `opens in ${m.weeksAway} week${m.weeksAway > 1 ? 's' : ''}`}`;
    deck = 'No major rival has dated a film against it. Exhibitors like the odds.';
  } else {
    banner = page.headlines[0] ?? 'A quiet week in the business';
    deck = page.chart[0] ? `${page.chart[0].title} leads a field of ${page.chart.length} with ${money(page.chart[0].weekend)} over the weekend.` : '';
  }
  const top = page.chart[0];
  return (
    <article className="h-paper tex">
      <div className="h-mast">
        <div className="h-ear">
          <b>{m ? 'Tracking' : 'Top film'}</b>
          {m ? <>{m.production.pitch.script.title} {money(m.tracking.opening)}{m.rival && <> · {m.rival.film.title} {money(m.rival.tracking)}</>}</> : top ? `${top.title}, ${money(top.weekend)}` : '—'}
        </div>
        <h1>{skin.trade.name}</h1>
        <div className="h-ear r">
          <b>{skin.panels.heat.label}</b>
          {m ? <>{m.tracking.heat} · {skin.heatZones[Math.min(4, Math.floor(m.tracking.heat / 20))]!.name}</> : 'Nothing of yours opening soon'}
        </div>
      </div>
      <div className="h-dateline"><span>Vol. {save.date.year - 1930} · No. {save.date.week}</span><span>{dateLabel(save.date)}</span><span>Hollywood · {skin.trade.price}</span></div>
      <h2 className="h-banner">{banner}</h2>
      {deck && <p className="h-deck">{deck}</p>}
      {m ? <MainEventBox ctx={ctx} save={save} m={m} skin={skin} /> : top && <LeadStory ctx={ctx} row={top} />}
      <div className="h-fold">
        <section>
          <h3 className="h-kicker">{skin.trade.chartTitle}</h3>
          <ChartTable ctx={ctx} rows={page.chart} />
        </section>
        <section className="h-stories">
          {m && <OpeningSoon ctx={ctx} save={save} weeks={4} />}
          <h3 className="h-kicker" style={m ? { marginTop: 8 } : undefined}>The trade</h3>
          {(() => {
            // This week's stories first, then the last few weeks', never repeating the banner.
            const stories = [...new Set([...page.headlines, ...page.wire])].filter((h) => h !== banner).slice(0, m ? 4 : 6);
            return stories.length ? stories.map((h, i) => <article key={i} style={{ overflow: 'hidden' }}>{face(h)}<h4>{h}</h4></article>)
              : <p className="h-empty">Press "Next week" and the trade will have something to say.</p>;
          })()}
          {page.history && (
            <div className="h-history">
              <h3 className="h-kicker">This week in history</h3>
              <p>{page.history.text}</p>
            </div>
          )}
          {page.gossip.length > 0 && (
            <div className="h-gossip">
              <h3 className="h-kicker">{skin.trade.gossipTitle}</h3>
              {page.gossip.slice(0, 5).map((g, i) => (
                <p key={i} className={g.settled ? `settled ${g.settled}` : undefined}
                  title={g.record.settled ? `${g.source}: called ${g.record.called} of ${g.record.settled} in the last year` : `${g.source}: no track record yet this year`}>
                  {g.text}{!g.settled && <span className="h-gossip-src"> — {g.source}{g.record.settled > 0 && <> ({g.record.called} of {g.record.settled})</>}</span>}
                </p>
              ))}
              <SourceCards ctx={ctx} save={save} />
            </div>
          )}
          {/* Weeks with no notable anniversary give the space to the names list. */}
          <HottestNames ctx={ctx} save={save} rows={Math.max(2, (m ? 4 : 6) + (page.history ? 0 : 2) - Math.min(4, page.gossip.length))} />
        </section>
      </div>
    </article>
  );
}

/** Who's who in the column: each source's beat, leanings and track record. Reliability itself stays hidden. */
function SourceCards({ ctx, save }: { ctx: SimContext; save: PlaySave }) {
  const cards = sourceCards(ctx, save);
  if (!cards.length) return null;
  const BEAT: Record<string, string> = { sets: 'sets', rivals: 'rival pictures', casting: 'casting', behaviour: 'who behaves', dates: 'schedules' };
  return (
    <details className="h-sources">
      <summary>The sources</summary>
      {cards.map((c) => (
        <div key={c.source.id} className="h-source">
          <b>{c.source.name}</b> <i>{c.source.outlet}</i>
          <div>{c.source.bio}</div>
          <div className="h-source-meta">
            Covers {c.source.beats.map((b) => BEAT[b] ?? b).join(', ')}
            {c.leanings.length > 0 && <> · {c.leanings.map((l) => `${l.lean > 0 ? 'soft on' : 'hard on'} ${l.studio}`).join(', ')}</>}
          </div>
          <div className="h-source-meta">
            Last 12 months: {c.recent.settled ? `called ${c.recent.called} of ${c.recent.settled}` : 'nothing settled yet'}
            {c.years.length > 0 && <> · {c.years.slice(0, 4).map((y) => `${y.year}: ${y.called}/${y.called + y.missed}`).join(' · ')}</>}
          </div>
        </div>
      ))}
    </details>
  );
}

function LeadStory({ ctx, row }: { ctx: SimContext; row: ChartRow }) {
  const g = useGame();
  const rec = g.world.films.find((f) => f.id === row.filmId);
  return (
    <div className="h-lead">
      {rec ? <RecordPoster film={rec} db={ctx.db} studio={studioName(ctx, rec.studioId)} width={96} /> : <FilmPoster title={row.title} genreId={row.genre} year={g.save!.date.year} studio={studioName(ctx, row.studioId)} cast={[]} width={96} />}
      <div>
        <h3 className="h-kicker">No. 1 this weekend</h3>
        <p style={{ fontSize: 15, lineHeight: 1.3, margin: '2px 0' }}><b>{row.title}</b> ({studioName(ctx, row.studioId)}) took {money(row.weekend)} in its {row.weeks === 1 ? 'first' : `${row.weeks}th`} weekend, {money(row.total)} in all.</p>
        <p className="h-empty" style={{ fontSize: 13 }}>Your next opening will lead this page, with a tale of the tape against whoever dates a film against you.</p>
      </div>
      <OpeningSoon ctx={ctx} save={g.save!} />
    </div>
  );
}

/** The release schedule for the next few weekends: every wide release, yours highlighted. */
function OpeningSoon({ ctx, save, weeks = 5 }: { ctx: SimContext; save: PlaySave; weeks?: number }) {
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
    return out.sort((a, b) => a.w - b.w || b.strength - a.strength).slice(0, 9);
  }, [ctx, save, now, weeks]);
  return (
    <section>
      <h3 className="h-kicker">Opening soon</h3>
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
      ) : <p className="h-empty">No wide releases dated yet.</p>}
    </section>
  );
}

function MainEventBox({ ctx, save, m, skin }: { ctx: SimContext; save: PlaySave; m: MainEvent; skin: EraSkin }) {
  const p = m.production;
  const studio = ctx.db.studios[save.studioId]!;
  const lead = p.cast[0] ? ctx.db.actors[p.cast[0].personId] : undefined;
  const leads = p.cast.filter((c) => c.role === 'lead' || c.role === 'voice').map((c) => ctx.db.actors[c.personId]!).filter(Boolean);
  const r = m.rival?.film;
  const rLeadId = r?.credits.find((c) => c.role === 'lead')?.personId;
  const rLead = rLeadId ? ctx.db.actors[rLeadId] : undefined;
  const drawOf = (a: typeof lead) => (a ? Math.round(personStatsAt(ctx.cfg, a, p.release, ctx.statChanges).stats.draw!) : '—');
  const rows: [string, string | number, string | number][] = [
    ['Star', lead ? personName(lead) : '—', rLead ? personName(rLead) : r ? 'Unknowns' : '—'],
    ['Draw', drawOf(lead), drawOf(rLead)],
    ['Budget', money(p.budget + p.costs.fees), r ? money(r.budget) : '—'],
    ['Genre', ctx.db.genres[p.pitch.script.genre]!.name, r ? ctx.db.genres[r.genre]?.name ?? '—' : '—'],
    ['Tracking', money(m.tracking.opening), m.rival ? money(m.rival.tracking) : '—'],
  ];
  const when = m.weeksAway === 0 ? 'This weekend' : `${dateLabel(p.release)}`;
  return (
    <>
      <section className="h-bout" data-label={m.rival ? 'Main event' : 'Opening soon'} aria-label="Opening weekend main event">
        <div className="h-corner home">
          <FilmPoster title={p.pitch.script.title} genreId={p.pitch.script.genre} year={p.release.year} studio={studio.name} cast={leads} director={ctx.db.directors[p.directorId]} />
          <div className="who">{p.pitch.script.title}</div><div className="stu">{studio.shortName} · <PersonLink id={p.directorId} /></div>
        </div>
        <div className="h-tape">
          <div className="h-vs">vs.</div>
          <table><tbody>{rows.map(([k, a, b]) => <tr key={k}><td>{a}</td><td className="k">{k}</td><td>{b}</td></tr>)}</tbody></table>
          <p className="h-split" style={{ textAlign: 'center' }}>{when}</p>
        </div>
        <div className="h-corner away">
          {r ? <RecordPoster film={r} db={ctx.db} studio={studioName(ctx, r.studioId)} /> : <div className="h-poster" style={{ display: 'grid', placeItems: 'center', color: '#fff', background: '#333', fontFamily: 'var(--f-head)' }}>OPEN WEEKEND</div>}
          <div className="who">{r?.title ?? 'The field'}</div><div className="stu">{r ? studioName(ctx, r.studioId) : 'No major rival'}</div>
        </div>
        <div className="h-heat">
          <div className="h-dial"><HeatDial value={m.tracking.heat} label={skin.panels.heat.label} skin={skin} /></div>
          <div>
            <HeatParts parts={m.tracking.parts} />
            <p className="h-split">Tracking reads only what the trade can see: stars, marketing, the date and the competition. The script is still a secret.</p>
          </div>
        </div>
      </section>
      {m.feud && m.feud.bouts.length > 0 && (
        <section className="h-feud">
          <div>
            <h3>{skin.event.feudLabel}: {studio.shortName} vs {studioShort(ctx, m.feud.rivalId)}</h3>
            <p><b>{m.feud.wins > m.feud.losses ? `${studio.shortName} leads ${m.feud.wins}–${m.feud.losses}` : m.feud.wins < m.feud.losses ? `${studioShort(ctx, m.feud.rivalId)} leads ${m.feud.losses}–${m.feud.wins}` : `All square at ${m.feud.wins}–${m.feud.losses}`}</b> in head-to-head openings.</p>
          </div>
          <table className="h-bouts"><tbody>
            {m.feud.bouts.slice(0, 4).map((b) => (
              <tr key={`${b.year}-${b.week}`}><td>{b.year}</td><td>{b.ours} <b>{money(b.oursOpening)}</b></td><td>vs {b.theirs} <b>{money(b.theirsOpening)}</b></td><td className={b.won ? 'w' : 'l'}>{b.won ? 'W' : 'L'}</td></tr>
            ))}
          </tbody></table>
        </section>
      )}
    </>
  );
}

function ChartTable({ ctx, rows }: { ctx: SimContext; rows: ChartRow[] }) {
  if (!rows.length) return <p className="h-empty">No films in release.</p>;
  const top = rows[0]!.weekend;
  return (
    <div className="h-wrap">
      <table className="h-chart num">
        <thead><tr><th>TW</th><th>LW</th><th className="t">Title · studio</th><th>Weekend</th><th>Chg</th><th>Total</th><th>Wks</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.filmId} className={r.productionId ? 'you' : ''}>
              <td className="rk">{r.rank}</td>
              <td>{r.isNew ? <span className="neu">NEW</span> : r.lastRank ?? 're'}</td>
              <td className="t"><b>{r.title}</b> · {studioShort(ctx, r.studioId)}<span className="bar" style={{ width: `${(r.weekend / top) * 100}%` }} /></td>
              <td>{money(r.weekend)}</td>
              <td>{r.change === null ? '—' : `${Math.round(r.change * 100)}%`}</td>
              <td>{money(r.total)}</td>
              <td>{r.weeks}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The business's biggest box office draws right now, and whether they can be hired. */
function HottestNames({ ctx, save, rows }: { ctx: SimContext; save: PlaySave; rows: number }) {
  const now = absWeek(save.date);
  const list = useMemo(() => Object.values(ctx.db.actors)
    .filter((a) => isWorking(ctx.cfg, a, save.date.year))
    .map((a) => ({ a, draw: Math.round(personStatsAt(ctx.cfg, a, save.date, ctx.statChanges).stats.draw ?? 0) }))
    .sort((x, y) => y.draw - x.draw).slice(0, rows), [ctx, save.date, save.statChanges, rows]);
  return (
    <>
      <h3 className="h-kicker" style={{ marginTop: 8 }}>Hottest names</h3>
      <table className="h-chart num"><tbody>
        {list.map(({ a, draw }) => {
          const b = bookingOf(save, a.id, now);
          return (
            <tr key={a.id}>
              <td className="t"><b><PersonLink id={a.id} /></b>, {save.date.year - a.birthYear}</td>
              <td>{draw}</td>
              <td className="t" style={{ color: b ? 'var(--accent)' : 'var(--good)', fontSize: 12 }}>
                {b ? `${b.studioId === save.studioId ? 'Yours' : studioShort(ctx, b.studioId)}: ‘${b.title}’` : 'Free'}
              </td>
            </tr>
          );
        })}
      </tbody></table>
    </>
  );
}

// ─── The slate board ────────────────────────────────────────────────────────

const LANES: { label: string; stages: string[] }[] = [
  { label: 'Prep & shooting', stages: ['pre-production', 'shooting'] },
  { label: 'Post & campaign', stages: ['post-production', 'ready', 'campaign'] },
  { label: 'In theaters', stages: ['in release'] },
];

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

function SlateBoard({ ctx, save, skin }: { ctx: SimContext; save: PlaySave; skin: EraSkin }) {
  const g = useGame();
  const tilt = (s: string) => ((s.length * 7) % 5) - 2;
  const now = absWeek(save.date);
  const studio = ctx.db.studios[save.studioId];
  const used = filmsInProgress(save.slate);
  const cap = filmCap(ctx, studio);
  const submissions = submissionsSetting(ctx, save);
  const open = (o: PitchOffer & { director?: { id: string } }) => { g.setDraft({ offer: o, directorId: o.director?.id, cast: [], suggested: undefined, beatIds: [], budgetRatio: 1, marketing: undefined, release: undefined }); g.setPhase('pitch'); g.setView({ kind: 'greenlight' }); };
  return (
    <section className="h-cork">
      <h2>{skin.panels.slate.label}<span style={{ fontSize: 14 }}>{used} of {cap} production slots · {developmentUsed(save)} of {developmentCap(ctx, studio)} scripts held or being written</span></h2>
      <div className="h-lanes">
        <div>
          <span className="h-lbl">Development</span>
          <button className="h-card add" onClick={() => { g.setPhase('pitch'); g.setView({ kind: 'greenlight' }); }}>
            <div className="tt">{used >= cap ? 'Scripts on the desk' : '+ Greenlight a film'}</div>
            <div className="n">{submissions === 'off' ? 'Submissions are off: commission what you want' : `${save.desk.offers.length} scripts on the desk`}{used >= cap ? ' · every slot is full' : ''}</div>
          </button>
          <button className="h-card add" onClick={() => g.setView({ kind: 'commission' })}>
            <div className="tt">+ Commission a script</div>
            <div className="n">Pick the genre and size; it arrives in a couple of months</div>
          </button>
          {(save.commissions ?? []).map((c) => (
            <div key={c.id} className="h-card held writing" style={{ transform: `rotate(${tilt(c.id + c.genre)}deg)` }}>
              <div className="tt">Being written</div>
              <div className="g">{ctx.db.genres[c.genre]?.name} · {c.scope}{c.director ? ` · for ${personName(ctx.db.directors[c.director.id]!)}` : ''}</div>
              <div className="n">Due in about {Math.max(1, c.due - now)} week{c.due - now === 1 ? '' : 's'} · {money(c.fee)} paid</div>
            </div>
          ))}
          {save.development.map((h) => (
            <button key={h.pitch.script.id} className="h-card held" style={{ transform: `rotate(${tilt(h.pitch.script.title)}deg)` }} onClick={() => open(h)}>
              <span className="grade">{h.pitch.coverage}</span>
              <div className="tt">{h.pitch.script.title}</div>
              <div className="g">{ctx.db.genres[h.pitch.script.genre]?.name} · in development</div>
              <div className="n">{h.commissioned ? 'Commissioned' : 'Bought'} {dateLabel(h.bought)} · needs {money(h.budgetNeeded)}{h.director ? ` · for ${personName(ctx.db.directors[h.director.id]!)}` : ''}</div>
            </button>
          ))}
          {save.desk.offers.slice(0, Math.max(0, 2 - save.development.length)).map((o) => (
            <button key={o.pitch.script.id} className="h-card new" style={{ transform: `rotate(${tilt(o.pitch.script.title)}deg)` }} onClick={() => open(o)}>
              <span className="grade">{o.pitch.coverage}</span>
              <div className="tt">{o.pitch.script.title}</div>
              <div className="g">{ctx.db.genres[o.pitch.script.genre]?.name}</div>
              <div className="n">{money(o.price)} · needs {money(o.budgetNeeded)}</div>
            </button>
          ))}
        </div>
        {LANES.map((lane) => {
          const films = save.slate.filter((p) => lane.stages.includes(stageOf(ctx, p, save.date)));
          return (
            <div key={lane.label}>
              <span className="h-lbl">{lane.label}</span>
              {films.map((p) => {
                const hot = absWeek(p.release) - now >= 0 && absWeek(p.release) - now <= 2;
                const stage = stageOf(ctx, p, save.date);
                return (
                  <button key={p.id} className={`h-card ${hot ? 'hot' : ''}`} style={{ transform: `rotate(${tilt(p.pitch.script.title)}deg)` }}
                    onClick={() => (p.result ? g.setView({ kind: 'event', productionId: p.id }) : hypeEnabled(ctx) && g.setView({ kind: 'campaign', productionId: p.id }))} title={p.result ? 'Replay the opening weekend' : 'Hype, trailer, press tour, spend and date'}>
                    <span className="grade">{p.pitch.coverage}</span>
                    <div className="tt">{p.pitch.script.title}</div>
                    <div className="g">{ctx.db.genres[p.pitch.script.genre]?.name} · {STAGE_LABEL[stage]}</div>
                    <div className="n">{cardNote(ctx, save, p)}{!p.result && hypeEnabled(ctx) ? ` · hype ${hypeMeter(ctx, save, p)}` : ''}</div>
                    {openIncidents(save, p).length > 0 && <div className="h-alert">Decision needed: see the in-tray</div>}
                    {p.result ? <div className="prog"><i style={{ width: `${stageProgress(ctx, p, save.date) * 100}%` }} /></div> : <ScheduleStrip p={p} now={now} />}
                  </button>
                );
              })}
              {!films.length && <div className="h-card" style={{ opacity: .75, cursor: 'default', transform: 'rotate(1deg)' }}><div className="n">Nothing here</div></div>}
            </div>
          );
        })}
      </div>
      {save.films.length > 0 && (
        <div style={{ marginTop: 6 }}>
          <span className="h-lbl">Released</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {[...save.films].reverse().slice(0, 6).map((f) => (
              <button key={f.id ?? f.title} className="h-stamp" style={{ color: f.profit >= 0 ? '#1d3f8a' : 'var(--accent)', background: '#fbf8ef' }}
                onClick={() => f.id && g.setView({ kind: 'results', filmId: f.id })} disabled={!f.id}>
                {f.title} · {money(f.profit)}
              </button>
            ))}
            <button className="h-stamp" onClick={() => g.setView({ kind: 'records', tab: 'ours' })}>All {save.films.length} films →</button>
          </div>
        </div>
      )}
    </section>
  );
}

// ─── The in-tray ────────────────────────────────────────────────────────────

const MEMO_CLASS: Record<string, string> = { agent: 'agent', opening: 'wire', results: 'slip', money: 'slip', board: 'board', welcome: 'board' };
const MEMO_FROM: Record<string, string> = {
  welcome: 'The chairman', scripts: 'Story department', production: 'Head of production', campaign: 'Marketing',
  opening: 'Distribution', results: 'Accounting', money: 'Accounting', board: 'Chairman of the board',
};
/** Who signs a memo: a named member of staff from the pack (headlines.staff.<kind>), steady per memo. */
const senderOf = (ctx: SimContext, i: InboxItem) => {
  if (i.kind === 'agent') return agentMemoSender(ctx, i) ?? 'An agent';
  const staff = ctx.db.lists[`headlines.staff.${i.kind}`] ?? [];
  return staff.length ? staff[(i.id * 7 + i.kind.length) % staff.length]! : MEMO_FROM[i.kind];
};

function InTray({ ctx, save, skin }: { ctx: SimContext; save: PlaySave; skin: EraSkin }) {
  const g = useGame();
  const items = [...save.inbox].reverse().slice(0, 12);
  const now = absWeek(save.date);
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
  return (
    <section className="h-tray">
      <h2>{skin.panels.inbox.label} <b>{save.inbox.filter((i) => now - absWeek(i.date) <= 1).length}</b></h2>
      {items.map((i) => (
        <div key={i.id} className={`h-memo ${MEMO_CLASS[i.kind] ?? ''} ${now - absWeek(i.date) > 3 ? 'old' : ''}`}>
          <div className="subj">{i.title}</div>
          <div className="from">{senderOf(ctx, i)} · {dateLabel(i.date)}</div>
          <p>{i.body}</p>
          {action(i) && <div className="h-stamps">{action(i)}</div>}
        </div>
      ))}
      {!items.length && <p className="h-empty" style={{ color: '#c9cdd2' }}>Nothing in the tray.</p>}
      <p className="sub" style={{ color: '#8d929b', margin: 0 }}>{ctx.db.studios[save.studioId]?.name}</p>
    </section>
  );
}

// ─── The wire ───────────────────────────────────────────────────────────────

function Wire() {
  const g = useGame();
  const skin = useSkin();
  const items = useMemo(() => {
    const now = g.save ? absWeek(g.save.date) : 0;
    return g.world.chronicle.weekly.filter((e) => e.kind === 'headline' && now - absWeek(e.date) < 4).reverse().slice(0, 14).map((e) => e.text);
  }, [g.world, g.save]);
  if (!items.length || !skin) return null;
  return (
    <div className="h-wire" aria-label="News wire">
      <b>{skin.panels.ticker.label}</b>
      <div><span className="run">{items.map((t, i) => <span key={i}>{t}</span>)}</span></div>
    </div>
  );
}
