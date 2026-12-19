import { useEffect, useState } from 'react';
import { loadPacks, type LoadResult } from '../../engine';
import { freshPackSource, packSource } from './platform/desktop';
import { ModListScreen } from './screens/ModListScreen';
import { DatabaseScreen } from './screens/DatabaseScreen';
import { EditorScreen } from './screens/EditorScreen';
import { NewGameScreen } from './screens/NewGameScreen';
import { CreditsScreen, GameMenu, LoadScreen, MainMenu, OptionsScreen } from './screens/MenuScreens';
import { Hub } from './hub/Hub';
import { useGame } from './game/store';
import { SkinScope } from './design/theme';
import { AskHost } from './components/AskDialog';

type Tab = 'hub' | 'database' | 'mods';

/** Names of the packs with errors, as the player knows them (mod folder names, without the "mods:" prefix). */
function brokenPacks(res: LoadResult): string[] {
  return [...new Set(res.issues.filter((i) => i.severity === 'error').map((i) => (i.pack || 'packs').replace(/^mods:/, '')))];
}

export function App() {
  const [res, setRes] = useState<LoadResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('hub');
  const screen = useGame((g) => g.screen);
  const setScreen = useGame((g) => g.setScreen);
  const overlay = useGame((g) => g.overlay);
  const setOverlay = useGame((g) => g.setOverlay);

  useEffect(() => {
    loadPacks(packSource).then((r) => { setRes(r); useGame.getState().init(r); }, (e) => setError(String(e)));
  }, []);
  // A new game always opens on the studio office.
  useEffect(() => { if (screen === 'game') setTab('hub'); }, [screen]);
  // Esc opens the in-game menu.
  useEffect(() => {
    if (screen !== 'game') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || useGame.getState().overlay) return;
      if ((e.target as HTMLElement | null)?.closest('input, select, textarea')) return;
      setOverlay('menu');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, setOverlay]);

  if (error) return <div className="app"><main><div className="panel error">Failed to load packs: {error}</div></main></div>;
  if (!res) return <div className="app"><main><div className="panel">Loading packs…</div></main></div>;

  const contested = res.conflicts.filter((c) => c.contested).length;
  const errors = res.issues.filter((i) => i.severity === 'error').length;
  const back = () => setScreen('menu');
  /** Load every pack again (after the editor saves a mod), so menus and new games see it. */
  const reload = async () => {
    const r = await loadPacks(freshPackSource());
    setRes(r);
    useGame.getState().init(r);
  };

  if (screen !== 'game') {
    return (
      <div className="app menu-app">
        <main><SkinScope className="menu-scope">
          {screen === 'menu' && <MainMenu res={res} brokenMods={brokenPacks(res)} />}
          {screen === 'new' && <NewGameScreen />}
          {screen === 'load' && <LoadScreen />}
          {screen === 'options' && <OptionsScreen onClose={back} />}
          {screen === 'credits' && <CreditsScreen res={res} />}
          {screen === 'mods' && (
            <div className="menu-page"><div className="menu-head"><h1>Mods</h1><button className="h-btn ghost" onClick={back}>Back to the menu</button></div><ModListScreen res={res} /></div>
          )}
          {screen === 'editor' && <EditorScreen res={res} onBack={back} onSaved={reload} />}
          <AskHost />
        </SkinScope></main>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="logo">STUDIO<span>HEAD</span></div>
        <nav>
          <button className={tab === 'hub' ? 'on' : ''} onClick={() => setTab('hub')}>Studio</button>
          <button className={tab === 'database' ? 'on' : ''} onClick={() => setTab('database')}>Database</button>
          <button className={tab === 'mods' ? 'on' : ''} onClick={() => setTab('mods')}>
            Mods {contested + errors > 0 && <span className="badge">{contested + errors}</span>}
          </button>
          <button onClick={() => setOverlay('menu')} title="Save, load, options, main menu (Esc)">Menu</button>
        </nav>
        <div className="build">v0.3 · step 7½ build</div>
      </header>
      <main>
        {errors > 0 && tab !== 'mods' && (
          <div className="mod-alert" role="alert">
            {errors === 1 ? 'A pack has an error' : `Packs have ${errors} errors`}: {brokenPacks(res).join(', ')}. The broken parts were skipped and the rest of the game loaded.
            {' '}<button className="link" onClick={() => setTab('mods')}>See the Mods screen</button>
          </div>
        )}
        {tab === 'hub' && <Hub />}
        {tab === 'database' && <DatabaseScreen res={res} />}
        {tab === 'mods' && <ModListScreen res={res} />}
      </main>
      {overlay && <SkinScope className="overlay-scope">{overlay === 'menu' ? <GameMenu /> : <div className="overlay"><div className="overlay-page"><OptionsScreen onClose={() => setOverlay('menu')} /></div></div>}</SkinScope>}
      <SkinScope className="overlay-scope"><AskHost /></SkinScope>
    </div>
  );
}
