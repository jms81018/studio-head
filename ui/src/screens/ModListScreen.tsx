import { COLLECTION_NAMES, type LoadResult } from '../../../engine';
import { MOD_DIR_PREFIX } from '../../../platform/desktop/bridge';
import { openFolder, useFolders } from '../components/FolderButtons';
import { isDesktop } from '../platform/desktop';

/** Where mods go, with buttons to open the folder and reload. */
function ModsFolder() {
  const folders = useFolders();
  if (!isDesktop) {
    return <p className="sub">The browser build loads the packs bundled with the game, plus mods made with the database editor (kept in this browser). Mods from a folder need the desktop build.</p>;
  }
  return (
    <div className="mods-folder">
      <div><div className="sub">Your mods folder</div><code>{folders?.mods ?? '…'}</code></div>
      <button onClick={() => openFolder('mods')}>Open mods folder</button>
      <button onClick={() => location.reload()} title="Load the packs again after changing a mod">Reload mods</button>
    </div>
  );
}

const fromModsFolder = (dir: string) => dir.startsWith(MOD_DIR_PREFIX);

/** Which packs loaded, in what order, and every record a later pack changed. */
export function ModListScreen({ res }: { res: LoadResult }) {
  const packs = [...res.packs].sort((a, b) => (a.order < 0 ? 999 : a.order) - (b.order < 0 ? 999 : b.order));
  const issues = res.issues.filter((i) => i.severity !== 'info');
  return (
    <div className="grid2">
      <section className="panel">
        <h2>Load order</h2>
        <ModsFolder />
        <table className="dense">
          <thead><tr><th>#</th><th>Pack</th><th>Version</th><th>Contents</th><th>Status</th></tr></thead>
          <tbody>
            {packs.map((p) => (
              <tr key={p.dir} className={p.status === 'skipped' ? 'dim' : ''}>
                <td>{p.order >= 0 ? p.order + 1 : '–'}</td>
                <td><b>{p.manifest.name}</b><div className="sub">{p.manifest.id} · by {p.manifest.author}{fromModsFolder(p.dir) ? ` · Mods/${p.dir.slice(MOD_DIR_PREFIX.length)}` : ''}</div></td>
                <td>{p.manifest.version}</td>
                <td className="sub">
                  {[
                    ...COLLECTION_NAMES.filter((c) => p.recordCounts[c]).map((c) => `${p.recordCounts[c]} ${c}`),
                    ...(p.pictures ? [`${p.pictures} pictures`] : []),
                    ...(p.patchCount ? [`${p.patchCount} patches`] : []),
                  ].join(', ').replace(/_/g, ' ') || '—'}
                </td>
                <td>{p.status === 'loaded' ? (p.neutralOnly ? 'Loaded: rules and word lists only' : 'Loaded') : `Skipped: ${p.skipReason}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="panel">
        <h2>Changes and conflicts</h2>
        {res.conflicts.length === 0 && <p className="sub">No pack changes any other pack’s records.</p>}
        <ul className="conflicts">
          {res.conflicts.map((c, i) => (
            <li key={i} className={c.contested ? 'contested' : ''}>
              <span className="tag">{c.contested ? 'CONFLICT' : c.kind}</span> {c.message}
              <div className="sub">winner: {c.winner} · overwritten: {c.overridden.join(', ') || '—'}</div>
            </li>
          ))}
        </ul>
        <h2>Issues</h2>
        {issues.length === 0 && <p className="sub">No errors or warnings.</p>}
        <ul className="issues">
          {issues.map((i, k) => (
            <li key={k} className={i.severity}>
              <span className="tag">{i.severity}</span> {[i.pack && fromModsFolder(i.pack) ? `Mods/${i.pack.slice(MOD_DIR_PREFIX.length)}` : i.pack, i.file, i.path].filter(Boolean).join(' › ')}: {i.message}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
