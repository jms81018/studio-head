import { useEffect, useState } from 'react';
import { loadPacks, type LoadResult } from '../../engine';
import { globPackSource } from './platform/globPackSource';
import { ModListScreen } from './screens/ModListScreen';
import { DatabaseScreen } from './screens/DatabaseScreen';

type Tab = 'database' | 'mods';

export function App() {
  const [res, setRes] = useState<LoadResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('database');

  useEffect(() => {
    loadPacks(globPackSource).then(setRes, (e) => setError(String(e)));
  }, []);

  const contested = res?.conflicts.filter((c) => c.contested).length ?? 0;
  const errors = res?.issues.filter((i) => i.severity === 'error').length ?? 0;

  return (
    <div className="app">
      <header className="topbar">
        <div className="logo">STUDIO<span>HEAD</span></div>
        <nav>
          <button className={tab === 'database' ? 'on' : ''} onClick={() => setTab('database')}>Database</button>
          <button className={tab === 'mods' ? 'on' : ''} onClick={() => setTab('mods')}>
            Mods {contested + errors > 0 && <span className="badge">{contested + errors}</span>}
          </button>
        </nav>
        <div className="build">v0.1 · step 2 dev build</div>
      </header>
      <main>
        {error && <div className="panel error">Failed to load packs: {error}</div>}
        {!res && !error && <div className="panel">Loading packs…</div>}
        {res && tab === 'database' && <DatabaseScreen res={res} />}
        {res && tab === 'mods' && <ModListScreen res={res} />}
      </main>
    </div>
  );
}
