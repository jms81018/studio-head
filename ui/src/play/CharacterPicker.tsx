import { useMemo, useState } from 'react';
import { ARCHETYPE_NAMES, characterLock, characterPool, characterStatus, knownTraits, nameIdeas, popularityNow, rightsNote, type NewCharacter, type Part, type PoolCharacter } from '../../../engine';
import { ctxOf, useGame } from '../game/store';

const ages = (c: Pick<PoolCharacter, 'playingAge'>) => `${c.playingAge.min}–${c.playingAge.max}`;

/** Fields for a character of your own. */
export function CharacterForm({ onMade, start }: { onMade: (id: string) => void; start?: Partial<NewCharacter> }) {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const [c, setC] = useState<NewCharacter>({ name: '', archetype: 'hero', traits: [], description: '', playingAge: { min: 25, max: 50 }, ...start });
  const [error, setError] = useState('');
  const set = (patch: Partial<NewCharacter>) => setC({ ...c, ...patch });
  const age = (k: 'min' | 'max', v: string) => set({ playingAge: { ...c.playingAge!, [k]: Math.max(0, Math.min(120, Math.round(Number(v) || 0))) } });
  const roll = () => {
    const n = nameIdeas(ctx, c.gender ?? (Math.random() < 0.5 ? 'male' : 'female'));
    const any = (l: readonly string[]) => l[Math.floor(Math.random() * l.length)] ?? '';
    set({ name: `${any(n.first)} ${any(n.last)}`.trim() });
  };
  return (
    <div className="who-fields char-form">
      <label>Name <span className="row"><input type="text" maxLength={60} value={c.name} onChange={(e) => set({ name: e.target.value })} /><button type="button" onClick={roll}>Random</button></span></label>
      <label>Type <select value={c.archetype} onChange={(e) => set({ archetype: e.target.value as NewCharacter['archetype'] })}>{Object.entries(ARCHETYPE_NAMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label>Written for <select value={c.gender ?? ''} onChange={(e) => { const { gender: _g, ...rest } = c; setC(e.target.value ? { ...rest, gender: e.target.value as 'male' | 'female' } : rest); }}><option value="">Anyone</option><option value="female">A woman</option><option value="male">A man</option></select></label>
      <label>Playing age <span className="row"><input type="number" aria-label="Youngest" value={c.playingAge!.min} onChange={(e) => age('min', e.target.value)} /> to <input type="number" aria-label="Oldest" value={c.playingAge!.max} onChange={(e) => age('max', e.target.value)} /></span></label>
      <label>Traits <input type="text" list="char-traits" placeholder="stoic, soldier" defaultValue={c.traits.join(', ')} onChange={(e) => set({ traits: e.target.value.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 6) })} /></label>
      <datalist id="char-traits">{knownTraits(ctx).map((t) => <option key={t} value={t} />)}</datalist>
      <label>In a line <input type="text" maxLength={200} value={c.description} onChange={(e) => set({ description: e.target.value })} /></label>
      <button type="button" className="primary" disabled={!c.name.trim()} onClick={() => { try { onMade(g.makeCharacter(c)); } catch (e) { setError((e as Error).message); } }}>Create</button>
      {error && <em className="ed-err" role="alert">{error}</em>}
    </div>
  );
}

/** Put anyone from the pool into a part, or make someone up. */
export function CharacterPicker({ part, role, taken, picked, onPick, onClose }: { part: Part; role: string; taken: readonly string[]; picked?: string; onPick: (id: string | undefined) => void; onClose: () => void }) {
  const g = useGame();
  const ctx = ctxOf(g)!, save = g.save!;
  const [q, setQ] = useState('');
  const [source, setSource] = useState('');
  const [type, setType] = useState('');
  const [usable, setUsable] = useState(true);
  const [making, setMaking] = useState(false);
  const all = useMemo(() => characterPool(ctx, save).map((c) => ({ c, lock: characterLock(ctx, save, c.id), note: rightsNote(ctx, save, c.id), status: characterStatus(ctx, save, c.id).status, fame: popularityNow(ctx, save, g.world, c.id) })), [ctx, save, g.world]);
  const sources = [...new Map(all.flatMap(({ c }) => (c.source ? [[c.source.id, c.source.name] as const] : []))).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const rows = all.filter((x) => (!usable || !x.lock) && (!type || x.c.archetype === type) && (!source || (source === 'made' ? !!x.c.made : x.c.source?.id === source)) && (!q || `${x.c.name} ${x.c.source?.name ?? ''}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => b.fame - a.fame || a.c.name.localeCompare(b.c.name));
  return (
    <section className="panel charpick" aria-label="Change character">
      <div className="row"><h2>Who is this part? <span className="sub">{role}, now {part.character.name}</span></h2>
        <span className="row"><button type="button" onClick={() => setMaking(!making)}>{making ? 'Pick from the pool' : 'Create a character'}</button>
          {picked && <button type="button" onClick={() => onPick(undefined)}>Use the script's own</button>}<button type="button" onClick={onClose}>Close</button></span></div>
      {making ? <CharacterForm onMade={onPick} /> : <>
        <div className="row tools">
          <input className="search" placeholder="Find a character" aria-label="Find a character" value={q} onChange={(e) => setQ(e.target.value)} />
          <select aria-label="From" value={source} onChange={(e) => setSource(e.target.value)}><option value="">From anywhere</option><option value="made">Made in this game</option>{sources.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select>
          <select aria-label="Type" value={type} onChange={(e) => setType(e.target.value)}><option value="">Any type</option>{Object.entries(ARCHETYPE_NAMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <label className="check"><input type="checkbox" checked={usable} onChange={(e) => setUsable(e.target.checked)} /> Only those we can use</label>
        </div>
        <div className="tablewrap"><table className="dense pick"><thead><tr><th>Character</th><th>From</th><th>Type</th><th>Age</th><th>Popularity</th><th>Status</th><th>Rights</th></tr></thead>
          <tbody>{rows.map(({ c, lock, note, status, fame }) => {
            const used = taken.includes(c.id) && c.id !== picked;
            const off = !!lock || used;
            return <tr key={c.id} className={c.id === picked ? 'sel' : off ? 'dim' : ''} onClick={() => !off && onPick(c.id)}>
              <td><button type="button" className="namelink" disabled={off} title={c.description}>{c.name}</button>{used && <span className="tag">in this film</span>}</td><td>{c.source?.name ?? 'Made in this game'}</td><td>{ARCHETYPE_NAMES[c.archetype]}</td><td>{ages(c)}</td><td>{fame}</td><td>{status}</td><td className={lock ? 'sub' : ''}>{note}</td></tr>;
          })}</tbody></table>
          {!rows.length && <p className="sub">Nobody fits. {usable ? 'Untick “Only those we can use” to see who owns the others, or create' : 'Create'} a character of your own.</p>}</div>
        <p className="sub">{!ctx.cfg.characters.pull.enabled && !ctx.cfg.rights.versions.enabled && 'Characters are information for now: they change the credits and the story, not the money. '}{ctx.cfg.characters.pull.enabled && `A popular character sells tickets: a famous one in the lead adds up to about ${Math.round(ctx.cfg.characters.pull.strength * 100)}% to the opening. Audiences tire of anyone they see too often. `}A dead character can come back as a prequel, a return or another version.</p>
      </>}
    </section>
  );
}
