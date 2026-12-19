import { useEffect, useMemo, useState } from 'react';
import { crowdReaction, feudRecord, heatZone, personStatsAt, playContext, rivalFor, trackingFor, type PlaySave } from '../../../engine';
import { dateLabel, money, personName } from '../game/format';
import { ctxOf, gameOf, useGame } from '../game/store';
import { FilmPoster, RecordPoster } from '../design/art';
import { useSkin } from '../design/theme';

/**
 * Opening weekend as a main event: the pay-per-view layer. Colours and fonts come from the
 * active era skin's event block. The crowd meter shows how the opening did against tracking.
 */
export function OpeningEvent({ productionId }: { productionId: string }) {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const game = gameOf(g)!;
  const skin = useSkin();
  const p = game.play.slate.find((x) => x.id === productionId);
  const r = p?.result;

  // Tracking as it stood before release: leave out the stat changes this film itself caused.
  const view = useMemo(() => {
    if (!p || !r) return null;
    const own = new Set(r.statChanges.map((c) => JSON.stringify(c)));
    const beforePlay: PlaySave = { ...game.play, statChanges: game.play.statChanges.filter((c) => !own.has(JSON.stringify(c))) };
    const beforeCtx = playContext(g.base!, beforePlay);
    const tracking = trackingFor(beforeCtx, beforePlay, p);
    const rival = rivalFor(ctx, game.play, p);
    const feud = rival && rival.film.studioId !== game.play.studioId ? feudRecord(ctx, game, game.play.studioId, rival.film.studioId) : undefined;
    return { tracking, rival, feud, crowd: crowdReaction(ctx, r.boxOffice.openingWeekend, tracking.opening) };
  }, [p, r, ctx, game, g.base]);

  // 0 = card, 1..20 = meter filling, then figures, verdict, reviews.
  const [tick, setTick] = useState(0);
  const lit = view ? Math.round(view.crowd / 5) : 0;
  const end = lit + 4;
  useEffect(() => {
    if (tick >= end) return;
    const t = setTimeout(() => setTick((x) => x + 1), tick === 0 ? 700 : tick <= lit ? 70 : 500);
    return () => clearTimeout(t);
  }, [tick, end, lit]);

  if (!p || !r || !view || !skin) return null;
  const done = tick >= end;
  const studio = ctx.db.studios[game.play.studioId]!;
  const e = skin.event;
  const leads = p.cast.filter((c) => c.role === 'lead' || c.role === 'voice').map((c) => ctx.db.actors[c.personId]!).filter(Boolean);
  const rv = view.rival;
  const rLeadId = rv?.film.credits.find((c) => c.role === 'lead')?.personId;
  const rLead = rLeadId ? ctx.db.actors[rLeadId] : undefined;
  const lead = leads[0];
  const draw = (a: typeof lead) => (a ? Math.round(personStatsAt(ctx.cfg, a, p.release, ctx.statChanges).stats.draw!) : '—');
  const opening = r.boxOffice.openingWeekend;
  const won = rv ? opening >= rv.film.opening : true;
  const zone = skin.heatZones[heatZone(view.crowd)]!;
  const stampText = rv ? (won ? `${studio.shortName} takes the weekend` : `${rv.film.title} wins the weekend`) : opening >= view.tracking.opening ? 'Beat the tracking' : 'Under the tracking';
  const stampColor = won && opening >= view.tracking.opening * 0.85 ? '#5dffc8' : 'var(--ev-glow)';
  const finished = game.play.films.find((f) => f.id === p.id);
  const close = () => g.setView({ kind: 'hub' });

  return (
    <div className={`ev ${e.grid ? 'grid' : ''} ${e.scanlines ? 'scan' : ''}`} onClick={!done ? () => setTick(end) : undefined} role="dialog" aria-label={`${e.title}: ${p.pitch.script.title}`}>
      <div className="ev-in">
        <div className="ev-top"><span className="live">Live</span><span>{e.title} · {dateLabel(p.release)}</span><span>{skin.trade.name}</span></div>
        <h1 className="ev-title">{e.title}</h1>
        <div className="ev-card">
          <div className="ev-fighter" style={{ ['--side' as string]: 'var(--ev-home)' }}>
            <FilmPoster title={p.pitch.script.title} genreId={p.pitch.script.genre} year={p.release.year} studio={studio.name} cast={leads} director={ctx.db.directors[p.directorId]} />
            <div className="nm">{p.pitch.script.title}</div>
            <div className="stu">{studio.name}</div>
          </div>
          <div className="ev-mid">
            <div className="ev-vs">{rv ? 'VS' : 'LIVE'}</div>
            <div className="ev-tale">
              <div><b>{lead ? personName(lead) : '—'}</b><span>Star</span><b>{rLead ? personName(rLead) : rv ? 'Unknowns' : '—'}</b></div>
              <div><b>{draw(lead)}</b><span>Draw</span><b>{rv ? draw(rLead) : '—'}</b></div>
              <div><b>{money(p.budget + p.costs.fees)}</b><span>Budget</span><b>{rv ? money(rv.film.budget) : '—'}</b></div>
              <div><b>{money(view.tracking.opening)}</b><span>Tracking</span><b>{rv ? money(rv.tracking) : '—'}</b></div>
              <div><b>{tick > lit ? money(opening) : '…'}</b><span>Opened</span><b>{rv ? (tick > lit ? money(rv.film.opening) : '…') : '—'}</b></div>
            </div>
          </div>
          <div className="ev-fighter" style={{ ['--side' as string]: 'var(--ev-away)' }}>
            {rv ? <RecordPoster film={rv.film} db={ctx.db} studio={ctx.db.studios[rv.film.studioId]?.name ?? 'Independent'} />
              : <div className="h-poster" style={{ display: 'grid', placeItems: 'center', background: '#000', color: 'var(--ev-glow2)', fontFamily: 'var(--ev-display)', fontSize: 22 }}>NO CHALLENGER</div>}
            <div className="nm">{rv?.film.title ?? 'Open weekend'}</div>
            <div className="stu">{rv ? ctx.db.studios[rv.film.studioId]?.name ?? 'Independent' : 'Nobody dated a film against you'}</div>
          </div>
        </div>

        <div className="ev-under">
          <div className="ev-meter">
            <h3>{e.meterLabel}: <b>{tick > lit ? zone.name : '…'}</b></h3>
            <div className="ev-vu" aria-label={`${e.meterLabel} ${view.crowd} of 100`}>
              {Array.from({ length: 20 }, (_, i) => {
                const c = skin.heatZones[Math.min(4, Math.floor(i / 4))]!.color;
                return <i key={i} className={i < Math.min(tick, lit) ? 'on' : ''} style={{ color: c }} />;
              })}
            </div>
            <div className="ev-vu-l">{skin.heatZones.map((z) => <span key={z.name}>{z.name}</span>)}</div>
            <div className="ev-figs">
              <div>Opening weekend<b>{tick > lit ? money(opening) : '—'}</b></div>
              <div>vs tracking<b>{tick > lit ? `${opening >= view.tracking.opening ? '+' : ''}${Math.round((opening / Math.max(1, view.tracking.opening) - 1) * 100)}%` : '—'}</b></div>
              <div>Critics<b>{tick > lit + 1 ? r.criticScore : '—'}</b></div>
              <div>Audiences<b>{tick > lit + 1 ? r.audienceScore : '—'}</b></div>
            </div>
          </div>
          {view.feud && view.feud.bouts.length > 0 ? (
            <div className="ev-feud">
              <h3>{e.feudLabel}</h3>
              <p>{studio.shortName} vs {ctx.db.studios[view.feud.rivalId]?.shortName}: <b>{view.feud.wins}–{view.feud.losses}</b> in head-to-head openings.</p>
              {view.feud.bouts.slice(0, 4).map((b) => (
                <div key={`${b.year}-${b.week}`} className="ev-bout"><em>{b.year}</em><span>{b.ours} vs {b.theirs}</span><span className={b.won ? 'w' : 'l'}>{b.won ? 'W' : 'L'}</span></div>
              ))}
            </div>
          ) : (
            <div className="ev-feud">
              <h3>Ringside</h3>
              {view.tracking.parts.slice(0, 5).map((x) => <div key={x.label} className="ev-bout"><em>{x.value > 0 ? '+' : ''}{x.value}</em><span>{x.label}</span><span /></div>)}
            </div>
          )}
        </div>

        {tick > lit + 2 && <div className="ev-winner"><span className="stamp" style={{ color: stampColor }}>{stampText}</span></div>}
        {tick > lit + 3 && (
          <div className="ev-reviews">
            {r.reviews.slice(0, 6).map((v) => (
              <div key={v.criticId} className={`ev-review ${v.score < 50 ? 'bad' : ''}`}><b>{v.score}</b>“{v.quote}” <span style={{ opacity: .7 }}>— {v.name}, {v.outlet}</span></div>
            ))}
          </div>
        )}
        {done ? (
          <div className="ev-actions">
            <button className="ev-btn" onClick={close}>Back to the office</button>
            {finished?.id && <button className="ev-btn alt" onClick={() => g.setView({ kind: 'results', filmId: finished.id! })}>Final results</button>}
          </div>
        ) : <p className="ev-skip">Click to skip ahead</p>}
        {done && !finished && <p className="ev-skip">The run plays out week by week on the chart. The books close after {ctx.cfg.pipeline.maxRunWeeks} weeks.</p>}
      </div>
    </div>
  );
}
