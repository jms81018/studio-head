import { useEffect, useMemo, useRef, useState } from 'react';
import { Portrait } from '../components/Portrait';
import { askText } from '../components/AskDialog';
import { firstStartYear, lettersSetting, type AgentLetters, difficultyOf, submissionsSetting, isWorking, personStatsAt, type Actor, type Difficulty, type LoadResult, type SimContext, type SaveListing, type Submissions } from '../../../engine';
import { Marquee } from '../design/Marquee';
import { logoUrl, Photo, StudioPlate } from '../design/art';
import { dateLabel, money, personName } from '../game/format';
import { FolderButtons, useFolders } from '../components/FolderButtons';
import { SHORTCUTS } from '../hub/Shell';
import { DEFAULT_OPTIONS, STOP_KINDS, useOptions, type AutosaveEvery, type TextSize } from '../game/options';
import { ctxOf, useGame } from '../game/store';
import { desktop, isDesktop } from '../platform/desktop';
import { assetUrl } from '../platform/globPackSource';
import { GAME_TITLE } from '../../../platform/title';
import { downloadText, pickTextFile } from '../platform/download';

/** The first screen: the marquee and buttons, a star's photo, and the save Continue would load. */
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
  const sum = g.autosave?.summary;
  const year = sum?.year ?? (g.base ? firstStartYear(g.base) : 1985);
  const famous = useMemo(() => famousIn(g.base, year), [g.base, year]);
  const star = useMemo(() => menuStar(res, famous, sum?.opening?.starId), [res, famous, sum?.opening?.starId]);
  const fromOpening = !!star && star.id === sum?.opening?.starId;
  // The newest save of every other game, so a second career is one click away.
  const others = [...new Map([...g.saves].reverse().map((s) => [s.summary?.gameId ?? s.slot, s])).values()].reverse().filter((s) => s.summary && s.summary.gameId !== sum?.gameId).slice(0, 4);
  return (
    <div className="main-menu">
      <div className="mm-left">
        <h1 className="mm-logo"><Marquee /></h1>
        <nav className="mm-buttons">
          {items.map((it) => (
            <button key={it.label} className={`mm-btn ${it.label === (g.autosave ? 'Continue' : 'New Game') ? 'go' : ''}`} onClick={it.go} disabled={it.disabled} title={it.hint}>{it.label}</button>
          ))}
        </nav>
        {others.length > 0 && (
          <section className="mm-others">
            <h3 className="bar">Your other games</h3>
            {others.map((s) => (
              <button key={s.slot} onClick={() => void g.loadSlot(s.slot)}><b>{s.summary!.studioName}</b><span>Week {s.summary!.week}, {s.summary!.year}</span><span>{money(s.summary!.cash)}</span></button>
            ))}
          </section>
        )}
        {brokenMods.length > 0 && (
          <p className="mm-alert">Broken mod{brokenMods.length > 1 ? 's' : ''}: {brokenMods.join(', ')}. <button className="link" onClick={() => g.setScreen('mods')}>See Mods</button></p>
        )}
        {g.saveNotes.length > 0 && <ul className="save-notes">{g.saveNotes.map((n) => <li key={n}>{n}</li>)}</ul>}
        <p className="mm-mods sub">
          {g.universe?.rules ? `${g.universe.name} · ` : ''}{loaded.length === 1 ? 'Base pack only' : `${loaded.length} packs loaded`}
          {contested > 0 && ` · ${contested} mod conflict${contested > 1 ? 's' : ''}`}
          {' · '}{res.db ? `${Object.keys(res.db.actors).length} actors, ${Object.keys(res.db.studios).length} studios` : ''}
        </p>
      </div>
      <div className="mm-star">
        <Photo person={star} year={year} />
        {star && <div className="mm-name">{personName(star)}<small>{fromOpening ? `Star of ‘${sum!.opening!.title}’` : 'Now showing'}</small></div>}
      </div>
      <aside className="mm-card">{g.autosave ? <ContinueCard save={g.autosave} /> : (
        <>
          <h3 className="bar">Welcome</h3>
          <p className="mm-title">Run a movie studio</p>
          <table className="kv"><tbody>
            <tr><td>Starts from</td><td><b>{g.base ? firstStartYear(g.base) : 1985}</b></td></tr>
            <tr><td>Studios to run</td><td><b>{res.db ? Object.keys(res.db.studios).length : '—'}</b></td></tr>
            <tr><td>Actors to sign</td><td><b>{res.db ? Object.keys(res.db.actors).length : '—'}</b></td></tr>
          </tbody></table>
          <p className="mm-text">Start with New Game. The game saves as you play.</p>
        </>
      )}<BiggestNames people={famous.filter((a) => a.id !== star?.id)} /></aside>
    </div>
  );
}

/** The actors who are working in a year, biggest draw first, as the database has them. */
function famousIn(ctx: SimContext | null, year: number): Actor[] {
  if (!ctx) return [];
  const date = { year, week: 1 };
  return Object.values(ctx.db.actors).filter((a) => isWorking(ctx.cfg, a, year))
    .map((a) => ({ a, draw: personStatsAt(ctx.cfg, a, date).stats.draw ?? 0 })).sort((x, y) => y.draw - x.draw).slice(0, 40).map((x) => x.a);
}

