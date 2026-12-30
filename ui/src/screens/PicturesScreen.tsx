import { useSteps } from '../components/bits';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { artKey, fullName, matchArt, personStatsAt, type Actor, type ArtMatch, type BalanceConfig, type Director, type Executive, type LoadResult } from '../../../engine';
import { DEFAULT_CROP, draw, toPortrait, type Crop } from '../platform/pictures';
import { isDesktop, writeMyPictures } from '../platform/desktop';
import { downloadText } from '../platform/download';
import { Portrait } from '../components/Portrait';
import { useGame } from '../game/store';

interface Row { key: string; name: string; person: Actor | Director | Executive; job: string; fame: number }
type Show = 'missing' | 'have' | 'all';

/** Everyone in the database once, the most famous first. */
function everyone(res: LoadResult, cfg: BalanceConfig, year: number): Row[] {
  const now = (p: Actor | Director, stat: string) => personStatsAt(cfg, p, { year, week: 1 }).stats[stat] ?? 0;
  const rows = new Map<string, Row>();
  const add = (person: Actor | Director | Executive, job: string, fame: number) => {
    const key = artKey(person);
    const old = rows.get(key);
    if (old) rows.set(key, { ...old, job: `${old.job}, ${job}`, fame: Math.max(old.fame, fame), person: old.person.portrait ? old.person : person });
    else rows.set(key, { key, name: fullName(person), person, job, fame });
  };
  for (const a of Object.values(res.db.actors)) add(a, 'actor', now(a, 'draw'));
  for (const d of Object.values(res.db.directors)) add(d, 'director', now(d, 'commercial'));
  for (const x of Object.values(res.db.executives)) add(x, x.roles.join(' and '), 30);
  return [...rows.values()].sort((a, b) => b.fame - a.fame || a.name.localeCompare(b.name));
}

