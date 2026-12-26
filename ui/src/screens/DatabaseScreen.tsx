import { useGame } from '../game/store';
import { logoUrl, StudioPlate } from '../design/art';
import { useMemo, useState } from 'react';
import { filmMinutes, minutesText } from '../../../engine';
import {
  genreSkills, execWorking, jobIn,
  ACTOR_HIDDEN, ACTOR_STATS, actorFee, contextFor, directorFee, buildHistoryIndex, defaultBalance, filmography, initialRange, personStatsAt, seedHistoryFromPacks,
  type Actor, type Director, type LoadResult, type Property,
} from '../../../engine';
import { Portrait } from '../components/Portrait';
import { GENRE_NOTE, GenreList } from '../components/bits';

/** Stand-in for a save's seed: the hidden-stat ranges a brand new studio head would see. */
const DEV_SAVE_SEED = 'dev';
/** How many sacred elements a property shows (the approved rule: only the top few). */
const TOP_SACRED = 3;

const money = (v: number) => (v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : `$${Math.round(v / 1e3)}K`);
const words = (s: string) => s.replace(/_/g, ' ');
const statName = (k: string) => k.replace(/([A-Z])/g, ' $1').toLowerCase();
const PERSONA: Record<string, string> = { allround: 'all-rounder', tabloid: 'tabloid favourite', tough: 'tough type', serious: 'serious actor' };
const personaOf = (tags: readonly string[]) => tags.map((t) => PERSONA[t] ?? words(t)).join(', ');
type Profile = { specialty?: string; signature?: string; reputation?: string };
const profileOf = (x: { ext?: unknown }): Profile | undefined => (x.ext as { profile?: Profile } | undefined)?.profile;

type View = 'actors' | 'directors' | 'executives' | 'studios' | 'source' | 'universes' | 'characters';
const VIEWS: [View, string][] = [
  ['actors', 'Actors'], ['directors', 'Directors'], ['executives', 'Producers and executives'], ['studios', 'Studios'],
  ['source', 'Source material'], ['universes', 'Universes'], ['characters', 'Characters'],
];

