import { useEffect } from 'react';
import { boardMood, filmCap, filmsInProgress, openIncidents } from '../../../engine';
import { ctxOf, useGame, type HubView } from '../game/store';

interface Page {
  key: string;
  label: string;
  view?: HubView;
  /** Views that belong to this page, so it stays lit while they're open. */
  covers?: HubView['kind'][];
}

/** The game's pages, in order: number keys 1 to 9 and 0 open them. Pages without a view aren't built yet. */
const PAGES: Page[] = [
  { key: '1', label: 'Studio', view: { kind: 'hub' }, covers: ['event'] },
  { key: '2', label: 'Talent', view: { kind: 'talent' }, covers: ['person', 'agents'] },
  { key: '3', label: 'Projects', view: { kind: 'projects' }, covers: ['greenlight', 'commission', 'campaign', 'results'] },
  { key: '4', label: 'Industry', view: { kind: 'industry' }, covers: ['studio'] },
  { key: '5', label: 'Finances', view: { kind: 'finances' } },
  { key: '6', label: 'Board', view: { kind: 'board' } },
  { key: '7', label: 'Calendar', view: { kind: 'calendar' } },
  { key: '8', label: 'News and gossip', view: { kind: 'news' } },
  { key: '9', label: 'History', view: { kind: 'records' } },
  { key: '0', label: 'Database', view: { kind: 'database' } },
];

/** The way around the game: every page, always in reach, with what needs attention beside it. */
export function Sidebar({ alerts }: { alerts: number }) {
  const g = useGame();
  const ctx = ctxOf(g);
  const save = g.save;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useGame.getState();
      if (s.overlay || (e.target as HTMLElement | null)?.closest('input, select, textarea')) return;
      if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); s.back(); return; }
      if (e.altKey && e.key === 'ArrowRight') { e.preventDefault(); s.forward(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const page = PAGES.find((p) => p.key === e.key);
      if (page?.view) s.setView(page.view);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!ctx || !save) return null;
  const decisions = save.slate.reduce((n, p) => n + openIncidents(save, p).length, 0);
  const notes: Record<string, { text: string; hot?: boolean } | undefined> = {
    Projects: decisions ? { text: `${decisions} to decide`, hot: true } : { text: `${filmsInProgress(save.slate)}/${filmCap(ctx, ctx.db.studios[save.studioId])}` },
    Talent: save.shortlist?.length ? { text: `★ ${save.shortlist.length}` } : undefined,
    Finances: save.cash < 0 || (save.finance?.debt ?? 0) > 0 ? { text: save.cash < 0 ? 'overdrawn' : 'in debt', hot: true } : undefined,
    Board: save.board?.thinIce ? { text: 'thin ice', hot: true } : save.board && !save.board.goals.length && save.board.proposed.length ? { text: 'strike one', hot: true } : save.board ? { text: boardMood(save.board.confidence) } : undefined,
  };
  const lit = (p: Page) => p.view?.kind === g.view.kind || !!p.covers?.includes(g.view.kind);
  return (
    <aside className="sidebar">
      <div className="logo">STUDIO<span>HEAD</span></div>
      <div className="side-history">
        <button onClick={g.back} disabled={!g.past.length} title="Back (Alt+Left)" aria-label="Back">←</button>
        <button onClick={g.forward} disabled={!g.future.length} title="Forward (Alt+Right)" aria-label="Forward">→</button>
      </div>
      <nav aria-label="Pages">
        {PAGES.map((p) => {
          const note = notes[p.label];
          return (
            <button key={p.key} className={lit(p) ? 'on' : ''} disabled={!p.view} aria-current={lit(p) ? 'page' : undefined}
              title={p.view ? `${p.label} (${p.key})` : `${p.label}: not built yet`} onClick={() => p.view && g.setView(p.view)}>
              <kbd>{p.key}</kbd><span className="side-label">{p.label}</span>
              {note && p.view && <span className={`side-note ${note.hot ? 'hot' : ''}`}>{note.text}</span>}
              {!p.view && <span className="side-note">soon</span>}
            </button>
          );
        })}
      </nav>
      <nav className="side-foot" aria-label="Game">
        <button className={g.view.kind === 'mods' ? 'on' : ''} title="Mods" onClick={() => g.setView({ kind: 'mods' })}>
          <kbd>◆</kbd><span className="side-label">Mods</span>{alerts > 0 && <span className="badge">{alerts}</span>}
        </button>
        <button onClick={() => g.setOverlay('menu')} title="Save, load, options, main menu (Esc)"><kbd>≡</kbd><span className="side-label">Menu</span></button>
      </nav>
    </aside>
  );
}
