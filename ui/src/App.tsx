import { useEffect, useState } from 'react';
import { loadPacks, type LoadResult } from '../../engine';
import { packSource } from './platform/desktop';
import { ModListScreen } from './screens/ModListScreen';
import { DatabaseScreen } from './screens/DatabaseScreen';
import { PlayScreen } from './play/PlayScreen';
import { Hub } from './hub/Hub';
import { useGame } from './game/store';

type Tab = 'hub' | 'play' | 'database' | 'mods';

/** Names of the packs with errors, as the player knows them (mod folder names, without the "mods:" prefix). */
function brokenPacks(res: LoadResult): string[] {
  return [...new Set(res.issues.filter((i) => i.severity === 'error').map((i) => (i.pack || 'packs').replace(/^mods:/, '')))];
}

export function App() {
  const [res, setRes] = useState<LoadResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('hub');

  useEffect(() => {
    loadPacks(packSource).then((r) => { setRes(r); useGame.getState().init(r); }, (e) => setError(String(e)));
  }, []);

  const contested = res?.conflicts.filter((c) => c.contested).length ?? 0;
  const errors = res?.issues.filter((i) => i.severity === 'error').length ?? 0;

  return (
    <div className="app">
      <header className="topbar">
        <div className="logo">STUDIO<span>HEAD</span></div>
        <nav>
          <button className={tab === 'hub' ? 'on' : ''} onClick={() => setTab('hub')}>Studio</button>
          <button className={tab === 'play' ? 'on' : ''} onClick={() => setTab('play')} title="The step 5 one-film wizard, kept until the hub replaces it">Film desk (old)</button>
          <button className={tab === 'database' ? 'on' : ''} onClick={() => setTab('database')}>Database</button>
          <button className={tab === 'mods' ? 'on' : ''} onClick={() => setTab('mods')}>
            Mods {contested + errors > 0 && <span className="badge">{contested + errors}</span>}
          </button>
        </nav>
        <div className="build">v0.1 · step 5b build</div>
      </header>
      <main>
        {error && <div className="panel error">Failed to load packs: {error}</div>}
        {!res && !error && <div className="panel">Loading packs…</div>}
        {res && errors > 0 && tab !== 'mods' && (
          <div className="mod-alert" role="alert">
            {errors === 1 ? 'A pack has an error' : `Packs have ${errors} errors`}: {brokenPacks(res).join(', ')}. The broken parts were skipped and the rest of the game loaded.
            {' '}<button className="link" onClick={() => setTab('mods')}>See the Mods screen</button>
          </div>
        )}
        {res && tab === 'hub' && <Hub />}
        {res && tab === 'play' && <PlayScreen />}
        {res && tab === 'database' && <DatabaseScreen res={res} />}
        {res && tab === 'mods' && <ModListScreen res={res} />}
      </main>
    </div>
  );
}
