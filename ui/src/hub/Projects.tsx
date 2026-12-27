import { commissionLine, posterFor } from '../../../engine';
import { drawnMade, drawnScript, leadIds, posterOfScript, PosterThumb } from '../design/art';
import { useMemo, useState } from 'react';
import {
  absWeek, fromAbsWeek, scriptWorkCost, scriptWorkOn, scriptWorkProblem, weeksOfWork, setReport, holdQuote, runChoicesOn, developmentCap, developmentUsed, filmCap, filmsInProgress, hypeEnabled, hypeMeter, openIncidents, stageOf, trackingFor,
  bidProblems, openFilms, type BidLevel, type MadeFilm, type PitchOffer, type Production,
} from '../../../engine';
import { SortHead } from '../components/bits';
import { dateLabel, money } from '../game/format';
import { ctxOf, draftFor, useGame } from '../game/store';
import { cardNote, ScheduleStrip, STAGE_LABEL } from './Hub';
import { PersonLink } from './Talent';

/** Everything the studio is making, has made or might make, one row each. */
export function Projects() {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const save = g.save!;
  const studio = ctx.db.studios[save.studioId];
  const now = absWeek(save.date);
  const genre = (id: string) => ctx.db.genres[id]?.name ?? '';
  const making = [...save.slate].sort((a, b) => absWeek(a.release) - absWeek(b.release));
  const inTheaters = making.filter((p) => p.result);
  const active = making.filter((p) => !p.result);
  const open = (o: PitchOffer) => {
    g.setDraft(draftFor(ctx, save, o));
    g.setPhase('pitch');
    g.setView({ kind: 'greenlight' });
  };
  const lead = (p: Production) => p.cast.find((c) => c.role === 'lead' || c.role === 'voice')?.personId;
  const cost = (p: Production) => p.costs.script + p.costs.production + p.costs.fees + p.costs.marketing;
  return (
    <div className="h-sheet h-page">
      <div className="h-sheet-head">
        <h1>Projects</h1>
        <span className="sub">{filmsInProgress(save.slate)} of {filmCap(ctx, studio)} production slots · {developmentUsed(save)} of {developmentCap(ctx, studio)} scripts held or being written</span>
        <span className="h-actions">
          <button className="h-btn ghost" onClick={() => { g.setPhase('pitch'); g.setView({ kind: 'greenlight' }); }}>Greenlight a film</button>
          <button className="h-btn ghost" onClick={() => g.setView({ kind: 'commission' })}>Commission a script</button>
        </span>
      </div>

      <h3 className="h-kicker">In production</h3>
      {active.length ? (
        <table className="h-table num">
          <thead><tr><th>Film</th><th>Stage</th><th className="wide">Schedule</th><th>Opens</th><th>Director</th><th>Lead</th><th className="r">Cost</th><th className="r">Contingency</th><th className="r">Hype</th><th className="r">Tracking</th></tr></thead>
          <tbody>
            {active.map((p) => {
              const alerts = openIncidents(save, p).length;
              const c = p.contingency, set = setReport(ctx, save, p);
              return (
                <tr key={p.id} className="link" onClick={() => g.setView(alerts ? { kind: 'hub' } : { kind: 'campaign', productionId: p.id })} title={alerts ? 'Decide in the in-tray' : 'Open the campaign desk'}>
                  <td><PosterThumb db={ctx.db} poster={posterOfScript(ctx.db, p.pitch.script, leadIds(p.cast))} film={drawnScript(p.pitch.script, p.release.year, save.studioId, p.cast, p.directorId)} /><b>{p.pitch.script.title}</b><div className="sub">{genre(p.pitch.script.genre)} · script {p.pitch.coverage}</div>{alerts > 0 && <div className="h-alert">{alerts === 1 ? 'A decision is waiting' : `${alerts} decisions are waiting`} in the in-tray</div>}</td>
                  <td>{STAGE_LABEL[stageOf(ctx, p, save.date)]}</td>
                  <td className="wide"><ScheduleStrip p={p} now={now} /><div className="sub">{set ? <>Day {set.day} of {set.days}{set.behind > 0 && <b className="bad"> · {set.behind} days lost</b>} · the set is <b className={set.mood === 'poisonous' || set.mood === 'tense' ? 'bad' : set.mood === 'easy' ? 'good' : ''}>{set.mood}</b></> : cardNote(ctx, save, p)}</div></td>
                  <td>{dateLabel(p.release)}</td>
                  <td><PersonLink id={p.directorId} /></td>
                  <td>{lead(p) ? <PersonLink id={lead(p)!} /> : '—'}</td>
                  <td className="r">{money(cost(p))}</td>
                  <td className="r">{c ? (c.refunded !== undefined ? 'closed' : `${money(Math.max(0, c.held - c.used))} left`) : '—'}</td>
                  <td className="r">{hypeEnabled(ctx) ? hypeMeter(ctx, save, p) : '—'}</td>
                  <td className="r">{money(trackingFor(ctx, save, p).opening)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : <p className="h-empty">Nothing in production. Greenlight something.</p>}

      {inTheaters.length > 0 && (
        <>
          <h3 className="h-kicker">In theaters</h3>
          <table className="h-table num">
            <thead><tr><th>Film</th><th>Opened</th><th className="r">Opening</th><th>So far</th><th className="r">Critics</th><th className="r">Audiences</th><th className="r">Cost</th>{runChoicesOn(ctx) && <th>Hold screens</th>}</tr></thead>
            <tbody>{inTheaters.map((p) => { const hold = holdQuote(ctx, save, p, absWeek(save.date) + 1); return (
              <tr key={p.id} className="link" onClick={() => g.setView({ kind: 'event', productionId: p.id })} title="Replay the opening weekend">
                <td><PosterThumb db={ctx.db} poster={posterOfScript(ctx.db, p.pitch.script, leadIds(p.cast))} film={drawnScript(p.pitch.script, p.release.year, save.studioId, p.cast, p.directorId)} /><b>{p.pitch.script.title}</b><div className="sub">{genre(p.pitch.script.genre)}</div></td>
                <td>{dateLabel(p.release)}</td>
                <td className="r">{money(p.result!.boxOffice.weekly[0] ?? 0)}</td>
                <td>{cardNote(ctx, save, p)}</td>
                <td className="r">{p.result!.criticScore}</td><td className="r">{p.result!.audienceScore}</td>
                <td className="r">{money(cost(p))}</td>
                {runChoicesOn(ctx) && <td onClick={(e) => e.stopPropagation()}>{hold || p.holding ? <label title="Pay theaters each week to keep it playing. It pays only while audiences love it."><input type="checkbox" checked={!!p.holding} onChange={(e) => g.hold(p.id, e.target.checked)} aria-label={`Hold screens for ${p.pitch.script.title}`} /> {hold ? <>costs {money(hold.cost)}, brings in <b className={hold.income >= hold.cost ? 'good' : 'bad'}>{money(hold.income)}</b> next week</> : 'the run is ending'}</label> : <span className="sub">from week {ctx.cfg.run.hold.from}</span>}</td>}
              </tr>
            ); })}</tbody>
          </table>
        </>
      )}

      <h3 className="h-kicker">In development{scriptWorkOn(ctx) && <small>{save.development.length ? 'a rewrite lifts a weak script; reader’s notes tell you how good one really is' : 'buy a script to have it rewritten before you shoot it'}</small>}</h3>
      {(save.projects?.length ?? 0) + save.development.length + (save.commissions?.length ?? 0) + save.desk.offers.length > 0 ? (
        <table className="h-table num">
          <thead><tr><th>Script</th><th>Genre</th><th>Coverage</th><th>Status</th><th className="r">Price</th><th className="r">Needs</th></tr></thead>
          <tbody>
            {(save.commissions ?? []).map((c) => (
              <tr key={c.id}>
                <td><b>{c.title ?? 'Untitled'}</b><div className="sub">Being written. {commissionLine(ctx, save, c)}</div></td><td>{genre(c.genre)}</td><td>—</td>
                <td>Arrives {dateLabel(fromAbsWeek(c.due))}, {Math.max(1, c.due - now)} wk{c.director && <> · for <PersonLink id={c.director.id} /></>}</td>
                <td className="r">{money(c.fee)} paid</td><td className="r">{c.scope}</td>
              </tr>
            ))}
            {save.development.map((h) => (
              <tr key={h.pitch.script.id} className="link" onClick={() => open(h)}>
                <td><b>{h.pitch.script.title}</b><div className="sub">{h.pitch.script.logline}</div></td>
                <td>{genre(h.pitch.script.genre)}</td><td><b>{h.pitch.coverage}</b></td>
                <td>{h.commissioned ? 'Commissioned' : 'Bought'} {dateLabel(h.bought)}{h.director && <> · for <PersonLink id={h.director.id} /></>}{h.announced !== undefined && <div className="sub">Announced; fans are arguing over the cast</div>}
                  {scriptWorkOn(ctx) && (h.work ? <div className="sub">{h.work.kind === 'notes' ? 'With a reader' : 'Being rewritten'}, back {dateLabel(fromAbsWeek(h.work.due))}</div>
                    : <div className="scriptwork">{(['notes', 'rewrite'] as const).map((k) => { const no = scriptWorkProblem(ctx, save, h, k); return (
                      <button key={k} className="h-btn small" disabled={!!no} title={no ?? (k === 'notes' ? 'A close read: a much better guide to how good this draft is' : 'A new draft. Weak scripts usually gain; strong ones usually lose')}
                        onClick={(e) => { e.stopPropagation(); g.scriptWork(h.pitch.script.id, k); }}>{k === 'notes' ? 'Reader’s notes' : 'Rewrite'} {money(scriptWorkCost(ctx, h, k))}, {weeksOfWork(ctx, k)} wk</button>); })}</div>)}</td>
                <td className="r">paid</td><td className="r">{money(h.budgetNeeded)}</td>
              </tr>
            ))}
            {(save.projects ?? []).map((p) => (
              <tr key={p.planId} className="link ownplan" onClick={() => open(p)}>
                <td><PosterThumb db={ctx.db} poster={posterOfScript(ctx.db, p.pitch.script)} film={drawnScript(p.pitch.script, save.date.year, save.studioId)} /><b>{p.pitch.script.title}</b><div className="sub">{p.pitch.script.logline}</div></td>
                <td>{genre(p.pitch.script.genre)}</td><td><b>{p.pitch.coverage}</b></td>
                <td>{p.paid ? 'Won from a rival' : 'Our own'}, planned for {dateLabel(p.release)} <button className="h-btn small" onClick={(e) => { e.stopPropagation(); g.pass(p.planId); }} title="Let this film go">Pass</button></td>
                <td className="r">{p.paid ? 'paid' : money(p.price)}</td><td className="r">{money(p.budgetNeeded)}</td>
              </tr>
            ))}
            {save.desk.offers.map((o) => (
              <tr key={o.pitch.script.id} className="link" onClick={() => open(o)}>
                <td><b>{o.pitch.script.title}</b><div className="sub">{o.pitch.script.logline}</div></td>
                <td>{genre(o.pitch.script.genre)}</td><td><b>{o.pitch.coverage}</b></td><td>On the desk</td>
                <td className="r">{money(o.price)}</td><td className="r">{money(o.budgetNeeded)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="h-empty">No scripts on the desk or in the drawer.</p>}

      <OpenToBids />

      <Released films={save.films} />
    </div>
  );
}

const OFFERS: [BidLevel, string, string][] = [['low', 'Low', 'A long shot'], ['ask', 'Asking', 'Likely'], ['high', 'Over', 'Almost certain']];

/** Rival films their studios would sell: offer now, hear next week. */
function OpenToBids() {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const save = g.save!;
  const films = useMemo(() => openFilms(ctx, save), [ctx.db, save]);
  if (!films.length) return null;
  const now = absWeek(save.date);
  return (<>
    <h3 className="h-kicker">Rival films open to bids</h3>
    <p className="sub">Offer now and hear next week. Win one and it joins our own pictures, with its people. Lose and it costs nothing.</p>
    <table className="h-table num bids">
      <thead><tr><th>Film</th><th>Studio</th><th>Genre</th><th>Coverage</th><th>Planned for</th><th>Closes</th><th className="r">Needs</th><th>Our offer</th></tr></thead>
      <tbody>
        {films.map(({ film, project, prices, until }) => {
          const bid = save.bids?.find((b) => b.planId === film.id);
          return (
            <tr key={film.id}>
              <td><PosterThumb db={ctx.db} poster={film.poster} film={drawnScript(project.pitch.script, save.date.year, film.studioId)} /><b>{film.title}</b><div className="sub">{project.pitch.script.logline}</div></td>
              <td>{ctx.db.studios[film.studioId]?.shortName}</td>
              <td>{ctx.db.genres[film.genre]?.name}</td><td><b>{project.pitch.coverage}</b></td>
              <td>{dateLabel(project.release)}</td><td>{until - now} wk</td>
              <td className="r">{money(project.budgetNeeded)}</td>
              <td className="offers">{OFFERS.map(([level, label, odds]) => {
                const why = bidProblems(ctx, save, film.id, level);
                const on = bid?.level === level;
                return <button key={level} className={`h-btn small${on ? ' on' : ''}`} aria-pressed={on} disabled={why.length > 0} title={on ? 'Take the offer back' : why[0] ?? `${odds}. Paid only if they accept.`}
                  onClick={() => g.bid(film.id, on ? undefined : level)}>{label} {money(prices[level])}</button>;
              })}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </>);
}

const VALUE: Record<string, (f: MadeFilm) => number> = {
  opened: (f) => absWeek(f.release), cost: (f) => f.cost, opening: (f) => f.openingWeekend, worldwide: (f) => f.worldwide,
  profit: (f) => f.profit, critics: (f) => f.criticScore, audiences: (f) => f.audienceScore,
};

function Released({ films }: { films: MadeFilm[] }) {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const [sort, setSort] = useState('opened');
  const rows = [...films].sort((a, b) => VALUE[sort]!(b) - VALUE[sort]!(a));
  const total = films.reduce((t, f) => t + f.profit, 0);
  const head = (id: string, label: string) => <SortHead id={id} label={label} sort={sort} onSort={setSort} className={id === 'opened' ? '' : 'r'} />;
  return (
    <>
      <h3 className="h-kicker">Released{films.length > 0 && <> · {films.length} film{films.length === 1 ? '' : 's'}, <span className={total >= 0 ? 'good' : 'bad'}>{money(total)}</span> in all</>}</h3>
      {rows.length ? (
        <table className="h-table num">
          <thead><tr><th>Film</th>{head('opened', 'Opened')}<th>Rated</th><th>Director</th>{head('cost', 'Cost')}{head('opening', 'Opening')}{head('worldwide', 'Worldwide')}{head('profit', 'Profit')}{head('critics', 'Critics')}{head('audiences', 'Audiences')}</tr></thead>
          <tbody>{rows.map((f, i) => (
            <tr key={f.id ?? `${f.title}-${i}`} className={f.id ? 'link' : ''} onClick={() => f.id && g.setView({ kind: 'results', filmId: f.id })}>
              <td><PosterThumb db={ctx.db} poster={posterFor(ctx.db, f)} film={drawnMade(f, g.save!.studioId)} /><b>{f.title}</b><div className="sub">{ctx.db.genres[f.genre]?.name} · {f.verdict}</div></td>
              <td>{dateLabel(f.release)}</td><td>{f.rating ?? '—'}</td><td><PersonLink id={f.directorId} /></td>
              <td className="r">{money(f.cost)}</td><td className="r">{money(f.openingWeekend)}</td><td className="r">{money(f.worldwide)}</td>
              <td className={`r ${f.profit >= 0 ? 'good' : 'bad'}`}>{money(f.profit)}</td><td className="r">{f.criticScore}</td><td className="r">{f.audienceScore}</td>
            </tr>
          ))}</tbody>
        </table>
      ) : <p className="h-empty">Nothing released yet.</p>}
    </>
  );
}
