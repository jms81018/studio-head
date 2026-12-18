import { useMemo, useState } from 'react';
import {
  ACTOR_HIDDEN, ACTOR_STATS, buildHistoryIndex, defaultBalance, filmography, initialRange, personStatsAt, seedHistoryFromPacks,
  type Actor, type LoadResult,
} from '../../../engine';
import { Portrait } from '../components/Portrait';

/** Stand-in for a save's seed until saves exist (step 6). */
const DEV_SAVE_SEED = 'dev';

const money = (v: number) => (v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : `$${Math.round(v / 1e3)}K`);

/** Developer view of the merged database, with stats shown as of any year. */
export function DatabaseScreen({ res }: { res: LoadResult }) {
  const { db } = res;
  const [year, setYear] = useState(1985);
  const [selected, setSelected] = useState<string | null>(null);
  const history = useMemo(() => buildHistoryIndex(seedHistoryFromPacks(db, 3000)), [db]);
  const actors = Object.values(db.actors).sort((a, b) => a.name.last.localeCompare(b.name.last));
  const sel = selected ? db.actors[selected] : actors[0];

  return (
    <div className="db">
      <section className="panel">
        <div className="row">
          <h2>Actors</h2>
          <label className="year">
            Stats as of <b>{year}</b>
            <input type="range" min={1970} max={2030} value={year} onChange={(e) => setYear(Number(e.target.value))} />
          </label>
        </div>
        <table className="dense">
          <thead>
            <tr><th></th><th>Name</th><th>Age</th><th>Curve</th>{ACTOR_STATS.map((s) => <th key={s}>{s}</th>)}</tr>
          </thead>
          <tbody>
            {actors.map((a) => {
              const s = personStatsAt(defaultBalance, a, { year, week: 1 }).stats;
              return (
                <tr key={a.id} onClick={() => setSelected(a.id)} className={sel?.id === a.id ? 'sel' : ''}>
                  <td><Portrait person={a} size={22} /></td>
                  <td>{a.name.first} {a.name.last}</td>
                  <td>{year - a.birthYear}</td>
                  <td className="sub">{a.career.curve.replace('_', ' ')}</td>
                  {ACTOR_STATS.map((k) => <td key={k}><StatCell v={s[k]!} /></td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {sel && <ActorCard actor={sel} year={year} credits={filmography(history, sel.id)} res={res} />}

      <section className="panel">
        <h2>Studios</h2>
        <div className="studios">
          {Object.values(db.studios).map((s) => (
            <div key={s.id} className="studio" style={{ borderColor: s.colors.primary }}>
              <div className="studio-name" style={{ background: s.colors.primary, color: s.colors.secondary }}>{s.name}</div>
              <div className="sub">{s.tier.replace('_', '-')} · est. {s.founded} · {money(s.cash)} · prestige {s.prestige}</div>
              <p>{s.bio}</p>
              <div className="sub">Brand: {Object.entries(s.brand).map(([k, v]) => `${k} ${v}`).join(' · ')}</div>
            </div>
          ))}
        </div>
        <h2>Directors</h2>
        <table className="dense">
          <tbody>
            {Object.values(db.directors).map((d) => {
              const s = personStatsAt(defaultBalance, d, { year, week: 1 }).stats;
              return (
                <tr key={d.id}>
                  <td>{d.name.first} {d.name.last}</td>
                  <td className="sub">{d.bio}</td>
                  {Object.entries(s).map(([k, v]) => <td key={k} title={k}><StatCell v={v} /> <span className="sub">{k}</span></td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function ActorCard({ actor, year, credits, res }: { actor: Actor; year: number; credits: ReturnType<typeof filmography>; res: LoadResult }) {
  const origin = res.origins[actor.id];
  return (
    <section className="panel card">
      <div className="card-head">
        <Portrait person={actor} size={96} />
        <div>
          <div className="kicker">{actor.tags.join(' · ')}</div>
          <h1>{actor.name.first} {actor.name.last}</h1>
          <div className="sub">Born {actor.birthYear} · debut {actor.debutYear} · asks {`$${(actor.salary.base / 1e6).toFixed(2)}M`} (1985 $)</div>
          <p className="bio">{actor.bio}</p>
        </div>
      </div>
      <h3>Hidden (what a new studio head would know)</h3>
      <div className="hidden">
        {ACTOR_HIDDEN.map((k) => {
          const r = initialRange(defaultBalance, DEV_SAVE_SEED, actor.id, k, actor.hidden[k]);
          return <div key={k}><span className="sub">{k}</span> <b>{r.lo}–{r.hi}</b></div>;
        })}
      </div>
      <h3>Filmography</h3>
      {credits.length === 0 && <p className="sub">No credits before {year}.</p>}
      <ul className="films">
        {credits.map(({ film, roles }) => (
          <li key={film.id}>
            <b>{film.year}</b> {film.title} <span className="sub">({roles.map((r) => r.role).join(', ')}) · {film.rating} · {`$${((film.domestic + film.international) / 1e6).toFixed(0)}M`} · critics {film.criticScore}</span>
          </li>
        ))}
      </ul>
      {origin && origin.writers.length > 1 && <p className="sub">Modified by: {origin.writers.slice(1).join(', ')}</p>}
    </section>
  );
}

function StatCell({ v }: { v: number }) {
  const hue = v >= 80 ? 'hi' : v >= 60 ? 'mid' : v >= 40 ? 'lo' : 'vlo';
  return <span className={`stat ${hue}`}>{v}</span>;
}