/** Whose photo fills the menu: the star of the last opening, else a different famous face each day, people with pictures first. */
function menuStar(res: LoadResult, famous: Actor[], starId?: string) {
  if (starId && res.db?.actors[starId]) return res.db.actors[starId];
  const pictured = famous.filter((a) => assetUrl(a.portrait));
  const pool = (pictured.length ? pictured : famous).slice(0, 20);
  return pool[Math.floor(Date.now() / 864e5) % Math.max(1, pool.length)];
}

/** What Continue brings back: the studio, the week, the money and the last opening. */
function ContinueCard({ save }: { save: SaveListing }) {
  const s = save.summary;
  const o = s?.opening;
  const base = useGame().base;
  const studio = s && base ? Object.values(base.db.studios).find((x) => x.name === s.studioName) : undefined;
  return (
    <>
      <h3 className="bar">Continue</h3>
      <p className="mm-title">{studio && s && logoUrl(studio, s) && <StudioPlate studio={studio} date={s} short className="logochip big" />}{s?.studioName ?? save.label}</p>
      {s && <table className="kv"><tbody>
        <tr><td>Date</td><td><b>{dateLabel({ year: s.year, week: s.week })} · week {s.week}</b></td></tr>
        <tr><td>Cash</td><td><b className={s.cash < 0 ? 'bad' : ''}>{money(s.cash)}</b></td></tr>
        {s.confidence !== undefined && <tr><td>Board confidence</td><td><b>{s.confidence}</b></td></tr>}
        <tr><td>Films released</td><td><b>{s.films}</b></td></tr>
        {s.making !== undefined && <tr><td>In production</td><td><b>{s.making || 'Nothing yet'}</b></td></tr>}
        {s.universe && <tr><td>Universe</td><td><b>{s.universe}</b></td></tr>}
      </tbody></table>}
      {o && <>
        <h3 className="bar">Last opening</h3>
        <p className="mm-title">{o.title}</p>
        <p className="mm-big">{money(o.weekend)}</p>
        <table className="kv"><tbody>
          <tr><td>Critics</td><td><b>{o.critics}</b></td></tr>
          <tr><td>Audiences</td><td><b>{o.audience}</b></td></tr>
        </tbody></table>
      </>}
      {s?.headline && <><h3 className="bar">In the trades</h3><p className="mm-text">{s.headline}</p></>}
      <p className="mm-text sub">{saveName(save)}{save.savedAt && ` · saved ${new Date(save.savedAt).toLocaleString()}`}</p>
    </>
  );
}

/** The database's most famous actors, in whatever room is left under the card. */
function BiggestNames({ people }: { people: Actor[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [rows, setRows] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setRows(Math.floor(el.clientHeight / 50)));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return (
    <section className="mm-names">
      <h3 className="bar">Biggest names</h3>
      <div ref={box}>{people.slice(0, rows).map((a) => <div key={a.id} className="mm-who"><Portrait person={a} size={36} /><b>{personName(a)}</b></div>)}</div>
    </section>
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
    <aside className="load-card">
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
        <label className="opt-row">Before one of our films opens{' '}
          <select value={o.beforeOpening} onChange={(e) => o.set({ beforeOpening: Number(e.target.value) as 0 })}>{([[0, 'don’t stop'], [1, '1 week ahead'], [2, '2 weeks ahead'], [4, '4 weeks ahead'], [8, '8 weeks ahead']] as const).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="opt-row">Small trouble on set{' '}
          <select value={o.leaveUnder} disabled={o.stops.production === false} onChange={(e) => o.set({ leaveUnder: Number(e.target.value) })}>{([[0, 'always ask me'], [100000, 'leave it if every answer costs under $100K'], [250000, 'leave it if every answer costs under $250K'], [1000000, 'leave it if every answer costs under $1M']] as const).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select> <span className="sub">the line producer decides; you can still step in within the week</span></label>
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
        <label className="opt-row"><input type="checkbox" checked={o.contrast} onChange={(e) => o.set({ contrast: e.target.checked })} /> High contrast <span className="sub">brighter lines and small text</span></label>
        <label className="opt-row"><input type="checkbox" checked={o.still} onChange={(e) => o.set({ still: e.target.checked })} /> Keep still <span className="sub">no moving bars, and the news line at the top doesn’t change by itself</span></label>
        <label className="opt-row"><input type="checkbox" checked={o.confirmOverwrite} onChange={(e) => o.set({ confirmOverwrite: e.target.checked })} /> Ask before deleting or replacing a save</label>
      </section>
      <section>
        <h2>Keys</h2>
        <table className="ig-films opt-keys"><tbody>{SHORTCUTS.map(([k, what]) => <tr key={k}><td><kbd>{k}</kbd></td><td>{what}</td></tr>)}</tbody></table>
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
        <h2>Guide</h2>
        <label className="opt-row"><input type="checkbox" checked={o.guide} onChange={(e) => o.set({ guide: e.target.checked })} /> Talk me through my first film <span className="sub">a line at the top of the screen, in any game without a finished film</span></label>
      </section>
      <p><button className="link" onClick={() => { if (confirm('Put every option back to its default?')) o.reset(); }}>Reset to defaults</button>
        {(Object.keys(DEFAULT_OPTIONS) as (keyof typeof DEFAULT_OPTIONS)[]).every((k) => JSON.stringify(DEFAULT_OPTIONS[k]) === JSON.stringify(o[k])) && <span className="sub"> (all defaults)</span>}</p>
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
