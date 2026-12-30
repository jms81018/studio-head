import { useEffect, useMemo, useRef, useState } from 'react';
import {
  absWeek, characterLock, characterPool, characterProfile, commissionLine, commissionProblems, commissionQuote, fromAbsWeek, isWorking, MOST_CHARACTERS, rightsDealsOn, rightsNote, studioFocus,
  SUBJECT_KINDS, subjectKinds, titleIdeas, type CharacterProfile, type Commission, type CommissionRequest, type CommissionScope, type SimContext, type SubjectKind,
} from '../../../engine';
import { dateLabel, money, personName } from '../game/format';
import { ctxOf, useGame } from '../game/store';
import { OfferBox } from './RightsMap';
import { PersonLink } from './Talent';

const SCOPES: { id: CommissionScope; label: string; note: string }[] = [
  { id: 'small', label: 'Small', note: 'a modest picture, cheaper to make' },
  { id: 'standard', label: 'Standard', note: 'the usual size for the genre' },
  { id: 'big', label: 'Big', note: 'an event picture; takes longer to write' },
];
const SPEEDS = [
  { id: '', label: 'Take their time', note: 'the usual fee, the usual quality' },
  { id: 'paid', label: 'Rush, pay more', note: 'extra writers: about half the time, same quality' },
  { id: 'fast', label: 'Rush, same fee', note: 'about half the time, but a rougher script' },
] as const;

/** Popularity, past films and who played them. */
function CharacterCard({ id, p }: { id: string; p: CharacterProfile }) {
  const last = p.films.filter((f) => f.role !== 'cameo').at(-1);
  return (
    <div className="charcard" data-character={id}>
      <p><b>{p.character.name}</b>, popularity {Math.round(p.popularity.at(-1)?.value ?? 0)} of 100. {last ? <>Last seen in ‘{last.film.title}’ ({last.film.year}).</> : 'Never filmed.'}</p>
      {p.players.length > 0 && <p className="sub">Played by {p.players.slice(0, 4).map((x, i) => <span key={x.personId || x.name}>{i > 0 && ', '}{x.personId ? <PersonLink id={x.personId} /> : x.name} ({x.films} {x.films === 1 ? 'film' : 'films'}, audiences {Math.round(x.audience)})</span>)}.</p>}
      {p.films.length > 0 && <p className="sub">Films: {p.films.slice(-5).reverse().map((f) => `‘${f.film.title}’ (${f.film.year})`).join(', ')}{p.films.length > 5 ? ` and ${p.films.length - 5} more` : ''}.</p>}
    </div>
  );
}

/**
 * Commission a script: an original idea, or a film about known characters, with the title, genre,
 * size, director and speed. The fee is paid now. It's the script you asked for, not a better one.
 */