/** Portraits for the people in the game: drop a whole folder, or go through them one by one. */
export function PicturesScreen({ res, onBack, onSaved }: { res: LoadResult; onBack: () => void; onSaved: () => Promise<void> }) {
  const { universes, switchUniverse, universe, base } = useGame();
  const rows = useMemo(() => (base ? everyone(res, base.cfg, universe?.rules?.startYear ?? 1985) : []), [res, base, universe]);
  /** Changed on this visit: a picture's preview, or null for "taken away". The packs are only read again on leaving. */
  const [changed, setChanged] = useState<Record<string, string | null>>({});
  const [show, setShow] = useState<Show>('missing');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const [img, setImg] = useState<ImageBitmap | null>(null);
  const [crop, setCrop] = useState<Crop>(DEFAULT_CROP);
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const [report, setReport] = useState<ArtMatch[] | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const has = (r: Row) => (r.key in changed ? !!changed[r.key] : !!r.person.portrait);

  const list = rows.filter((r) => (show === 'all' || has(r) === (show === 'have') || r.key === sel) && (!q || r.name.toLowerCase().includes(q.toLowerCase())));
  const [shown, more] = useSteps(list, `${show}|${q}`, 200);
  const cur = rows.find((r) => r.key === sel) ?? list[0];
  const missing = rows.filter((r) => !has(r));

  useEffect(() => { if (img && canvas.current) draw(canvas.current, img, crop); }, [img, crop, cur?.key]);

  const go = (key: string | null) => { setSel(key); setImg(null); setCrop(DEFAULT_CROP); setNote(''); };
  /** The next person down the list who is still to do. */
  const next = () => {
    const at = list.findIndex((r) => r.key === cur?.key);
    go((list.slice(at + 1).find((r) => show !== 'missing' || !has(r)) ?? list.find((r) => r.key !== cur?.key && (show !== 'missing' || !has(r))))?.key ?? null);
  };

  const openPicture = useCallback(async (f: Blob) => {
    try { setImg(await createImageBitmap(f)); setCrop(DEFAULT_CROP); setNote(''); } catch { setNote("That isn't a picture this game can read. Use PNG, JPEG or WebP."); }
  }, []);

  const save = async () => {
    if (!cur || !img || busy) return;
    setBusy('Saving…');
    try {
      const bytes = await toPortrait(img, crop);
      await writeMyPictures({ [`images/people/${cur.key}.jpg`]: bytes }, { [cur.key]: { name: cur.name } });
      setChanged((c) => ({ ...c, [cur.key]: URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/jpeg' })) }));
      next();
    } catch (e) { setNote(`Couldn't save: ${(e as Error).message}`); }
    setBusy('');
  };
  const drop = async () => {
    if (!cur || busy) return;
    try {
      await writeMyPictures({}, { [cur.key]: { name: cur.name, hidden: true } }, [cur.key]);
      setChanged((c) => ({ ...c, [cur.key]: null }));
    } catch (e) { setNote(`Couldn't change it: ${(e as Error).message}`); }
  };

  /** Match a batch of files to people by name, crop them, and say what didn't match. */
  const importFiles = async (files: File[]) => {
    const seen = files.filter((f) => !/^(\.|thumbs\.db$|desktop\.ini$)/i.test(f.name));
    const matches = matchArt(seen.map((f) => f.name), rows.map((r) => r.person));
    const out: ArtMatch[] = [];
    let batch: Record<string, Uint8Array> = {};
    let credits: Record<string, { name: string }> = {};
    const previews: Record<string, string> = {};
    const flush = async () => { if (Object.keys(batch).length) await writeMyPictures(batch, credits); batch = {}; credits = {}; };
    try {
      for (const [i, m] of matches.entries()) {
        if (!m.key) { out.push(m); continue; }
        setBusy(`${i + 1} of ${matches.length}`);
        try {
          const bytes = await toPortrait(await createImageBitmap(seen[i]!));
          batch[`images/people/${m.key}.jpg`] = bytes;
          credits[m.key] = { name: m.name! };
          previews[m.key] = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/jpeg' }));
          out.push(m);
        } catch { out.push({ file: m.file, ...(m.name ? { name: m.name } : {}), why: "the picture couldn't be read" }); }
        if (Object.keys(batch).length >= 20) await flush();
      }
      await flush();
      setChanged((c) => ({ ...c, ...previews }));
      setReport(out);
    } catch (e) { setNote(`Couldn't save: ${(e as Error).message}`); }
    setBusy('');
  };
  const pick = (folder: boolean, many: boolean) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = many;
    if (folder) input.webkitdirectory = true;
    else input.accept = 'image/png,image/jpeg,image/webp';
    input.onchange = () => { const f = [...(input.files ?? [])]; if (!f.length) return; if (many) void importFiles(f); else void openPicture(f[0]!); };
    input.click();
  };

  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith('image/'));
      if (f) { e.preventDefault(); void openPicture(f); }
    };
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, select, button, a')) return;
      if (e.key === 'Enter') void save();
      if (e.key === 'ArrowRight') next();
    };
    window.addEventListener('paste', paste);
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('paste', paste); window.removeEventListener('keydown', key); };
  });

  const leave = async () => { if (Object.keys(changed).length) await onSaved(); onBack(); };
  const search = cur ? encodeURIComponent(cur.name) : '';
  const now = cur ? (cur.key in changed ? changed[cur.key] : undefined) : undefined;
  const failed = report?.filter((m) => !m.key) ?? [];

  return (
    <div className="menu-page pictures" onDragOver={(e) => e.preventDefault()} onDrop={(e) => {
      e.preventDefault();
      const f = [...e.dataTransfer.files];
      if (f.length > 1) void importFiles(f);
      else if (f.length === 1) void openPicture(f[0]!);
      else setNote("That site only handed over a link. Right-click the picture, choose Copy image, then press Ctrl+V here.");
    }}>
      <div className="menu-head"><h1>Pictures</h1><button className="h-btn ghost" onClick={() => void leave()}>Back to the menu</button></div>
      <div className="pic-bar">
        {universes.length > 1 && (
          <label>Universe <select value={universe?.id ?? 'base'} onChange={(e) => { setChanged({}); setReport(null); go(null); void switchUniverse?.(e.target.value); }}>{universes.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
        )}
        <span><b>{rows.length - missing.length}</b> of {rows.length} have a picture</span>
        <span className="pic-actions">
          <button className="h-btn ghost" disabled={!!busy} onClick={() => pick(true, true)}>Import a folder</button>
          <button className="h-btn ghost" disabled={!!busy} onClick={() => pick(false, true)}>Import files</button>
          <button className="h-btn ghost" onClick={() => downloadText('missing-portraits.txt', missing.map((r, i) => `${i + 1}. ${r.name} (${r.job}, fame ${Math.round(r.fame)})`).join('\n'))}>Save the missing list</button>
        </span>
      </div>
      <p className="sub">Name files after people ("First Last.jpg"); they are matched and cropped for you. {isDesktop ? <>Kept in <code>Documents/Studio Head/Mods/my-pictures</code>, on top of any other pack.</> : 'Kept in this browser, on top of any other pack.'}</p>
      {busy && <p className="ed-note" role="status">{busy}</p>}
      {note && <p className="ed-note" role="status">{note}</p>}
      {report && (
        <div className="ed-note pic-report" role="status">
          <b>{report.length - failed.length} matched, {failed.length} not.</b> <button className="link" onClick={() => setReport(null)}>Close</button>
          {failed.length > 0 && <ul>{failed.map((m, i) => <li key={i}><b>{m.file}</b>: {m.name ? `${m.name}, ` : ''}{m.why}</li>)}</ul>}
        </div>
      )}
      <div className="pic-grid">
        <aside className="pic-list">
          <div className="pic-tools">
            <input type="search" placeholder="Search names" aria-label="Search names" value={q} onChange={(e) => setQ(e.target.value)} />
            <select aria-label="Show" value={show} onChange={(e) => { setShow(e.target.value as Show); go(null); }}><option value="missing">missing</option><option value="have">have one</option><option value="all">everyone</option></select>
          </div>
          <ul>{shown.map((r) => <li key={r.key}><button className={r.key === cur?.key ? 'on' : ''} onClick={() => go(r.key)}><span>{has(r) ? '✓ ' : ''}{r.name}</span><small>{Math.round(r.fame)}</small></button></li>)}{more && <li>{more}</li>}</ul>
        </aside>
        {cur ? (
          <section className="pic-one">
            <div className="pic-frame">
              {img ? <canvas ref={canvas} aria-label="The new picture" /> : now ? <img src={now} alt="" /> : now === null ? <div className="pic-empty">No picture</div> : cur.person.portrait ? <Portrait person={cur.person} size={240} /> : <div className="pic-empty">Paste a picture (Ctrl+V)<br />or drop one here</div>}
            </div>
            <div className="pic-side">
              <h2>{cur.name}</h2>
              <p className="sub">{cur.job}, fame {Math.round(cur.fame)}, born {cur.person.birthYear}{typeof cur.person.ext?.photo === 'string' && now === undefined ? ` · ${cur.person.ext.photo}` : ''}</p>
              <p>Find one: <a href={`https://commons.wikimedia.org/w/index.php?ns6=1&search=${search}`} target="_blank" rel="noreferrer">free photos</a> · <a href={`https://www.bing.com/images/search?q=${search}`} target="_blank" rel="noreferrer">image search</a></p>
              {img && (
                <div className="pic-crop">
                  <label>Zoom <input type="range" min={1} max={4} step={0.02} value={crop.zoom} onChange={(e) => setCrop({ ...crop, zoom: Number(e.target.value) })} /></label>
                  <label>Left to right <input type="range" min={0} max={1} step={0.01} value={crop.x} onChange={(e) => setCrop({ ...crop, x: Number(e.target.value) })} /></label>
                  <label>Up and down <input type="range" min={0} max={1} step={0.01} value={crop.y} onChange={(e) => setCrop({ ...crop, y: Number(e.target.value) })} /></label>
                </div>
              )}
              <div className="pic-buttons">
                <button className="h-btn sim" disabled={!img || !!busy} onClick={() => void save()}>Save and next (Enter)</button>
                <button className="h-btn ghost" onClick={next}>Skip (→)</button>
                <button className="h-btn ghost" onClick={() => pick(false, false)}>Choose a file</button>
                {has(cur) && !img && <button className="h-btn ghost" onClick={() => void drop()}>Don't use this picture</button>}
              </div>
            </div>
          </section>
        ) : <p className="h-empty">{show === 'missing' ? 'Everyone has a picture.' : 'Nobody matches.'}</p>}
      </div>
    </div>
  );
}
