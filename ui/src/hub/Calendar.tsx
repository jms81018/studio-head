import { drawnRecord, posterOfRecord, PosterThumb } from '../design/art';
import { useMemo, useState } from 'react';
import {
  absWeek, fromAbsWeek, rivalWeeks, studioCalendar, type CalendarEvent, type MadeFilm, type Production,
} from '../../../engine';
import { crowdLevel, dateLabel, money, seasonLabel } from '../game/format';
import { ctxOf, useGame } from '../game/store';
import { studioShort } from './Hub';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKS = 52;
/** Rival openings listed per weekend before "and N more". */
const SHOWN = 4;

/** The year at a glance: our films across the weeks, how busy each weekend is, and who opens when. */
export function Calendar() {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const save = g.save!;
  const now = absWeek(save.date);
  const [year, setYear] = useState(save.date.year);
  const [genre, setGenre] = useState('');
  const first = absWeek({ year, week: 1 });
  const weeks = useMemo(() => rivalWeeks(ctx, save, first, WEEKS), [ctx.db, save.saveSeed, first]);
  const events = studioCalendar(ctx, save, first, first + WEEKS);
  const byWeek = new Map<number, CalendarEvent[]>();
  for (const e of events) byWeek.set(e.week, [...(byWeek.get(e.week) ?? []), e]);
  const months = MONTHS.map((name) => ({ name, weeks: weeks.filter((w) => dateLabel(w.date).slice(0, 3) === name.slice(0, 3)) }));
  const films = save.slate.filter((p) => absWeek(p.greenlit) < first + WEEKS && absWeek(p.release) + (p.result?.boxOffice.weekly.length ?? 0) >= first)
    .sort((a, b) => absWeek(a.release) - absWeek(b.release));
  // Finished films leave the slate, but the year they opened in is still theirs.
  const done = save.films.filter((f) => !save.slate.some((p) => p.id === f.id) && absWeek(f.release) < first + WEEKS && absWeek(f.release) + (f.weekly?.length ?? 1) > first).sort((a, b) => absWeek(a.release) - absWeek(b.release));
  const openFilm = (id?: string) => {
    if (!id) return;
    const p = save.slate.find((x) => x.id === id);
    if (p) g.setView(p.result ? { kind: 'event', productionId: id } : { kind: 'campaign', productionId: id });
    else if (save.films.some((f) => f.id === id)) g.setView({ kind: 'results', filmId: id });
  };
  const inYear = now >= first && now < first + WEEKS;
  return (
    <div className="h-sheet h-page calpage">
      <div className="h-sheet-head">
        <h1>Calendar</h1>
        <span className="calyear">
          <button className="h-btn ghost" onClick={() => setYear(year - 1)} disabled={year <= save.startYear} aria-label="Year before">←</button>
          <b>{year}</b>
          <button className="h-btn ghost" onClick={() => setYear(year + 1)} disabled={year >= save.date.year + 1} aria-label="Year after">→</button>
        </span>
        <span className="h-filters">
          <label>Show rivals' <select value={genre} onChange={(e) => setGenre(e.target.value)}>
            <option value="">every genre</option>
            {Object.values(ctx.db.genres).map((x) => <option key={x.id} value={x.id}>{x.name.toLowerCase()}</option>)}
          </select></label>
        </span>
      </div>

      <div className="calgantt">
        <div className="calrow months"><span />{<div>{months.map((m) => <span key={m.name} style={{ flex: m.weeks.length }}>{m.name.slice(0, 3)}</span>)}</div>}</div>
        <div className="calrow bars"><span>Season and crowding</span>
          <div>{weeks.map((w) => (
            <i key={w.date.week} className={crowdLevel(w.crowding)} style={{ height: `${Math.min(100, w.season * 55)}%` }}
              title={`${dateLabel(w.date)}: ${seasonLabel(w.season)}, ${w.rivals.length} rival opening${w.rivals.length === 1 ? '' : 's'}`} />
          ))}{inYear && <em style={{ left: `${((now - first) / WEEKS) * 100}%` }} />}</div>
        </div>
        {films.map((p) => <FilmRow key={p.id} p={p} first={first} now={inYear ? now : null} onOpen={() => openFilm(p.id)} campaignWeeks={ctx.cfg.studioSim.marketingWeeksBefore} />)}
        {done.map((f, i) => <DoneRow key={f.id ?? i} f={f} first={first} now={inYear ? now : null} onOpen={() => openFilm(f.id)} />)}
        {!films.length && !done.length && <p className="h-empty">Nothing of ours in production or in theaters in {year}.</p>}
        <p className="calkey"><i className="prep" /> prep <i className="shoot" /> shoot <i className="post" /> post <i className="ready" /> finished <i className="camp" /> campaign <i className="run" /> in theaters
          <span>Weekends: taller is a busier season; green open, amber busy, red crowded.</span></p>
      </div>

      <div className="calmonths">
        {months.map((m) => (
          <section key={m.name}>
            <h3 className="h-kicker">{m.name}</h3>
            {m.weeks.map((w) => {
              const abs = absWeek(w.date);
              const rivals = w.rivals.filter((r) => !genre || r.record.genre === genre).sort((a, b) => b.strength - a.strength);
              const mine = byWeek.get(abs) ?? [];
              return (
                <div key={abs} className={`calweek${abs === now ? ' now' : ''}${abs < now ? ' past' : ''}`}>
                  <span className="day" title={seasonLabel(w.season)}>{dateLabel(w.date).split(' ')[1]!.replace(',', '')}{w.season >= 1.25 && <sup title="Peak season">★</sup>}</span>
                  <div>
                    {mine.map((e, i) => (
                      <div key={i} className={`ours ${e.kind}`}>
                        {e.filmId ? <button type="button" className="namelink" onClick={() => openFilm(e.filmId)}>{e.title}</button> : <b>{e.title}</b>} {e.text}
                      </div>
                    ))}
                    {rivals.slice(0, SHOWN).map((r) => (
                      <div key={r.record.id} className={r.strength >= 1.5 ? 'big' : ''} title={`${r.record.title}: ${ctx.db.studios[r.record.studioId]?.name ?? 'Independent'}, ${ctx.db.genres[r.record.genre]?.name}`}>
                        <PosterThumb db={ctx.db} poster={posterOfRecord(ctx.db, r.record)} film={drawnRecord(r.record)} />{r.record.title} <span className="sub">{studioShort(ctx, r.record.studioId)} · {ctx.db.genres[r.record.genre]?.name}</span>
                      </div>
                    ))}
                    {rivals.length > SHOWN && <details className="sub"><summary>and {rivals.length - SHOWN} more</summary>{rivals.slice(SHOWN).map((r) => <div key={r.record.id}>{r.record.title} · {studioShort(ctx, r.record.studioId)}</div>)}</details>}
                    {!mine.length && !rivals.length && <span className="sub">{genre ? '—' : 'Open weekend'}</span>}
                  </div>
                </div>
              );
            })}
          </section>
        ))}
      </div>
    </div>
  );
}