/** Browse view of the merged database, with stats shown as of any year. */
export function DatabaseScreen({ res }: { res: LoadResult }) {
  const playing = useGame((s) => s.save?.date.year);
  const { db } = res;
  const [view, setView] = useState<View>('actors');
  const [year, setYear] = useState(playing ?? res.universe?.rules?.startYear ?? 1985);
  const history = useMemo(() => buildHistoryIndex(seedHistoryFromPacks(db, 3000)), [db]);

  /** Display name for any id in the database. */
  const nameOf = (id: string): string => {
    const p = db.actors[id] ?? db.directors[id];
    if (p) return `${p.name.first} ${p.name.last}`;
    const rec = db.characters[id] ?? db.properties[id] ?? db.studios[id] ?? db.rights_holders[id] ?? db.franchises[id] ?? db.arcs[id] ?? db.films[id];
    if (rec) return 'title' in rec ? rec.title : rec.name;
    return id;
  };
  /** Who played each character, from the film history. */
  const portrayals = useMemo(() => {
    const m = new Map<string, { personId: string; filmId: string; year: number; title: string }[]>();
    for (const f of Object.values(db.films)) {
      for (const c of f.credits) {
        if (!c.characterId) continue;
        const list = m.get(c.characterId) ?? [];
        list.push({ personId: c.personId, filmId: f.id, year: f.year, title: f.title });
        m.set(c.characterId, list);
      }
    }
    for (const list of m.values()) list.sort((a, b) => a.year - b.year);
    return m;
  }, [db]);

  return (
    <div className="dbwrap">
      <div className="row dbbar">
        <nav className="subnav">
          {VIEWS.map(([v, label]) => <button key={v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>{label}</button>)}
        </nav>
        <label className="year">
          As of <b>{year}</b>
          <input type="range" min={1970} max={2030} value={year} onChange={(e) => setYear(Number(e.target.value))} />
        </label>
      </div>
      {view === 'actors' && <ActorsView res={res} year={year} history={history} />}
      {view === 'directors' && <DirectorsView res={res} year={year} history={history} />}
      {view === 'executives' && <ExecutivesView res={res} year={year} />}
      {view === 'studios' && <StudiosView res={res} year={year} />}
      {view === 'source' && <SourceView res={res} year={year} nameOf={nameOf} portrayals={portrayals} />}
      {view === 'universes' && <UniversesView res={res} nameOf={nameOf} />}
      {view === 'characters' && <CharactersView res={res} nameOf={nameOf} portrayals={portrayals} />}
    </div>
  );
}

type History = ReturnType<typeof buildHistoryIndex>;
type Portrayals = Map<string, { personId: string; filmId: string; year: number; title: string }[]>;

function ActorsView({ res, year, history }: { res: LoadResult; year: number; history: History }) {
  const { db } = res;
  const [selected, setSelected] = useState<string | null>(null);
  const [sort, setSort] = useState('draw');
  const [q, setQ] = useState('');
  const ctx = useMemo(() => contextFor(res, defaultBalance), [res]);
  const skill = (p: Actor) => genreSkills(ctx, 'actor', p, { year, week: 1 }).find((k) => k.genreId === sort)?.value ?? 0;
  const byGenre = !!db.genres[sort];
  // In a universe of real people, those still to arrive are a surprise.
  const rows = Object.values(db.actors).filter((a) => !res.universe?.rules || a.debutYear <= year)
    .map((a) => ({ a, s: personStatsAt(ctx.cfg, a, { year, week: 1 }).stats, g: byGenre ? skill(a) : 0 }))
    .filter(({ a }) => !q || `${a.name.first} ${a.name.last}`.toLowerCase().includes(q.toLowerCase()))
    .sort((x, y) => (byGenre ? y.g - x.g : sort === 'draw' ? (y.s.draw ?? 0) - (x.s.draw ?? 0) : x.a.name.last.localeCompare(y.a.name.last)));
  const sel = (selected && db.actors[selected]) || rows[0]?.a;
  return (
    <div className="db">
      <section className="panel">
        <div className="row">
          <h2>Actors <span className="sub">({rows.length})</span></h2>
          <div className="row tools">
            <input className="search" placeholder="Find a name" value={q} onChange={(e) => setQ(e.target.value)} />
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="draw">By draw</option><option value="name">By surname</option>
              {Object.values(db.genres).map((g) => <option key={g.id} value={g.id}>Best at {g.name.toLowerCase()}</option>)}
            </select>
          </div>
        </div>
        <div className="scroll">
          <table className="dense">
            <thead>
              <tr><th></th><th>Name</th><th>Age</th><th>Debut</th><th>Curve</th>{ACTOR_STATS.map((s) => <th key={s}>{s}</th>)}{byGenre && <th>{db.genres[sort]!.name}</th>}</tr>
            </thead>
            <tbody>
              {rows.map(({ a, s, g }) => (
                <tr key={a.id} onClick={() => setSelected(a.id)} className={`${sel?.id === a.id ? 'sel' : ''} ${a.debutYear > year ? 'future' : ''}`}>
                  <td><Portrait person={a} size={22} /></td>
                  <td>{a.name.first} {a.name.last}{profileOf(a) && <span className="star" title="Hand-written profile"> ✦</span>}</td>
                  <td>{year - a.birthYear}</td>
                  <td className="sub">{a.debutYear}</td>
                  <td className="sub">{words(a.career.curve)}</td>
                  {ACTOR_STATS.map((k) => <td key={k}><StatCell v={s[k]!} /></td>)}{byGenre && <td><StatCell v={g} /></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {sel && <PersonCard person={sel} kind="actor" res={res} credits={filmography(history, sel.id)} year={year} />}
    </div>
  );
}

function DirectorsView({ res, year, history }: { res: LoadResult; year: number; history: History }) {
  const { db } = res;
  const [selected, setSelected] = useState<string | null>(null);
  const ctx = useMemo(() => contextFor(res, defaultBalance), [res]);
  const rows = Object.values(db.directors).filter((d) => !res.universe?.rules || d.debutYear <= year).sort((a, b) => a.name.last.localeCompare(b.name.last));
  const sel = (selected && db.directors[selected]) || rows[0];
  return (
    <div className="db">
      <section className="panel">
        <h2>Directors <span className="sub">({rows.length})</span></h2>
        <div className="scroll">
          <table className="dense">
            <thead><tr><th>Name</th><th>Age</th><th>Specialty</th><th>vision</th><th>craft</th><th>actors</th><th>commercial</th></tr></thead>
            <tbody>
              {rows.map((d) => {
                const s = personStatsAt(ctx.cfg, d, { year, week: 1 }).stats;
                return (
                  <tr key={d.id} onClick={() => setSelected(d.id)} className={`${sel?.id === d.id ? 'sel' : ''} ${d.debutYear > year ? 'future' : ''}`}>
                    <td>{d.name.first} {d.name.last}</td>
                    <td>{year - d.birthYear}</td>
                    <td className="sub">{profileOf(d)?.specialty ?? personaOf(d.tags)}</td>
                    <td><StatCell v={s.vision!} /></td><td><StatCell v={s.craft!} /></td>
                    <td><StatCell v={s.actorDirection!} /></td><td><StatCell v={s.commercial!} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      {sel && <PersonCard person={sel} kind="director" res={res} credits={filmography(history, sel.id)} year={year} />}
    </div>
  );
}

function ExecutivesView({ res, year }: { res: LoadResult; year: number }) {
  const { db } = res;
  const [selected, setSelected] = useState<string | null>(null);
  const rows = Object.values(db.executives).filter((x) => !res.universe?.rules || x.debutYear <= year).sort((a, b) => a.name.last.localeCompare(b.name.last));
  const sel = (selected && db.executives[selected]) || rows[0];
  const films = useMemo(() => Object.values(db.films).filter((f) => sel && f.producers?.includes(sel.id)).sort((a, b) => b.year - a.year), [db, sel]);
  if (!sel) return <section className="panel"><p>This universe has no producers or executives yet. Add some in the Database editor.</p></section>;
  return (
    <div className="db">
      <section className="panel">
        <h2>Producers and executives <span className="sub">({rows.length})</span></h2>
        <div className="scroll"><table className="dense">
          <thead><tr><th>Name</th><th>Age</th><th>Does</th><th>In {year}</th><th>Known for</th></tr></thead>
          <tbody>{rows.map((x) => { const j = jobIn(x, year); return (
            <tr key={x.id} onClick={() => setSelected(x.id)} className={`${sel.id === x.id ? 'sel' : ''} ${execWorking(x, year) ? '' : 'future'}`}>
              <td>{x.name.first} {x.name.last}</td><td>{year - x.birthYear}</td><td className="sub">{x.roles.join(', ')}</td>
              <td className="sub">{!execWorking(x, year) ? (x.debutYear > year ? `from ${x.debutYear}` : 'retired') : j ? `${j.title}, ${db.studios[j.studioId]?.shortName}` : 'independent'}</td>
              <td className="sub">{Object.keys(x.genres).map((g) => db.genres[g]?.name).join(', ')}</td></tr>); })}</tbody>
        </table></div>
      </section>
      <section className="panel card">
        <div className="card-head"><Portrait person={sel} size={96} /><div>
          <div className="kicker">{sel.roles.join(' and ')}</div><h1>{sel.name.first} {sel.name.last}</h1>
          <div className="sub">Born {sel.birthYear} · in the business {sel.debutYear}–{sel.retireYear ?? ''} · {sel.nationality}</div><p className="bio">{sel.bio}</p></div></div>
        {sel.jobs.length > 0 && <><h3>Jobs</h3><table className="dense"><tbody>{sel.jobs.map((j, i) => <tr key={i}><td>{j.from}–{j.to ?? ''}</td><td>{j.title}</td><td>{db.studios[j.studioId]?.name}</td></tr>)}</tbody></table></>}
        {films.length > 0 && <><h3>Produced <span className="sub">({films.length})</span></h3><div className="scroll"><table className="dense"><tbody>{films.slice(0, 40).map((f) => <tr key={f.id}><td>{f.year}</td><td>{f.title}</td><td className="sub">{db.studios[f.studioId]?.shortName}</td><td>{money(f.gross.domestic + f.gross.international)}</td></tr>)}</tbody></table></div></>}
      </section>
    </div>
  );
}

function PersonCard({ person, kind, res, credits, year }: {
  person: Actor | Director; kind: 'actor' | 'director'; res: LoadResult; credits: ReturnType<typeof filmography>; year: number;
}) {
  const origin = res.origins[person.id];
  const profile = profileOf(person);
  const ctx = useMemo(() => contextFor(res, defaultBalance), [res]);
  // What they'd ask that year, not the fee at their peak that the pack stores.
  const date = { year, week: 1 };
  const fee = kind === 'actor' ? actorFee(ctx, person as Actor, 'lead', date) : directorFee(ctx, person as Director, date);
  const skills = genreSkills(ctx, kind, person, { year, week: 1 });
  const past = credits.filter(({ film }) => film.year <= year);
  return (
    <section className="panel card">
      <div className="card-head">
        {kind === 'actor' && <Portrait person={person as Actor} size={96} />}
        <div>
          <div className="kicker">{profile?.specialty ?? personaOf(person.tags)}</div>
          <h1>{person.name.first} {person.name.last}</h1>
          <div className="sub">Born {person.birthYear} · debut {person.debutYear} · {person.nationality} · {person.debutYear > year ? `not working yet in ${year}` : `asks ${money(fee)} in ${year}`}</div>
          <p className="bio">{person.bio}</p>
        </div>
      </div>
      {profile && (
        <dl className="profile">
          {profile.signature && <><dt>Signature</dt><dd>{profile.signature}</dd></>}
          {profile.reputation && <><dt>Reputation</dt><dd>{profile.reputation}</dd></>}
        </dl>
      )}
      <h3>Genre fit <span className="sub">in {year}</span></h3>
      <p className="sub">{GENRE_NOTE[kind]}</p>
      <GenreList skills={skills} />
      {kind === 'actor' && (
        <>
          <h3>Hidden (what a new studio head would know)</h3>
          <div className="hidden">
            {ACTOR_HIDDEN.map((k) => {
              const r = initialRange(defaultBalance, DEV_SAVE_SEED, person.id, k, (person as Actor).hidden[k]);
              return <div key={k}><span className="sub">{statName(k)}</span> <b>{r.lo}–{r.hi}</b></div>;
            })}
          </div>
        </>
      )}
      <h3>Filmography <span className="sub">({past.length} by {year})</span></h3>
      {past.length === 0 && <p className="sub">No credits by {year}.</p>}
      <ul className="films scroll">
        {past.map(({ film, roles }) => (
          <li key={film.id}>
            <b>{film.year}</b> {film.title} <span className="sub">({roles.map((r) => words(r.role)).join(', ')}) · {film.rating}{((m) => (m ? ` · ${minutesText(m)}` : ''))(filmMinutes(ctx, film))} · {money(film.domestic + film.international)} · critics {film.criticScore}</span>
          </li>
        ))}
      </ul>
      {origin && origin.writers.length > 1 && <p className="sub">Modified by: {origin.writers.slice(1).join(', ')}</p>}
    </section>
  );
}

function StudiosView({ res, year }: { res: LoadResult; year: number }) {
  return (
    <section className="panel">
      <h2>Studios</h2>
      <div className="studios">
        {Object.values(res.db.studios).map((s) => {
          const p = profileOf(s);
          const specialties = Object.entries(s.genreSpecialties).sort((a, b) => b[1] - a[1]).map(([g]) => res.db.genres[g]?.name ?? g);
          return (
            <div key={s.id} className="studio" style={{ borderColor: s.colors.primary }}>
              <StudioPlate studio={s} date={{ year, week: 1 }} className="studio-name" />{logoUrl(s, { year, week: 1 }) && <b>{s.name}</b>}
              <div className="kicker">{p?.specialty}</div>
              <div className="sub">{words(s.tier)} · est. {s.founded} · {money(s.cash)} · prestige {s.prestige} · reach {s.distribution.domestic}/{s.distribution.international}</div>
              <p>{s.bio}</p>
              {p && (
                <dl className="profile">
                  {p.signature && <><dt>House style</dt><dd>{p.signature}</dd></>}
                  {p.reputation && <><dt>Reputation</dt><dd>{p.reputation}</dd></>}
                </dl>
              )}
              <div className="sub">Strong in: {specialties.join(', ') || '—'}</div>
              <div className="sub">Brand: {Object.entries(s.brand).map(([k, v]) => `${words(k)} ${v}`).join(' · ')}</div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Popularity in a year, interpolated between the years a property lists. */
function popularityIn(p: Property, year: number): number | undefined {
  const pts = Object.entries(p.popularity).map(([y, v]) => [Number(y), v] as const).sort((a, b) => a[0] - b[0]);
  if (!pts.length || year < pts[0]![0]) return undefined;
  for (let i = pts.length - 1; i >= 0; i--) {
    const [y0, v0] = pts[i]!;
    if (year >= y0) {
      const next = pts[i + 1];
      if (!next) return v0;
      return Math.round(v0 + ((next[1] - v0) * (year - y0)) / (next[0] - y0));
    }
  }
  return undefined;
}

function SourceView({ res, year, nameOf, portrayals }: { res: LoadResult; year: number; nameOf: (id: string) => string; portrayals: Portrayals }) {
  const { db } = res;
  const props = Object.values(db.properties).sort((a, b) => a.firstYear - b.firstYear);
  const [selected, setSelected] = useState<string | null>(null);
  const sel = (selected && db.properties[selected]) || props[0];
  const holder = sel ? db.rights_holders[sel.holderId] : undefined;
  const films = sel ? Object.values(db.films).filter((f) => f.propertyId === sel.id).sort((a, b) => a.year - b.year) : [];
  return (
    <div className="db">
      <section className="panel">
        <h2>Source material <span className="sub">({props.length})</span></h2>
        <p className="sub">Data only in version one: rights, fidelity and fan reaction arrive in version 1.1.</p>
        <table className="dense">
          <thead><tr><th>Property</th><th>Kind</th><th>Rights holder</th><th>Since</th><th>Popularity</th><th>Fans</th><th>Intensity</th><th>Awareness</th></tr></thead>
          <tbody>
            {props.map((p) => {
              const pop = popularityIn(p, year);
              return (
                <tr key={p.id} onClick={() => setSelected(p.id)} className={`${sel?.id === p.id ? 'sel' : ''} ${p.firstYear > year ? 'future' : ''}`}>
                  <td>{p.name}</td><td className="sub">{words(p.kind)}</td><td className="sub">{nameOf(p.holderId)}</td><td>{p.firstYear}</td>
                  <td>{pop === undefined ? '—' : <StatCell v={pop} />}</td>
                  <td><StatCell v={p.fanbase.size} /></td><td><StatCell v={p.fanbase.intensity} /></td><td><StatCell v={p.awareness} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <h2>Rights holders</h2>
        <table className="dense">
          <tbody>
            {Object.values(db.rights_holders).map((h) => (
              <tr key={h.id}>
                <td>{h.name}</td><td className="sub">{words(h.kind)}</td><td className="sub">{h.temperament}</td>
                <td className="sub">pushes back on changes: {h.fidelityDemand}</td><td className="sub">{h.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {sel && (
        <section className="panel card">
          <div className="kicker">{words(sel.kind)} · since {sel.firstYear}</div>
          <h1>{sel.name}</h1>
          <div className="sub">
            {holder ? <>Rights: {holder.name} ({holder.temperament})</> : <>Owned by {nameOf(sel.holderId)}</>}
            {' · '}prestige {sel.prestige} · continuity strictness {sel.continuityStrictness}
          </div>
          <p className="bio">{sel.description}</p>
          <h3>What fans hold sacred</h3>
          <ol className="sacred">
            {[...sel.iconic].sort((a, b) => b.sacredness - a.sacredness).slice(0, TOP_SACRED).map((e) => (
              <li key={e.id}><b>{e.label}</b> <span className="sub">{e.kind} · {e.sacredness}</span></li>
            ))}
          </ol>
          {sel.iconic.length > TOP_SACRED && <p className="sub">+{sel.iconic.length - TOP_SACRED} more in the data</p>}
          {sel.characters.length > 0 && (
            <>
              <h3>Characters</h3>
              <ul className="films">
                {sel.characters.map((c) => {
                  const ps = portrayals.get(c) ?? [];
                  return (
                    <li key={c}><b>{nameOf(c)}</b> <span className="sub">{ps.length ? `played by ${ps.map((p) => `${nameOf(p.personId)} (${p.year})`).join(', ')}` : 'never on screen'}</span></li>
                  );
                })}
              </ul>
            </>
          )}
          {sel.arcs.length > 0 && (
            <>
              <h3>Storylines</h3>
              <ul className="films">
                {sel.arcs.map((id) => {
                  const a = db.arcs[id];
                  return <li key={id}><b>{a?.name ?? id}</b> <span className="sub">{a ? `${words(a.scale)} · fan demand ${a.fanDemand} · ${a.description}` : ''}</span></li>;
                })}
              </ul>
            </>
          )}
          {sel.startingRights.length > 0 && (
            <>
              <h3>Rights in 1985</h3>
              <ul className="films">
                {sel.startingRights.map((r, i) => (
                  <li key={i}>{nameOf(r.studioId)} <span className="sub">{r.kind} from {r.from}{r.until ? `, until ${r.until}` : ''}{r.useItOrLoseItYears ? `, lapses after ${r.useItOrLoseItYears} years without a film` : ''}</span></li>
                ))}
              </ul>
            </>
          )}
          <h3>On screen</h3>
          {films.length === 0 ? <p className="sub">Never adapted.</p> : (
            <ul className="films">
              {films.map((f) => <li key={f.id}><b>{f.year}</b> {f.title} <span className="sub">{nameOf(f.studioId)} · {money(f.gross.domestic + f.gross.international)} · critics {f.criticScore}</span></li>)}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function UniversesView({ res, nameOf }: { res: LoadResult; nameOf: (id: string) => string }) {
  const { db } = res;
  return (
    <section className="panel">
      <h2>Universes</h2>
      <p className="sub">Shared canons. Continuity rules arrive in version 2; for now this is the record.</p>
      <div className="universes">
        {Object.values(db.universes).map((u) => {
          const films = Object.values(db.films).filter((f) => f.universeId === u.id).sort((a, b) => a.year - b.year);
          return (
            <div key={u.id} className="universe">
              <div className="kicker">owned by {nameOf(u.ownerId)} · continuity strictness {u.continuityStrictness}</div>
              <h3>{u.name}</h3>
              <p className="sub">{u.description}</p>
              <div><b>Properties:</b> {[...new Set([...u.properties, ...u.franchises].map(nameOf))].join(', ') || '—'}</div>
              <div><b>Continuities:</b> {u.continuities.map((c) => c.name + ('startYear' in c && c.startYear ? ` (from ${c.startYear})` : '')).join(' · ')}</div>
              {films.length > 0 && <div><b>Films:</b> {films.map((f) => `${f.title} (${f.year}${f.continuity && f.continuity !== 'main' ? `, ${u.continuities.find((c) => c.id === f.continuity)?.name ?? f.continuity}` : ''})`).join(' · ')}</div>}
              <h4>Established facts</h4>
              <ul className="films">
                {u.facts.map((f, i) => (
                  <li key={i}>{nameOf(f.subject)} · <span className="sub">{f.property}</span> · <b>{String(f.value)}</b>{f.filmId && <span className="sub"> (from {nameOf(f.filmId)})</span>}</li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function CharactersView({ res, nameOf, portrayals }: { res: LoadResult; nameOf: (id: string) => string; portrayals: Portrayals }) {
  const chars = Object.values(res.db.characters).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <section className="panel">
      <h2>Characters <span className="sub">({chars.length})</span></h2>
      <p className="sub">Characters exist apart from the actors who play them. Put one in a film from the casting step.</p>
      <table className="dense">
        <thead><tr><th>Character</th><th>From</th><th>Type</th><th>Status</th><th>Popularity</th><th>Played by</th></tr></thead>
        <tbody>
          {chars.map((c) => {
            const ps = portrayals.get(c.id) ?? [];
            const actorsInOrder = [...new Set(ps.map((p) => p.personId))];
            return (
              <tr key={c.id}>
                <td><b>{c.name}</b></td>
                <td className="sub">{nameOf(c.propertyId ?? c.franchiseId ?? '') || '—'}</td>
                <td className="sub">{words(c.archetype)}</td>
                <td className="sub">{c.startState?.status ?? 'alive'}</td>
                <td><StatCell v={c.popularity} /></td>
                <td className="sub">
                  {actorsInOrder.length === 0 ? 'never on screen' : actorsInOrder.map((id) => {
                    const yrs = ps.filter((p) => p.personId === id).map((p) => p.year);
                    return `${nameOf(id)} (${yrs[0]}${yrs.length > 1 ? `–${yrs[yrs.length - 1]}` : ''})`;
                  }).join(' → ')}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function StatCell({ v }: { v: number }) {
  const hue = v >= 80 ? 'hi' : v >= 60 ? 'mid' : v >= 40 ? 'lo' : 'vlo';
  return <span className={`stat ${hue}`}>{v}</span>;
}
