import { useEffect } from 'react';
import type { LoadResult } from '../../../engine';
import { FolderButtons, useFolders } from '../components/FolderButtons';
import { DEFAULT_OPTIONS, STOP_KINDS, useOptions, type AutosaveEvery, type TextSize } from '../game/options';
import { useGame } from '../game/store';
import { desktop, isDesktop } from '../platform/desktop';
import { downloadText, pickTextFile } from '../platform/download';

/** The first screen: TEW-style buttons on the left, the save Continue would load on the right. */
export function MainMenu({ res, brokenMods }: { res: LoadResult; brokenMods: string[] }) {
  const g = useGame();
  const loaded = res.packs.filter((p) => p.status === 'loaded');
  const contested = res.conflicts.filter((c) => c.contested).length;
  const items: { label: string; go: () => void; disabled?: boolean; hint?: string }[] = [
    { label: 'Continue', go: () => void g.continueSave(), disabled: !g.autosave, hint: g.autosave ? undefined : 'No saved game yet' },
    { label: 'New Game', go: () => g.setScreen('new') },
    { label: 'Load Game', go: () => g.setScreen('load') },
    { label: 'Database editor', go: () => g.setScreen('editor') },
    { label: 'Mods', go: () => g.setScreen('mods') },
    { label: 'Options', go: () => g.setScreen('options') },
    { label: 'Credits', go: () => g.setScreen('credits') },
  ];
  if (isDesktop) items.push({ label: 'Quit', go: () => void desktop!.quit() });
  return (
    <div className="main-menu">
      <nav className="mm-buttons">
        <div className="mm-logo">STUDIO<span>HEAD</span></div>
        {items.map((it) => (
          <button key={it.label} className="mm-btn" onClick={it.go} disabled={it.disabled} title={it.hint}>{it.label}</button>
        ))}
        {brokenMods.length > 0 && (
          <p className="mm-alert">Broken mod{brokenMods.length > 1 ? 's' : ''}: {brokenMods.join(', ')}. <button className="link" onClick={() => g.setScreen('mods')}>See Mods</button></p>
        )}
      </nav>
      <aside className="mm-side">
        {g.autosave ? (
          <div className="mm-card">
            <div className="h-kicker">Continue</div>
            <h2>{g.autosave.label}</h2>
            {g.autosave.savedAt && <p className="sub">Saved {new Date(g.autosave.savedAt).toLocaleString()}</p>}
          </div>
        ) : (
          <div className="mm-card">
            <div className="h-kicker">Welcome</div>
            <h2>Run a movie studio, from 1985 on.</h2>
            <p className="sub">Start with New Game. The game saves as you play.</p>
          </div>
        )}
        {g.saveNotes.length > 0 && <ul className="save-notes">{g.saveNotes.map((n) => <li key={n}>{n}</li>)}</ul>}
        <p className="mm-mods sub">
          {loaded.length === 1 ? 'Base pack only' : `${loaded.length} packs loaded`}
          {contested > 0 && ` · ${contested} mod conflict${contested > 1 ? 's' : ''}`}
          {' · '}{res.db ? `${Object.keys(res.db.actors).length} actors, ${Object.keys(res.db.studios).length} studios` : ''}
        </p>
      </aside>
    </div>
  );
}

/** Load Game (step 1 of the menu: the one save slot; save slots arrive in step 2). */
export function LoadScreen() {
  const g = useGame();
  const doImport = async () => {
    const text = await pickTextFile();
    if (text === null) return;
    if (g.autosave && !confirm(`Load this file?\n\nIt replaces your saved game:\n${g.autosave.label}`)) return;
    await g.importSave(text);
  };
  return (
    <div className="menu-page">
      <div className="menu-head"><h1>Load game</h1><button className="h-btn ghost" onClick={() => g.setScreen('menu')}>Back to the menu</button></div>
      {g.autosave ? (
        <div className="continue">
          <div><b>{g.autosave.label}</b>{g.autosave.savedAt && <span className="sub"> · saved {new Date(g.autosave.savedAt).toLocaleString()}</span>}</div>
          <div className="continue-actions">
            <button onClick={() => void g.exportSave().then((f) => f && downloadText(f.name, f.text))}>Export</button>
            <button className="primary" onClick={() => void g.continueSave()}>Load</button>
          </div>
        </div>
      ) : <p className="sub">No saved games yet.</p>}
      {g.saveNotes.length > 0 && <ul className="save-notes">{g.saveNotes.map((n) => <li key={n}>{n}</li>)}</ul>}
      <p><button className="link" onClick={() => void doImport()}>Load a save file…</button> <FolderButtons className="link" /></p>
    </div>
  );
}