/** A film whose run is over: when it opened and how long it played. */
function DoneRow({ f, first, now, onOpen }: { f: MadeFilm; first: number; now: number | null; onOpen: () => void }) {
  const r = absWeek(f.release), from = Math.max(first, r), to = Math.min(first + WEEKS, r + (f.weekly?.length ?? 1));
  return (
    <div className="calrow">
      <button type="button" className="namelink" onClick={onOpen}>{f.title}</button>
      <div>
        <i className="span run" title={`opened ${dateLabel(f.release)}, ${money(f.worldwide)} worldwide`} style={{ left: `${((from - first) / WEEKS) * 100}%`, width: `${((to - from) / WEEKS) * 100}%` }} />
        {now !== null && <em style={{ left: `${((now - first) / WEEKS) * 100}%` }} />}
      </div>
    </div>
  );
}

/** One film across the year, from greenlight to the end of its run. */
function FilmRow({ p, first, now, onOpen, campaignWeeks }: { p: Production; first: number; now: number | null; onOpen: () => void; campaignWeeks: number }) {
  const r = absWeek(p.release);
  const sc = p.schedule;
  const camp = Math.max(sc.wrap, r - campaignWeeks);
  const spans: [string, number, number][] = [
    ['prep', absWeek(p.greenlit), sc.shootStart], ['shoot', sc.shootStart, sc.wrap], ['post', sc.wrap, Math.min(sc.ready, r)],
    ['ready', sc.ready, camp], ['camp', camp, r], ['run', r, r + (p.result?.boxOffice.weekly.length ?? 1)],
  ];
  return (
    <div className="calrow">
      <button type="button" className="namelink" onClick={onOpen}>{p.pitch.script.title}</button>
      <div>
        {spans.map(([k, a, b]) => {
          const from = Math.max(first, a), to = Math.min(first + WEEKS, b);
          return to > from && <i key={k} className={`span ${k}`} title={`${k === 'camp' ? 'campaign' : k === 'run' ? 'in theaters' : k}: ${dateLabel(fromAbsWeek(a))} to ${dateLabel(fromAbsWeek(b))}`}
            style={{ left: `${((from - first) / WEEKS) * 100}%`, width: `${((to - from) / WEEKS) * 100}%` }} />;
        })}
        {now !== null && <em style={{ left: `${((now - first) / WEEKS) * 100}%` }} />}
      </div>
    </div>
  );
}
