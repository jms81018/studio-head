import { useEffect, useState } from 'react';
import { explainResult } from '../../../engine';
import { Poster } from '../components/bits';
import { Portrait } from '../components/Portrait';
import { dateLabel, money, personName, shortId } from '../game/format';
import { ctxOf, useGame } from '../game/store';

const STAT_NAME: Record<string, string> = { consistency: 'consistency', professionalism: 'professionalism', ego: 'ego', leakRisk: 'leak risk' };

/** Release night and the weeks after: the box office run plays out, reviews land, then the verdict. */
export function Premiere() {
  const g = useGame();
  const ctx = ctxOf(g);
  const r = g.result;
  const weekly = r?.boxOffice.weekly ?? [];
  const shown = Math.min(weekly.length, 14);
  // tick: 0..shown weeks of box office, then reviews, then the verdict.
  const [tick, setTick] = useState(0);
  const total = shown + (r?.reviews.length ?? 0) + 2;
  useEffect(() => {
    if (tick >= total) return;
    const t = setTimeout(() => setTick((x) => x + 1), tick < shown ? 260 : 380);
    return () => clearTimeout(t);
  }, [tick, total, shown]);
  const p = g.premiere;
  if (!ctx || !r || !g.save || !g.before || !p) return null;

  const skip = () => setTick(total);
  const weeksIn = Math.min(tick, shown);
  const domesticSoFar = tick >= total ? r.boxOffice.domestic : weekly.slice(0, weeksIn).reduce((s, x) => s + x, 0);
  const maxWeek = Math.max(...weekly.slice(0, shown), 1);
  const reviewsIn = Math.max(0, Math.min(r.reviews.length, tick - shown));
  const done = tick >= total;
  const film = { release: p.release, genre: p.pitch.script.genre };
  const genre = ctx.db.genres[film.genre]!;
  const studio = ctx.db.studios[g.save.studioId]!;
  const leads = p.cast.filter((c) => c.role === 'lead' || c.role === 'voice').map((c) => ctx.db.actors[c.personId]!).filter(Boolean);
  const profitable = r.profit >= 0;
  const videoSaved = r.revenueSplit.theatrical < r.costs.total && profitable;

  return (
    <div className="premiere" onClick={!done ? skip : undefined}>
      <div className="prem-head">
        <Poster title={r.title} genre={genre} names={leads.map((a) => personName(a).toUpperCase())} studio={studio.shortName} size={1.25} />
        <div className="prem-main">
          <div className="kicker">Opened {dateLabel(film.release)}</div>
          <h1 className="prem-title">{r.title}</h1>
          <div className="prem-figures">
            <div><div className="sub">Opening weekend</div><div className="big-num">{money(r.boxOffice.openingWeekend)}</div></div>
            <div><div className="sub">Domestic so far</div><div className="big-num">{money(domesticSoFar)}</div></div>
            <div><div className="sub">Week</div><div className="big-num">{done ? 'Final' : weeksIn}</div></div>
          </div>
          <div className="bo-chart">
            {weekly.slice(0, shown).map((w, i) => (
              <div key={i} className="bo-col"><div className="bo-bar" style={{ height: i < weeksIn ? `${(w / maxWeek) * 100}%` : 0 }} /><div className="bo-wk">{i + 1}</div></div>
            ))}
          </div>
          {!done && <div className="sub">Click to skip ahead</div>}
        </div>
      </div>

      {reviewsIn > 0 && (
        <div className="reviews">
          {r.reviews.slice(0, reviewsIn).map((rv) => (
            <div key={rv.criticId} className={`review ${rv.score >= 70 ? 'good' : rv.score < 45 ? 'bad' : ''}`}>
              <div className="rv-score">{rv.score}</div>
              <div><div className="rv-quote">"{rv.quote}"</div><div className="sub">{rv.name}, {rv.outlet}</div></div>
            </div>
          ))}
        </div>
      )}

      {done && (
        <div className="results">
          <div className="verdict-row">
            <div className={`verdict ${profitable ? 'good' : 'bad'}`}>{r.verdict}</div>
            <ul className="why">
              {explainResult(ctx, r).map((x) => <li key={x.text} className={x.tone}>{x.text}</li>)}
            </ul>
          </div>
          <div className="res-grid">
            <div className="panel">
              <h2>Reception</h2>
              <div className="scores">
                <div><div className="sub">Critics</div><div className="big-num">{r.criticScore}</div></div>
                <div><div className="sub">Audiences</div><div className="big-num">{r.audienceScore}</div></div>
                <div><div className="sub">Legacy</div><div className="big-num">{r.legacy}</div></div>
              </div>
              <div className="sub">Legs {r.boxOffice.legs.toFixed(1)}× the opening weekend{r.boxOffice.legs < 2.5 ? ': word of mouth killed it.' : r.boxOffice.legs > 4 ? ': word of mouth carried it.' : '.'}</div>
            </div>
            <div className="panel">
              <h2>Box office</h2>
              <table className="kv"><tbody>
                <tr><td>Domestic</td><td>{money(r.boxOffice.domestic)}</td></tr>
                <tr><td>International</td><td>{money(r.boxOffice.international)}</td></tr>
                <tr><td><b>Worldwide</b></td><td><b>{money(r.worldwide)}</b></td></tr>
              </tbody></table>
            </div>
            <div className="panel">
              <h2>The studio's money</h2>
              <table className="kv"><tbody>
                <tr><td>Theatrical rentals</td><td>{money(r.revenueSplit.theatrical)}</td></tr>
                <tr><td>Home video and TV</td><td>{money(r.revenueSplit.ancillary)}</td></tr>
                <tr><td>Script</td><td>−{money(r.costs.script)}</td></tr>
                <tr><td>Production</td><td>−{money(r.costs.production)}</td></tr>
                <tr><td>Talent fees</td><td>−{money(r.costs.feesTotal)}</td></tr>
                <tr><td>Marketing</td><td>−{money(r.costs.marketing)}</td></tr>
                <tr className="total"><td>Profit</td><td className={profitable ? 'good' : 'bad'}>{money(r.profit)} ({r.roi.toFixed(2)}×)</td></tr>
              </tbody></table>
              {videoSaved && <div className="note">Home video and TV made the difference.</div>}
            </div>
            <div className="panel">
              <h2>Behind the scenes</h2>
              <ul className="notes">
                {r.quality.event === 'troubled' && <li className="bad">A troubled shoot: fights on set cost the film.</li>}
                {r.quality.event === 'magic' && <li className="good">Lightning in a bottle: everything clicked on set.</li>}
                {r.quality.performances.filter((p) => p.inspired).map((p) => <li key={p.personId} className="good">{personName(ctx.db.actors[p.personId]!)}'s against-type turn was inspired.</li>)}
                {r.quality.performances.filter((p) => p.againstType && !p.inspired).map((p) => <li key={p.personId} className="bad">{personName(ctx.db.actors[p.personId]!)} was miscast.</li>)}
                {r.beats.beats.map((b) => <li key={b.beatId} className={b.quality >= 1 ? 'good' : b.quality < 0 ? 'bad' : ''}>{b.name} {b.quality >= 1 ? 'landed' : b.quality < 0 ? 'fell flat' : 'did its job'}.</li>)}
                {r.statChanges.filter((c) => c.stat === 'draw').map((c) => (
                  <li key={c.personId + c.stat}><Portrait person={ctx.db.actors[c.personId]!} size={16} /> {personName(ctx.db.actors[c.personId]!)}'s draw {c.delta > 0 ? 'rose' : 'fell'} {Math.abs(c.delta)}.</li>
                ))}
                {[...new Set(r.discoveries.map((d) => d.personId))].map((id) => {
                  const p = ctx.db.actors[id] ?? ctx.db.directors[id];
                  const ds = r.discoveries.filter((d) => d.personId === id);
                  return <li key={id} className="learn">Learned about {p ? personName(p) : shortId(id)}: {ds.map((d) => `${STAT_NAME[d.stat] ?? d.stat} ${d.range.lo}–${d.range.hi}`).join(', ')}.</li>;
                })}
              </ul>
            </div>
          </div>
          <div className="next">
            <span className="sub">Rentals arrive {ctx.cfg.studioSim.theatricalPayoutWeeks} weeks after release, home video and TV after {ctx.cfg.studioSim.ancillaryPayoutWeeks}. Cash now {money(g.save.cash)}.</span>
            <button className="primary big" onClick={g.nextFilm}>Next film →</button>
          </div>
        </div>
      )}
    </div>
  );
}
