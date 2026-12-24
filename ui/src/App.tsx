import { Guide } from './hub/Guide';
import { useEffect, useState, useCallback } from 'react';
import { loadPacks, type LoadResult } from '../../engine';
import { freshPackSource, packSource } from './platform/desktop';
import { ModListScreen } from './screens/ModListScreen';
import { DatabaseScreen } from './screens/DatabaseScreen';
import { EditorScreen } from './screens/EditorScreen';
import { PicturesScreen } from './screens/PicturesScreen';
import { NewGameScreen } from './screens/NewGameScreen';
import { CreditsScreen, GameMenu, LoadScreen, MainMenu, OptionsScreen } from './screens/MenuScreens';
import { Hub } from './hub/Hub';
import { CommandBar, TopBar } from './hub/Shell';
import { useGame } from './game/store';
import { SkinScope } from './design/theme';
import { AskHost } from './components/AskDialog';

/** Names of the packs with errors, as the player knows them (mod folder names, without the "mods:" prefix). */
function brokenPacks(res: LoadResult): string[] {
  return [...new Set(res.issues.filter((i) => i.severity === 'error').map((i) => (i.pack || 'packs').replace(/^mods:/, '')))];
}

export function App() {
  const [res, setRes] = useState<LoadResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const view = useGame((g) => g.view.kind);
  const setView = useGame((g) => g.setView);
  const screen = useGame((g) => g.screen);
  const setScreen = useGame((g) => g.setScreen);
  const overlay = useGame((g) => g.overlay);
  const setOverlay = useGame((g) => g.setOverlay);

  const loadUniverse = useCallback(async (universe: string) => {
    const r = await loadPacks(freshPackSource(), { universe });
    setRes(r);
    useGame.getState().init(r);
  }, []);
  useEffect(() => {
    loadPacks(packSource).then((r) => { setRes(r); useGame.getState().init(r); useGame.setState({ switchUniverse: loadUniverse }); }, (e) => setError(String(e)));
  }, [loadUniverse]);
  // The menu opens in the universe Continue leads to, so its star, studios and names belong together.
  const lastPlayed = useGame((g) => g.autosave?.summary?.universe);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (settled || !lastPlayed || screen !== 'menu') return;
    setSettled(true);
    const { universe, universes } = useGame.getState();
    const id = universes.find((u) => u.name === lastPlayed)?.id;
    if (id && id !== universe?.id) void loadUniverse(id);
  }, [lastPlayed, settled, screen, loadUniverse]);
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
  const reload = () => loadUniverse(useGame.getState().universe?.id ?? 'base');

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
          {screen === 'editor' && <EditorScreen key={res.universe?.id} res={res} onBack={back} onSaved={reload} />}
          {screen === 'pictures' && <PicturesScreen res={res} onBack={back} onSaved={reload} />}
          <AskHost />
        </SkinScope></main>
      </div>
    );
  }

  return (
    <div className="app playing">
      <div><TopBar alerts={contested + errors} /><Guide /></div>
      <main key={view}>
        {errors > 0 && view !== 'mods' && (
          <div className="mod-alert" role="alert">
            {errors === 1 ? 'A pack has an error' : `Packs have ${errors} errors`}: {brokenPacks(res).join(', ')}. The broken parts were skipped and the rest of the game loaded.
            {' '}<button className="link" onClick={() => setView({ kind: 'mods' })}>See the Mods screen</button>
          </div>
        )}
        {view === 'database' ? <DatabaseScreen res={res} /> : view === 'mods' ? <ModListScreen res={res} /> : <Hub />}
      </main>
      <CommandBar />
      {overlay && <SkinScope className="overlay-scope">{overlay === 'menu' ? <GameMenu /> : <div className="overlay"><div className="overlay-page"><OptionsScreen onClose={() => setOverlay('menu')} /></div></div>}</SkinScope>}
      <SkinScope className="overlay-scope"><AskHost /></SkinScope>
    </div>
  );
}