export function CommissionDesk() {
  const g = useGame();
  const ctx = ctxOf(g) as SimContext;
  const save = g.save!, now = absWeek(save.date);
  const focus = studioFocus(ctx, save);
  const genres = Object.values(ctx.db.genres).sort((a, b) => (focus.weights[b.id] ?? 0) - (focus.weights[a.id] ?? 0) || a.name.localeCompare(b.name));
  const [genre, setGenre] = useState(genres[0]?.id ?? '');
  const [scope, setScope] = useState<CommissionScope>('standard');
  const [directorId, setDirectorId] = useState('');
  const [known, setKnown] = useState(false);
  const [chars, setChars] = useState<string[]>([]);
  const [kind, setKind] = useState<SubjectKind | ''>('');
  const [title, setTitle] = useState('');
  const [rush, setRush] = useState<'' | 'paid' | 'fast'>('');
  const [q, setQ] = useState('');
  const [ours, setOurs] = useState(false);
  const [deal, setDeal] = useState('');
  const [done, setDone] = useState<Commission | null>(null);

  // Our own first, then whoever else we can film, then the rest.
  const rank = (x: { lock: string | undefined; note: string }) => (x.lock ? 2 : x.note === 'Ours' || x.note.startsWith('Licensed') ? 0 : 1);
  const pool = useMemo(() => characterPool(ctx, save).map((c) => ({ c, lock: characterLock(ctx, save, c.id), note: rightsNote(ctx, save, c.id), profile: characterProfile(ctx, save, g.world, c.id)! }))
    .sort((a, b) => rank(a) - rank(b) || (b.profile.popularity.at(-1)?.value ?? 0) - (a.profile.popularity.at(-1)?.value ?? 0) || a.c.name.localeCompare(b.c.name)), [ctx, save, g.world]);
  const byId = new Map(pool.map((x) => [x.c.id, x]));
  const rows = pool.filter((x) => (!ours || !x.lock) && (!q || `${x.c.name} ${x.c.source?.name ?? ''}`.toLowerCase().includes(q.trim().toLowerCase())));
  const kinds = known ? subjectKinds(ctx, save, g.world, chars) : [];
  const theKind = kind && kinds.includes(kind) ? kind : kinds[0];
  const about = known ? { kind: theKind ?? ('solo' as const), characters: chars } : undefined;
  const ideas = about && chars.length ? titleIdeas(ctx, save, g.world, about) : [];
  const theTitle = title.trim() || ideas[0] || '';
  const req: CommissionRequest = { genre, scope, ...(directorId ? { directorId } : {}), ...(theTitle ? { title: theTitle } : {}), ...(about ? { about } : {}), ...(rush ? { rush } : {}) };
  const quote = commissionQuote(ctx, save, req);
  const problems = commissionProblems(ctx, save, req);
  const directors = Object.values(ctx.db.directors)
    .filter((d) => isWorking(ctx.cfg, d, save.date.year, 0))
    .map((d) => ({ d, fit: d.genres[genre] ?? 0 }))
    .sort((a, b) => b.fit - a.fit || personName(a.d).localeCompare(personName(b.d)));

  const workOf = (id: string) => ctx.db.characters[id]?.propertyId;
  const locked = chars.filter((id) => byId.get(id)?.lock && workOf(id));
  const toggle = (id: string) => {
    if (chars.includes(id)) return setChars(chars.filter((x) => x !== id));
    if (chars.length >= MOST_CHARACTERS) return;
    if (!chars.length) {
      // The genre the work is best known for.
      const best = Object.entries(ctx.db.properties[workOf(id) ?? '']?.genres ?? {}).sort((a, b) => b[1] - a[1])[0]?.[0];
      if (best) setGenre(best);
    }
    setChars([...chars, id]);
  };
  const order = () => {
    g.commission(req);
    const made = useGame.getState().save?.commissions?.at(-1);
    if (made) setDone(made);
  };
  const again = () => { setDone(null); setChars([]); setTitle(''); setKind(''); setRush(''); setDeal(''); };

  // Commission pressed again: a fresh page, not the last order's receipt.
  const view = useRef(g.view);
  useEffect(() => { if (g.view !== view.current) { view.current = g.view; setDone(null); setChars([]); setTitle(''); setKind(''); setRush(''); setDeal(''); } }, [g.view]);

  if (done) return (
    <div className="h-greenlight">
      <div className="h-sheet-head"><h1>Script ordered</h1></div>
      <section className="panel ordered" role="status">
        <h2>{done.title ? `‘${done.title}’ is being written` : 'A new script is being written'}</h2>
        <p>{commissionLine(ctx, save, done)}</p>
        <table className="kv"><tbody>
          <tr><td>Paid today</td><td>{money(done.fee)}</td></tr>
          <tr><td>Cash left</td><td>{money(save.cash)}</td></tr>
          <tr><td>Arrives</td><td><b>{dateLabel(fromAbsWeek(done.due))}</b>, in {done.due - now} weeks</td></tr>
        </tbody></table>
        <p className="sub">Until then it's listed as being written on the office page and under Projects. When it arrives, a memo tells you and you can greenlight it.</p>
        <div className="row"><button className="primary" onClick={() => g.setView({ kind: 'hub' })}>Back to the office</button><button onClick={() => g.setView({ kind: 'projects' })}>See projects</button><button onClick={again}>Order another</button></div>
      </section>
    </div>
  );

  return (
    <div className="h-greenlight">
      <div className="h-sheet-head"><h1>Commission a script</h1><button className="h-btn ghost" onClick={() => g.setView({ kind: 'hub' })}>Back to the office</button></div>
      <div className="desk">
        <section className="panel">
          <h2>What it's about</h2>
          <div className="row">
            <label className="opt-row"><input type="radio" name="about" checked={!known} onChange={() => setKnown(false)} /> <b>An original idea</b> <span className="sub">the writers invent everyone in it</span></label>
            <label className="opt-row"><input type="radio" name="about" checked={known} disabled={!pool.length} onChange={() => setKnown(true)} /> <b>A known character</b> <span className="sub">{pool.length ? 'pick one, or several for a team up' : 'there are none in this universe yet'}</span></label>
          </div>
          {known && <>
            <div className="row tools">
              <input className="search" placeholder="Find a character or franchise" aria-label="Find a character or franchise" value={q} onChange={(e) => setQ(e.target.value)} />
              <label className="check"><input type="checkbox" checked={ours} onChange={(e) => setOurs(e.target.checked)} /> Only those we can film now</label>
            </div>
            <div className="tablewrap subjects"><table className="dense pick"><thead><tr><th /><th>Character</th><th>From</th><th className="r">Popularity</th><th>Last played by</th><th>Film rights</th></tr></thead>
              <tbody>{rows.map(({ c, lock, note, profile }) => {
                const last = profile.films.filter((f) => f.role !== 'cameo').at(-1);
                return <tr key={c.id} className={chars.includes(c.id) ? 'sel' : ''} onClick={() => toggle(c.id)}>
                  <td><input type="checkbox" aria-label={c.name} checked={chars.includes(c.id)} onChange={() => toggle(c.id)} onClick={(e) => e.stopPropagation()} /></td>
                  <td><b>{c.name}</b></td><td>{c.source?.name ?? 'Made in this game'}</td><td className="r">{Math.round(profile.popularity.at(-1)?.value ?? 0)}</td>
                  <td>{last ? last.name ?? (last.personId ? personName((ctx.db.actors[last.personId])!) : '') : <span className="sub">nobody yet</span>}</td>
                  <td className={lock ? 'warn' : 'good'}>{lock ? lock : note || 'Ours'}</td></tr>;
              })}</tbody></table>
              {!rows.length && <p className="sub">Nobody matches.{ours ? ' Untick “Only those we can film now” to see who holds the others.' : ''}</p>}</div>
            {chars.map((id) => byId.get(id) && <CharacterCard key={id} id={id} p={byId.get(id)!.profile} />)}
            {[...new Map(locked.map((id) => [workOf(id)!, id])).entries()].map(([work, id]) => (
              <div key={work} className="lockedwork"><p><b>We don't have the film rights to {ctx.db.properties[work]?.name}.</b> {byId.get(id)!.c.name}: {byId.get(id)!.lock}.{deal !== work && rightsDealsOn(ctx, save) && <> <button type="button" className="primary" onClick={() => setDeal(work)}>Try to get the rights</button></>}</p>
                {deal === work && <OfferBox id={work} close={() => setDeal('')} />}</div>))}
            {chars.length > 0 && <><h2>What kind of film</h2>
              <div className="row">{kinds.map((k) => <label key={k} className="opt-row"><input type="radio" name="kind" checked={theKind === k} onChange={() => setKind(k)} /> <b>{SUBJECT_KINDS[k].name}</b> <span className="sub">{SUBJECT_KINDS[k].note}</span></label>)}</div></>}
          </>}
          <h2>Title <span className="sub">{known ? '' : '(leave it empty and the writers pick one)'}</span></h2>
          <div className="row"><input type="text" className="search" aria-label="Title" maxLength={80} placeholder={ideas[0] ?? 'The writers will pick one'} value={title} onChange={(e) => setTitle(e.target.value)} />
            {ideas.slice(0, 4).map((t) => <button key={t} type="button" className="h-btn small" onClick={() => setTitle(t)}>{t}</button>)}</div>
          <h2>Genre</h2>
          <div className="opt-grid">
            {genres.map((x) => (
              <label key={x.id} className="opt-row">
                <input type="radio" name="genre" checked={genre === x.id} onChange={() => setGenre(x.id)} /> {x.name}
                {focus.weights[x.id] ? <span className="sub"> · our kind of picture</span> : null}
              </label>
            ))}
          </div>
          <h2>How big</h2>
          {SCOPES.map((s) => (
            <label key={s.id} className="opt-row"><input type="radio" name="scope" checked={scope === s.id} onChange={() => setScope(s.id)} /> <b>{s.label}</b> <span className="sub">{s.note}</span></label>
          ))}
          <h2>Develop it with a director <span className="sub">(optional)</span></h2>
          <select value={directorId} onChange={(e) => setDirectorId(e.target.value)} aria-label="Director">
            <option value="">No director: the writers work alone</option>
            {directors.map(({ d, fit }) => <option key={d.id} value={d.id}>{personName(d)}{fit > 0 ? ' · knows the genre' : ''}</option>)}
          </select>
          <p className="sub">The script is written for them, takes a few weeks longer, and their fee is locked today. You still book them at greenlight, so they must be free then.</p>
        </section>
        <aside className="sheet panel commission-sheet">
          <h2>{theTitle ? `‘${theTitle}’` : 'Your order'}</h2>
          <p className="sub">{!known || chars.length ? commissionLine(ctx, save, { genre, scope, ...(about ? { about } : {}), ...(rush ? { rush } : {}) }) : 'Pick a character to start.'}</p>
          <h2>How fast</h2>
          {SPEEDS.map((s) => <label key={s.id} className="opt-row"><input type="radio" name="rush" checked={rush === s.id} onChange={() => setRush(s.id)} /> <b>{s.label}</b> <span className="sub">{s.note}</span></label>)}
          <table className="kv"><tbody>
            <tr><td>Fee, due now</td><td className={quote.fee > save.cash ? 'bad' : ''}>{money(quote.fee)}</td></tr>
            <tr><td>Arrives in</td><td>{quote.weeks[0]}–{quote.weeks[1]} weeks</td></tr>
            <tr><td>Budget it will need</td><td>{money(quote.budgetNeeded)}</td></tr>
            {quote.directorFee !== undefined && <tr><td>Director's fee (locked)</td><td>{money(quote.directorFee)}</td></tr>}
          </tbody></table>
          {problems.map((p) => <p key={p} className="bad">{p}</p>)}
          <button className="primary" disabled={problems.length > 0} onClick={order}>Commission it</button>
          <p className="sub">You get the script you asked for, not a better one. It holds a development slot while it's written, and the fee is gone if you pass on it.</p>
        </aside>
      </div>
    </div>
  );
}
