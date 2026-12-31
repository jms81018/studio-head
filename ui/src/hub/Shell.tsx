import { useOptions } from '../game/options';
import { logoUrl, StudioPlate } from '../design/art';
import { useEffect, useMemo, useState } from 'react';
import { absWeek, boardMood, committedSpend, filmsInProgress, filmCap, ledgerProfit, moneyOwed, nextPayment, fromAbsWeek, openIncidents, tvOn } from '../../../engine';
import { useSkin } from '../design/theme';
import { dateLabel, money } from '../game/format';
import { useTalentFilter } from './Talent';
import { ctxOf, useGame, type HubView } from '../game/store';

interface Page {
  key: string;
  label: string;
  view?: HubView;
  /** Views that belong to this page, so it stays lit while they're open. */
  covers?: HubView['kind'][];
}

/** The game's pages, in order: number keys 1 to 9 and 0 open them, and - opens Awards. */
const PAGES: Page[] = [
  { key: '1', label: 'Studio', view: { kind: 'hub' }, covers: ['event'] },
  { key: '2', label: 'Talent', view: { kind: 'talent' }, covers: ['person', 'agents', 'characters', 'deals'] },
  { key: '3', label: 'Projects', view: { kind: 'projects' }, covers: ['greenlight', 'commission', 'campaign', 'results', 'shows', 'universe'] },
  { key: '4', label: 'Industry', view: { kind: 'industry' }, covers: ['studio'] },
  { key: '5', label: 'Finances', view: { kind: 'finances' } },
  { key: '6', label: 'Board', view: { kind: 'board' } },
  { key: '7', label: 'Calendar', view: { kind: 'calendar' } },
  { key: '8', label: 'News and gossip', view: { kind: 'news' } },
  { key: '9', label: 'History', view: { kind: 'records' } },
  { key: '-', label: 'Awards', view: { kind: 'awards' }, covers: ['ceremony'] },
  { key: '0', label: 'Database', view: { kind: 'database' } },
];

/** For the list in Options. */
export const SHORTCUTS: [string, string][] = [
  ...PAGES.map((p) => [p.key, p.label] as [string, string]), ['N', 'Next week'], ['S', 'Sim until something needs me'], ['Alt + ←', 'Back'], ['Alt + →', 'Forward'], ['Esc', 'Menu'],
];

/** What's true wherever you are: the studio, the date, the money, the board, and the smaller commands. */
export function TopBar({ alerts }: { alerts: number }) {
  const g = useGame();
  const ctx = ctxOf(g);
  const save = g.save;
  if (!ctx || !save) return null;
  const studio = ctx.db.studios[save.studioId]!;
  const year = save.ledger.find((l) => l.year === save.date.year);
  const profit = year ? ledgerProfit(year) : 0;
  const debt = save.finance?.debt ?? 0;
  const b = save.board, next = nextPayment(save), below = save.over ? 0 : save.finance?.weeksBelow ?? 0;
  const tool = (label: string, go: () => void, on = false, title?: string) => <button className={on ? 'on' : ''} onClick={go} title={title}>{label}</button>;
  return (
    <header className="topbar">
      <div className="tb-line">
        <span className="tb-studio" style={{ borderLeftColor: studio.colors.primary === '#111111' ? studio.colors.secondary : studio.colors.primary }}>{logoUrl(studio, save.date) && <StudioPlate studio={studio} date={save.date} short className="logochip" />}{studio.name}</span>
        <b>{dateLabel(save.date)} · week {save.date.week}</b>
        <span title="Money in the bank today"><span>Cash</span><b className={save.cash < 0 ? 'bad' : ''}>{money(save.cash)}</b>{below > 0 && <small className="tb-next bad" title="The studio goes under if cash stays below zero that long">{ctx.cfg.difficulty.bankruptWeeks - below} wk to get above zero</small>}</span>
        <span title={`Ticket, home video and TV money still to come from our films.${next ? ` Next: ${money(next.amount)} on ${dateLabel(fromAbsWeek(next.week))}.` : ''}`}><span>Owed to us</span><b>{money(moneyOwed(save))}</b>{next && <small className="tb-next">next {dateLabel(fromAbsWeek(next.week)).replace(/,.*/, '')}</small>}</span>
        <span title="Advertising we have promised but not paid yet"><span>Still to pay</span><b>{money(committedSpend(save))}</b></span>
        {debt > 0 && <span title="The credit line pays out by itself when cash runs short, and is paid back as money comes in"><span>Owed the bank</span><b className="bad">{money(debt)}</b></span>}
        <span title="Money in less money out this year. A film's costs land when you greenlight it; its income comes months later, so most years start in the red."><span>{save.date.year} profit</span><b className={profit < 0 ? 'bad' : ''}>{money(profit)}</b></span>
        {b && b.proposed.length > 0 && <button className="tb-board" onClick={() => g.setView({ kind: 'board' })}>Board: {boardMood(b.confidence)}, {b.confidence}</button>}
      </div>
      <div className="tb-tools">
        {g.last && g.last.weeks > 1 && <span className="tb-note">{g.last.weeks} weeks went by.{g.last.reason ? ` Stopped for: ${g.last.reason}.` : ''}</span>}
        <Wire />
        <nav aria-label="Commands">
          {tool('Greenlight a film', () => { g.setPhase('pitch'); g.setView({ kind: 'greenlight' }); }, g.view.kind === 'greenlight')}
          {tool('Commission a script', () => g.setView({ kind: 'commission' }), g.view.kind === 'commission')}
          {tvOn(ctx) && tool('Shows', () => g.setView({ kind: 'shows' }), g.view.kind === 'shows')}
          {tool('Universe', () => g.setView({ kind: 'universe' }), g.view.kind === 'universe')}
          {tool('You', () => g.setView({ kind: 'player' }), g.view.kind === 'player', save.player?.name ?? 'Your profile')}
          {tool('Characters', () => g.setView({ kind: 'characters' }), g.view.kind === 'characters')}
          {tool('Agents', () => g.setView({ kind: 'agents' }), g.view.kind === 'agents')}
          {tool(`Shortlist${save.shortlist?.length ? ` (${save.shortlist.length})` : ''}`, () => { useTalentFilter.setState({ starred: true, q: '', free: false }); g.setView({ kind: 'talent' }); })}
          {tool(`Mods${alerts ? ` (${alerts})` : ''}`, () => g.setView({ kind: 'mods' }), g.view.kind === 'mods')}
          {tool('Menu', () => g.setOverlay('menu'), false, 'Save, load, options, main menu (Esc)')}
        </nav>
      </div>
    </header>
  );
}

