import { useEffect, useState } from 'react';
import { askText } from '../components/AskDialog';
import { firstStartYear, lettersSetting, type AgentLetters, difficultyOf, submissionsSetting, type Difficulty, type LoadResult, type SaveListing, type Submissions } from '../../../engine';
import { money } from '../game/format';
import { FolderButtons, useFolders } from '../components/FolderButtons';
import { DEFAULT_OPTIONS, STOP_KINDS, useOptions, type AutosaveEvery, type TextSize } from '../game/options';
import { ctxOf, useGame } from '../game/store';
import { desktop, isDesktop } from '../platform/desktop';
import { GAME_TITLE } from '../../../platform/title';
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
    { label: 'Pictures', go: () => g.setScreen('pictures') },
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
          <div className="mm-continue">
            <div className="h-kicker mm-kicker">Continue loads</div>
            <SaveCard save={g.autosave} />
          </div>
        ) : (
          <div className="mm-card">
            <div className="h-kicker">Welcome</div>
            <h2>Run a movie studio, from {g.base ? firstStartYear(g.base) : 1985} on.</h2>
            <p className="sub">Start with New Game. The game saves as you play.</p>
          </div>
        )}
        {g.saveNotes.length > 0 && <ul className="save-notes">{g.saveNotes.map((n) => <li key={n}>{n}</li>)}</ul>}
        <p className="mm-mods sub">
          {g.universe?.rules ? `${g.universe.name} · ` : ''}{loaded.length === 1 ? 'Base pack only' : `${loaded.length} packs loaded`}
          {contested > 0 && ` · ${contested} mod conflict${contested > 1 ? 's' : ''}`}
          {' · '}{res.db ? `${Object.keys(res.db.actors).length} actors, ${Object.keys(res.db.studios).length} studios` : ''}
        </p>
      </aside>
    </div>
  );
}