/** Options: per computer, never in saves. */
export function OptionsScreen({ onClose }: { onClose: () => void }) {
  const o = useOptions();
  const folders = useFolders();
  return (
    <div className="menu-page options">
      <div className="menu-head"><h1>Options</h1><button className="h-btn ghost" onClick={onClose}>Done</button></div>
      <section>
        <h2>“Sim until something needs me” stops for</h2>
        {STOP_KINDS.map((k) => (
          <label key={k.kind} className="opt-row">
            <input type="checkbox" checked={o.stops[k.kind] !== false} onChange={(e) => o.set({ stops: { ...o.stops, [k.kind]: e.target.checked } })} />
            <b>{k.label}</b> <span className="sub">{k.note}</span>
          </label>
        ))}
        <p className="sub">It always stops after a year at most.</p>
      </section>
      <section>
        <h2>Autosave</h2>
        {([['week', 'Every week'], ['month', 'Every 4 weeks'], ['key', 'Only at key moments']] as [AutosaveEvery, string][]).map(([v, l]) => (
          <label key={v} className="opt-row"><input type="radio" name="autosave" checked={o.autosave === v} onChange={() => o.set({ autosave: v })} /> {l}</label>
        ))}
        <p className="sub">Key moments always save: a new game, a greenlight, an opening, final results, a new year, and leaving for the menu.</p>
      </section>
      <section>
        <h2>Interface</h2>
        <div className="opt-row">Text size{' '}
          {([['small', 'Small'], ['normal', 'Normal'], ['large', 'Large']] as [TextSize, string][]).map(([v, l]) => (
            <label key={v} style={{ marginLeft: 12 }}><input type="radio" name="text" checked={o.textSize === v} onChange={() => o.set({ textSize: v })} /> {l}</label>
          ))}
        </div>
        <label className="opt-row"><input type="checkbox" checked={o.confirmOverwrite} onChange={(e) => o.set({ confirmOverwrite: e.target.checked })} /> Ask before replacing a saved game</label>
      </section>
      {folders && (
        <section>
          <h2>Folders</h2>
          <p className="opt-row">Saves: <code>{folders.saves}</code></p>
          <p className="opt-row">Mods: <code>{folders.mods}</code></p>
          <p><FolderButtons /></p>
        </section>
      )}
      <section>
        <h2>Tutorial</h2>
        <p className="sub">The first-film tutorial arrives with step 9.</p>
      </section>
      <p><button className="link" onClick={() => { if (confirm('Put every option back to its default?')) o.reset(); }}>Reset to defaults</button>
        {JSON.stringify(DEFAULT_OPTIONS) === JSON.stringify({ stops: o.stops, autosave: o.autosave, textSize: o.textSize, confirmOverwrite: o.confirmOverwrite }) && <span className="sub"> (all defaults)</span>}</p>
    </div>
  );
}

/** Credits: the game, then every loaded pack's author and version. */
export function CreditsScreen({ res }: { res: LoadResult }) {
  const g = useGame();
  const packs = res.packs.filter((p) => p.status === 'loaded').sort((a, b) => a.order - b.order);
  return (
    <div className="menu-page credits">
      <div className="menu-head"><h1>Credits</h1><button className="h-btn ghost" onClick={() => g.setScreen('menu')}>Back to the menu</button></div>
      <section>
        <h2>STUDIO HEAD</h2>
        <p className="sub">Working title. A movie studio simulation in the tradition of the great management sims.</p>
        <p>Every actor, director, studio, film, franchise, critic and publisher in the base universe is fictional. Any resemblance to real people or films is a coincidence.</p>
        <p className="sub">Built with TypeScript, React, Vite, Zustand, Zod and Electron.</p>
      </section>
      <section>
        <h2>Content packs</h2>
        <table className="ig-films">
          <thead><tr><th>Pack</th><th>Version</th><th>Author</th><th>About</th></tr></thead>
          <tbody>
            {packs.map((p) => (
              <tr key={p.dir}><td><b>{p.manifest.name}</b></td><td>{p.manifest.version}</td><td>{p.manifest.author ?? '—'}</td><td className="sub">{p.manifest.description ?? ''}</td></tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

/** The in-game menu (studio bar's Menu button, or Esc). */
export function GameMenu() {
  const g = useGame();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') g.setOverlay(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [g]);
  const leave = (then: () => void) => { void g.quit(); then(); };
  return (
    <div className="overlay" onClick={() => g.setOverlay(null)}>
      <div className="game-menu" onClick={(e) => e.stopPropagation()}>
        <h2>Menu</h2>
        <button className="mm-btn" onClick={() => { g.saveNow(); g.setOverlay(null); }}>Save</button>
        <button className="mm-btn" onClick={() => void g.exportSave().then((f) => f && downloadText(f.name, f.text))}>Export save</button>
        <button className="mm-btn" onClick={() => leave(() => g.setScreen('load'))}>Load Game</button>
        <button className="mm-btn" onClick={() => g.setOverlay('options')}>Options</button>
        <button className="mm-btn" onClick={() => leave(() => g.setScreen('menu'))}>Main menu</button>
        {isDesktop && <button className="mm-btn" onClick={() => void g.quit().then(() => desktop!.quit())}>Quit</button>}
        <button className="link" onClick={() => g.setOverlay(null)}>Back to the game</button>
        <p className="sub">The game is saved when you leave.</p>
      </div>
    </div>
  );
}