/** The latest headlines, one at a time, each cut to fit beside the commands. */
function Wire() {
  const g = useGame();
  const skin = useSkin();
  const still = useOptions((o) => o.still);
  const items = useMemo(() => {
    const now = g.save ? absWeek(g.save.date) : 0;
    return g.world.chronicle.weekly.filter((e) => e.kind === 'headline' && now - absWeek(e.date) < 4).reverse().slice(0, 14).map((e) => e.text);
  }, [g.world, g.save]);
  const [at, setAt] = useState(0);
  useEffect(() => {
    setAt(0);
    if (items.length < 2 || still) return;
    const t = setInterval(() => setAt((n) => n + 1), 7000);
    return () => clearInterval(t);
  }, [items, still]);
  if (!items.length || !skin) return <span style={{ flex: 1 }} />;
  const line = items[at % items.length]!;
  return <div className="h-wire" aria-label="News wire"><b>{skin.trade.name}</b><button type="button" onClick={() => g.setView({ kind: 'news' })} title={line}>{line}</button></div>;
}

/** The way around the game: every page in one row, always in reach, then time. */
export function CommandBar() {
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
      if (!s.save?.over && (e.key === 'n' || e.key === 's') && !e.repeat) { if (e.key === 'n') s.nextWeek(); else s.simUntil(); return; }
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
    <footer className="cmd">
      <button onClick={g.back} disabled={!g.past.length} title="Back (Alt+Left)" aria-label="Back">←</button>
      <button onClick={g.forward} disabled={!g.future.length} title="Forward (Alt+Right)" aria-label="Forward">→</button>
      <nav aria-label="Pages">
        {PAGES.map((p) => {
          const note = notes[p.label];
          return (
            <button key={p.key} className={lit(p) ? 'on' : ''} aria-current={lit(p) ? 'page' : undefined} title={`${p.label} (${p.key})${note ? `: ${note.text}` : ''}`} onClick={() => { if (p.view?.kind === 'talent') useTalentFilter.setState({ starred: false }); if (p.view) g.setView(p.view); }}>
              {p.label}{note?.hot && <span className="side-note" aria-label={note.text}>!</span>}
            </button>
          );
        })}
      </nav>
      <button className="week" onClick={g.nextWeek} disabled={!!save.over} title="N">Next week</button>
      <button className="go" onClick={g.simUntil} disabled={!!save.over} title="S">Sim until something needs me</button>
    </footer>
  );
}
