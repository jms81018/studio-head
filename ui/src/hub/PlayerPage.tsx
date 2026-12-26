import { useMemo, useState } from 'react';
import { dateLabel, money } from '../game/format';
import { anyName, execWorking, jobIn, list, playerCareer, worldwide, YOU, absWeek } from '../../../engine';
import { AnyPhoto, pickPhoto } from '../components/PlayerPhoto';
import { ctxOf, useGame } from '../game/store';
import { RecordBadges } from './PeopleRecords';

/** You: who you are, how the job has gone, and what you did before it. */
export function PlayerPage() {
  const g = useGame();
  const ctx = ctxOf(g)!, save = g.save!, p = save.player;
  const career = useMemo(() => playerCareer(ctx, save, g.world), [ctx, save, g.world]);
  const [editing, setEditing] = useState(!p);
  const [note, setNote] = useState('');
  const person = p?.personId ? ctx.db.actors[p.personId] ?? ctx.db.directors[p.personId] ?? ctx.db.executives[p.personId] : undefined;
  const studio = ctx.db.studios[save.studioId]!;
  const verdicts = [...(save.board?.history ?? [])].reverse();
  const film = (f: (typeof save.films)[number] | undefined) => f && <button type="button" className="namelink" onClick={() => f.id && g.setView({ kind: 'results', filmId: f.id })}>{f.title}</button>;
  return (
    <div className="personpage youpage">
      <div className="mid">
        <section className="pn person">
          <h1 className="bar">{p?.name ?? 'The studio head'}<small>Head of {studio.name}</small></h1>
          <div className="pcard you-card">
            <div className="frame"><AnyPhoto name={p?.name ?? 'You'} src={p?.photo} person={person} year={save.date.year} /></div>
            <div>
              <table className="kv"><tbody>
                {p?.birthYear && <tr><td>Age</td><td>{save.date.year - p.birthYear}</td></tr>}
                {p?.background && <tr><td>Before this</td><td>{p.background}</td></tr>}
                <tr><td>In the job</td><td>{career.years < 1 ? 'First year' : `${career.years} year${career.years === 1 ? '' : 's'}`}{p?.succeeded && `, after ${p.succeeded}`}</td></tr>
                <tr><td>Films released</td><td>{career.films}{career.films > 0 && ` (${career.hits} hit${career.hits === 1 ? '' : 's'}, ${career.flops} lost money)`}</td></tr>
                <tr><td>Worldwide box office</td><td>{money(career.gross)}</td></tr>
                {career.best && <tr><td>Best result</td><td>{film(career.best)} <span className={career.best.profit < 0 ? 'bad' : 'good'}>{money(career.best.profit)}</span></td></tr>}
                {career.worst && <tr><td>Worst result</td><td>{film(career.worst)} <span className={career.worst.profit < 0 ? 'bad' : 'good'}>{money(career.worst.profit)}</span></td></tr>}
              </tbody></table>
              <p><button className="h-btn ghost" onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit'}</button></p>
              {editing && <div className="who-fields">
                {!p?.personId && <label>Name <input type="text" maxLength={60} defaultValue={p?.name ?? ''} onBlur={(e) => { const name = e.target.value.trim(); if (name && name !== p?.name) g.editPlayer({ name }); }} /></label>}
                {!p?.personId && <label>Background <select value={p?.background ?? ''} onChange={(e) => g.editPlayer({ background: e.target.value })}><option value="">Not said</option>{list(ctx.db, 'backgrounds.studio_head').map((b) => <option key={b}>{b}</option>)}</select></label>}
                <button className="h-btn ghost" onClick={() => void pickPhoto().then((photo) => { setNote(''); if (photo) g.editPlayer({ photo }); }).catch((e: Error) => setNote(e.message))}>Choose a photo…</button>{note && <em className="ed-err">{note}</em>}
              </div>}
            </div>
          </div>
          {person?.bio && <p className="pbio">{person.bio}</p>}
        </section>
        <section className="pn">
          <h3 className="bar">Your films<small>{save.films.length}</small></h3>
          <div className="well scrolltable">{save.films.length ? <table className="h-table num"><thead><tr><th>Opened</th><th>Film</th><th className="r">Worldwide</th><th className="r">Profit</th><th className="r">Critics</th></tr></thead>
            <tbody>{[...save.films].sort((a, b) => absWeek(b.release) - absWeek(a.release)).map((f) => <tr key={f.id ?? f.title}><td>{dateLabel(f.release)}</td><td>{film(f)}</td><td className="r">{money(f.worldwide)}</td><td className={`r ${f.profit < 0 ? 'bad' : ''}`}>{money(f.profit)}</td><td className="r">{f.criticScore}</td></tr>)}</tbody></table> : <p className="story">Your first film hasn't finished its run yet.</p>}</div>
        </section>
        {career.before.length > 0 && <section className="pn">
          <h3 className="bar">Before this job<small>{career.before.length} films, {money(career.beforeGross)}</small></h3>
          <div className="well scrolltable"><table className="h-table num"><tbody>{career.before.slice(0, 60).map(({ film: f, as }) => <tr key={f.id}><td>{f.year}</td><td><b>{f.title}</b></td><td>{as}</td><td className="r">{money(worldwide(f))}</td><td className="r">{f.criticScore}</td></tr>)}</tbody></table></div>
        </section>}
      </div>
      <div className="side">
        <RecordBadges id={p?.personId ?? YOU} />
        <section className="pn"><h3 className="bar">The board's verdicts</h3><div className="sec">{verdicts.length ? <table className="kv"><tbody>{verdicts.map((y) => <tr key={y.year}><td>{y.year}</td><td>{y.goals.filter((x) => x.met).length} of {y.goals.length} goals met, confidence {y.confidence}</td></tr>)}</tbody></table> : <p className="sub">The first verdict comes in January.</p>}</div></section>
      </div>
    </div>
  );
}

/** A producer or a studio boss. */
export function ExecutivePage({ id }: { id: string }) {
  const g = useGame();
  const ctx = ctxOf(g)!, year = g.save!.date.year;
  const x = ctx.db.executives[id]!;
  const films = useMemo(() => Object.values(ctx.db.films).filter((f) => f.producers?.includes(id)).sort((a, b) => b.year - a.year), [ctx.db, id]);
  const job = jobIn(x, year);
  const taken = job?.studioId === g.save!.studioId;
  return (
    <div className="personpage youpage">
      <div className="mid">
        <section className="pn person">
          <h1 className="bar">{anyName(ctx.db, undefined, id)}<small>{!execWorking(x, year) ? 'Retired' : job && !taken ? `${job.title}, ${ctx.db.studios[job.studioId]?.name}` : 'Producer'}</small></h1>
          <div className="pcard you-card"><div className="frame"><AnyPhoto name={x.name.first} person={x} year={year} /></div>
            <div><p>{x.bio}</p><table className="kv"><tbody>
              <tr><td>Age</td><td>{year - x.birthYear}</td></tr>
              <tr><td>Known for</td><td>{Object.keys(x.genres).map((k) => ctx.db.genres[k]?.name).join(', ') || 'a bit of everything'}</td></tr>
              {x.jobs.map((j, i) => <tr key={i}><td>{j.from}–{taken && !j.to ? g.save!.startYear : j.to ?? ''}</td><td>{j.title}, {ctx.db.studios[j.studioId]?.name}</td></tr>)}
            </tbody></table></div></div>
        </section>
        {films.length > 0 && <section className="pn"><h3 className="bar">Produced<small>{films.length} films</small></h3><div className="well scrolltable"><table className="h-table num"><tbody>{films.map((f) => <tr key={f.id}><td>{f.year}</td><td><b>{f.title}</b></td><td>{ctx.db.studios[f.studioId]?.shortName}</td><td className="r">{money(f.gross.domestic + f.gross.international)}</td><td className="r">{f.criticScore}</td></tr>)}</tbody></table></div></section>}
      </div>
      <div className="side"><RecordBadges id={id} /></div>
    </div>
  );
}
