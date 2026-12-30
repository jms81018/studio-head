import { useMemo, useState } from 'react';
import { list, playableAs, type PersonKind, type PlayerCharacter, type Someone } from '../../../engine';
import { AnyPhoto, pickPhoto } from '../components/PlayerPhoto';
import { useGame } from '../game/store';
import { useSteps } from '../components/bits';

export type Who = Omit<PlayerCharacter, 'since' | 'succeeded'>;
type Mode = 'mine' | 'someone' | 'random';
const KINDS: [PersonKind | 'all', string][] = [['all', 'Everyone'], ['executive', 'Producers and executives'], ['actor', 'Actors'], ['director', 'Directors']];

/** New Game: make yourself up, play as anyone in the database, or let the game pick. */
export function WhoAreYou({ year, onChange }: { year: number; onChange: (who: Who | undefined, studioId?: string) => void }) {
  const base = useGame((s) => s.base)!;
  const people = useMemo(() => playableAs(base, year), [base, year]);
  const backgrounds = list(base.db, 'backgrounds.studio_head');
  const [mode, setMode] = useState<Mode>('mine');
  const [mine, setMine] = useState<{ name: string; age: number; background: string; photo?: string }>({ name: '', age: 40, background: backgrounds[0] ?? '' });
  const [sel, setSel] = useState<Someone | null>(null);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<PersonKind | 'all'>('all');
  const [note, setNote] = useState('');

  const edit = (patch: Partial<typeof mine>) => {
    const m = { ...mine, ...patch };
    setMine(m);
    onChange(m.name.trim() ? { name: m.name.trim(), birthYear: year - m.age, background: m.background, ...(m.photo ? { photo: m.photo } : {}) } : undefined);
  };
  const be = (p: Someone) => {
    setSel(p);
    const x = base.db.executives[p.id];
    const job = x && [...x.jobs].reverse().find((j) => j.from <= year && (j.to ?? 9999) >= year);
    onChange({ personId: p.id, name: p.name, birthYear: p.birthYear, gender: p.gender, background: p.job.replace(/,.*/, '') }, job?.studioId);
  };
  const draw = () => { const p = people[Math.floor(Math.random() * people.length)]; if (p) be(p); };
  const pick = (m: Mode) => { setMode(m); if (m === 'mine') edit({}); else if (m === 'random') draw(); else if (sel) be(sel); else onChange(undefined); };

  const found = people.filter((p) => (kind === 'all' || p.kind === kind) && (!q || p.name.toLowerCase().includes(q.trim().toLowerCase())));
  const [shown, more] = useSteps(found, `${kind}|${q}`);
  const films = useMemo(() => (sel ? Object.values(base.db.films).filter((f) => f.year < year && (f.credits.some((c) => c.personId === sel.id) || f.producers?.includes(sel.id))).sort((a, b) => b.gross.domestic + b.gross.international - a.gross.domestic - a.gross.international) : []), [base, sel, year]);

  return (
    <div className="who-step">
      <div className="ig-tabs inline">
        {([['mine', 'Create my own'], ['someone', 'Play as someone'], ['random', 'Random']] as [Mode, string][]).map(([m, l]) => <button key={m} className={mode === m ? 'on' : ''} onClick={() => pick(m)}>{l}</button>)}
      </div>
      {mode === 'mine' && (
        <div className="who-mine">
          <div className="who-photo"><AnyPhoto name={mine.name || 'You'} src={mine.photo} /></div>
          <div className="who-fields">
            <label>Name <input type="text" maxLength={60} value={mine.name} placeholder="Leave it blank to stay the studio head" onChange={(e) => edit({ name: e.target.value })} /></label>
            <label>Age <input type="number" min={18} max={90} value={mine.age} onChange={(e) => edit({ age: Math.min(90, Math.max(18, Number(e.target.value) || 18)) })} /></label>
            <label>Background <select value={mine.background} onChange={(e) => edit({ background: e.target.value })}>{backgrounds.map((b) => <option key={b}>{b}</option>)}</select></label>
            <span><button type="button" className="h-btn ghost" onClick={() => void pickPhoto().then((photo) => { setNote(''); if (photo) edit({ photo }); }).catch((e: Error) => setNote(e.message))}>Choose a photo…</button>
              {mine.photo && <button type="button" className="link" onClick={() => { const { photo: _, ...rest } = mine; setMine(rest); onChange(rest.name.trim() ? { name: rest.name.trim(), birthYear: year - rest.age, background: rest.background } : undefined); }}>Remove it</button>} {note && <em className="ed-err">{note}</em>}</span>
            <p className="sub">Your background is for the story only: it changes nothing in the game.</p>
          </div>
        </div>
      )}
      {mode === 'someone' && (
        <div className="who-find">
          <div>
            <div className="who-tools"><input type="search" placeholder="Find a name" aria-label="Find a person" value={q} onChange={(e) => setQ(e.target.value)} />
              <select aria-label="Kind of person" value={kind} onChange={(e) => setKind(e.target.value as PersonKind | 'all')}>{KINDS.filter(([k]) => k === 'all' || people.some((p) => p.kind === k)).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
            <ul className="who-list">{shown.map((p) => <li key={p.id}><button type="button" className={sel?.id === p.id ? 'on' : ''} onClick={() => be(p)}><b>{p.name}</b><span className="sub">{p.job} · {year - p.birthYear}</span></button></li>)}{more && <li>{more}</li>}</ul>
            <p className="sub">{found.length} {found.length === 1 ? 'person' : 'people'}{found.length > 100 ? '. Scroll for all of them, or search.' : ''}</p>
          </div>
          {sel ? <Card p={sel} /> : <p className="sub">Pick someone. Rivals can't hire you, and neither can you.</p>}
        </div>
      )}
      {mode === 'random' && sel && <div><button type="button" className="h-btn ghost" onClick={draw}>Draw again</button><Card p={sel} /></div>}
    </div>
  );

  function Card({ p }: { p: Someone }) {
    return (
      <div className="who-mine">
        <div className="who-photo"><AnyPhoto name={p.name} person={base.db.actors[p.id] ?? base.db.directors[p.id] ?? base.db.executives[p.id]} year={year} /></div>
        <div className="who-fields"><h3>{p.name}</h3><p className="sub">{p.job} · {year - p.birthYear} years old · in the business since {p.debutYear}</p>{p.bio && <p>{p.bio}</p>}
          {films.length > 0 && <p className="sub">{films.length} film{films.length === 1 ? '' : 's'} so far, the biggest: {films.slice(0, 3).map((f) => `${f.title} (${f.year})`).join(', ')}</p>}</div>
      </div>
    );
  }
}