/** Load Game: every save, grouped by game, newest first. */
export function LoadScreen() {
  const g = useGame();
  const confirmDelete = useOptions((o) => o.confirmOverwrite);
  const [sel, setSel] = useState<string | null>(null);
  useEffect(() => { void g.refreshSaves(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const doImport = async () => {
    const text = await pickTextFile();
    if (text !== null) await g.importSave(text);
  };
  // Group by game, games ordered by their newest save.
  const games = new Map<string, SaveListing[]>();
  for (const s of g.saves) {
    const id = s.summary?.gameId ?? s.slot;
    (games.get(id) ?? games.set(id, []).get(id)!).push(s);
  }
  const chosen = g.saves.find((s) => s.slot === sel);
  return (
    <div className="menu-page load">
      <div className="menu-head"><h1>Load game</h1><button className="h-btn ghost" onClick={() => g.setScreen('menu')}>Back to the menu</button></div>
      {g.saveNotes.length > 0 && <ul className="save-notes">{g.saveNotes.map((n) => <li key={n}>{n}</li>)}</ul>}
      {!g.saves.length && <p className="sub">No saved games yet.</p>}
      <div className="load-grid">
        <div>
          {[...games.entries()].map(([id, saves]) => {
            const top = saves[0]!.summary;
            return (
              <section key={id} className="load-game">
                <h2>{top?.studioName ?? saves[0]!.label}</h2>
                <table className="ig-films">
                  <thead><tr><th>Save</th><th>Year</th><th>Week</th><th>Cash</th><th>Films</th><th>Saved</th><th /></tr></thead>
                  <tbody>
                    {saves.map((s) => (
                      <tr key={s.slot} className={`link ${sel === s.slot ? 'on' : ''}`} onClick={() => setSel(s.slot)}>
                        <td><b>{saveName(s)}</b></td>
                        <td>{s.summary?.year ?? '—'}</td>
                        <td>{s.summary?.week ?? '—'}</td>
                        <td className={(s.summary?.cash ?? 0) < 0 ? 'bad' : ''}>{s.summary ? money(s.summary.cash) : '—'}</td>
                        <td>{s.summary?.films ?? '—'}</td>
                        <td className="sub">{s.savedAt ? new Date(s.savedAt).toLocaleString() : '—'}</td>
                        <td className="load-actions" onClick={(e) => e.stopPropagation()}>
                          <button className="primary" onClick={() => void g.loadSlot(s.slot)}>Load</button>
                          <button onClick={() => void g.exportSave(s.slot).then((f) => f && downloadText(f.name, f.text))}>Export</button>
                          <button onClick={() => {
                            if (confirmDelete && !confirm(`Delete this save?\n\n${s.summary?.studioName ?? ''} · ${saveName(s)} · ${s.label}\n\nThis can't be undone.`)) return;
                            void g.deleteSlot(s.slot);
                          }}>Delete</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            );
          })}
        </div>
        {chosen && <SaveCard save={chosen} />}
      </div>
      <p className="row" style={{ justifyContent: "flex-start" }}><button className="link" onClick={() => void doImport()}>Load a save file…</button> <FolderButtons className="link" /></p>
    </div>
  );
}

/** What the player called a save, or which autosave it is. */
export function saveName(s: SaveListing): string {
  const k = s.summary?.kind;
  if (k === 'named') return s.summary!.name ?? s.label;
  if (k === 'imported') return 'Imported file';
  return 'Autosave';
}

/** The full card for a save: what Continue or Load will bring back. */
function SaveCard({ save }: { save: SaveListing }) {
  const s = save.summary;
  return (
    <aside className="mm-card load-card">
      <div className="h-kicker">{saveName(save)}</div>
      <h2>{s?.studioName ?? save.label}</h2>
      {s && <p><b>Week {s.week}, {s.year}</b> · cash <b className={s.cash < 0 ? 'bad' : ''}>{money(s.cash)}</b> · {s.films} film{s.films === 1 ? '' : 's'} released</p>}
      {s?.headline && <p className="load-headline">“{s.headline}”</p>}
      <p className="sub">{save.label}{save.savedAt && ` · saved ${new Date(save.savedAt).toLocaleString()}`}</p>
    </aside>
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
        <label className="opt-row"><input type="checkbox" checked={o.confirmOverwrite} onChange={(e) => o.set({ confirmOverwrite: e.target.checked })} /> Ask before deleting or replacing a save</label>
      </section>
      <GameSettings />
      {folders && (
        <section>
          <h2>Folders</h2>
          <p className="opt-row">Saves: <code>{folders.saves}</code></p>
          <p className="opt-row">Mods: <code>{folders.mods}</code></p>
          <p className="row" style={{ justifyContent: "flex-start" }}><FolderButtons /></p>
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

/** Settings that belong to the running game (kept in its save), shown only while a game is open. */
function GameSettings() {
  const g = useGame();
  const ctx = ctxOf(g);
  if (!ctx || !g.save) return null;
  const now = submissionsSetting(ctx, g.save);
  return (
    <section>
      <h2>This game</h2>
      <div className="opt-row">Script submissions{' '}
        {([['on', 'On'], ['focus', 'Our kind of picture only'], ['off', 'Off']] as [Submissions, string][]).map(([v, l]) => (
          <label key={v} style={{ marginLeft: 12 }}><input type="radio" name="subs" checked={now === v} onChange={() => g.setSubmissionsMode(v)} /> {l}</label>
        ))}
      </div>
      <p className="sub">Off clears the desk; you can still commission scripts from the development lane.</p>
      <div className="opt-row">Agents write{' '}
        {([['often', 'Often'], ['normal', 'Now and then'], ['off', 'Never']] as [AgentLetters, string][]).map(([v, l]) => (
          <label key={v} style={{ marginLeft: 12 }}><input type="radio" name="agents" checked={lettersSetting(g.save!) === v} onChange={() => g.setAgentLettersMode(v)} /> {l}</label>
        ))}
      </div>
      <p className="opt-row">Difficulty: <b>{diffLabel(difficultyOf(ctx.cfg, g.save.settings))}</b> <span className="sub">(set when the game began)</span></p>
    </section>
  );
}

function diffLabel(d: Difficulty): string {
  const name = d.preset === 'custom' ? 'Custom' : d.preset[0]!.toUpperCase() + d.preset.slice(1);
  return [name, d.freePlay ? 'Free Play' : '', d.jobSecurity ? 'job security' : ''].filter(Boolean).join(' · ');
}

/** Credits: the game, then every loaded pack's author and version. */
export function CreditsScreen({ res }: { res: LoadResult }) {
  const g = useGame();
  const packs = res.packs.filter((p) => p.status === 'loaded').sort((a, b) => a.order - b.order);
  return (
    <div className="menu-page credits">
      <div className="menu-head"><h1>Credits</h1><button className="h-btn ghost" onClick={() => g.setScreen('menu')}>Back to the menu</button></div>
      <section>
        <h2>{GAME_TITLE}</h2>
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
        <button className="mm-btn" onClick={async () => {
          const name = await askText('Name this save:', `${g.save ? `Week ${g.save.date.week}, ${g.save.date.year}` : ''}`, 'Save');
          if (!name) return;
          const clash = g.saves.some((s) => s.summary?.gameId === g.save?.saveSeed && s.summary?.kind === 'named' && s.summary.name === name);
          if (clash && !confirm(`Replace your save called "${name}"?`)) return;
          void g.saveAs(name).then(() => g.setOverlay(null));
        }}>Save as…</button>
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
