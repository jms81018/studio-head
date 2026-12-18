import { COLLECTION_NAMES, type LoadResult } from '../../../engine';

/** Which packs loaded, in what order, and every record a later pack changed. */
export function ModListScreen({ res }: { res: LoadResult }) {
  const packs = [...res.packs].sort((a, b) => (a.order < 0 ? 999 : a.order) - (b.order < 0 ? 999 : b.order));
  const issues = res.issues.filter((i) => i.severity !== 'info');
  return (
    <div className="grid2">
      <section className="panel">
        <h2>Load order</h2>
        <table className="dense">
          <thead><tr><th>#</th><th>Pack</th><th>Version</th><th>Contents</th><th>Status</th></tr></thead>
          <tbody>
            {packs.map((p) => (
              <tr key={p.dir} className={p.status === 'skipped' ? 'dim' : ''}>
                <td>{p.order >= 0 ? p.order + 1 : '–'}</td>
                <td><b>{p.manifest.name}</b><div className="sub">{p.manifest.id} · by {p.manifest.author}</div></td>
                <td>{p.manifest.version}</td>
                <td className="sub">
                  {[
                    ...COLLECTION_NAMES.filter((c) => p.recordCounts[c]).map((c) => `${p.recordCounts[c]} ${c}`),
                    ...(p.patchCount ? [`${p.patchCount} patches`] : []),
                  ].join(', ') || '—'}
                </td>
                <td>{p.status === 'loaded' ? 'Loaded' : `Skipped: ${p.skipReason}`}</td>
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
              <span className="tag">{i.severity}</span> {[i.pack, i.file, i.path].filter(Boolean).join(' › ')}: {i.message}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
