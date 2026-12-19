import { useState } from 'react';
import { convertMoney, FIRST_START_YEAR, LAST_START_YEAR, type Studio } from '../../../engine';
import { Stat } from '../components/bits';
import { money } from '../game/format';
import { useGame } from '../game/store';
import { useOptions } from '../game/options';

/**
 * New Game: start year, studio, difficulty (Normal until step 8), the mods this game will use,
 * then the world build with its progress bar.
 */
export function NewGameScreen() {
  const { base, packs, startStudio, building, setScreen, autosave } = useGame();
  const confirmOverwrite = useOptions((o) => o.confirmOverwrite);
  const [year, setYear] = useState(FIRST_START_YEAR);
  const [studioId, setStudioId] = useState<string | null>(null);
  if (!base) return null;

  if (building) {
    return (
      <div className="menu-page building">
        <h1>Writing the history books</h1>
        <p className="lede">Playing {FIRST_START_YEAR} to {building.target - 1} so your {building.target} has a past: every rival release, every casting, every newcomer.</p>
        <div className="build-bar"><div style={{ width: `${Math.round(building.progress * 100)}%` }} /></div>
        <p className="sub">Now in {building.year} · {Math.round(building.progress * 100)}%</p>
      </div>
    );
  }

  const cashIn = (s: Studio) => convertMoney(base.cfg, s.cash, base.currencyYears[s.id.split(':')[0]!] ?? base.cfg.economy.baseYear, year, 'productionCost');
  const studios = Object.values(base.db.studios);
  const chosen = studioId ? base.db.studios[studioId] : undefined;
  const loaded = packs.filter((p) => p.status === 'loaded').sort((a, b) => a.order - b.order);

  return (
    <div className="menu-page">
      <div className="menu-head">
        <h1>New game</h1>
        <button className="h-btn ghost" onClick={() => setScreen('menu')}>Back to the menu</button>
      </div>

      <section className="ng-step">
        <h2><span>1</span> When</h2>
        <p className="lede">
          It's March{' '}
          <select className="year-pick" value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Start year">
            {Array.from({ length: LAST_START_YEAR - FIRST_START_YEAR + 1 }, (_, i) => FIRST_START_YEAR + i).map((y) => <option key={y} value={y}>{y}</option>)}
          </select>.
          {year > FIRST_START_YEAR && <> The years since 1985 are played out first, so the business has a history (a few seconds).</>}
        </p>
      </section>

      <section className="ng-step">
        <h2><span>2</span> Your studio</h2>
        <div className="studios">
          {studios.map((s: Studio) => (
            <button key={s.id} className={`studio pickable ${studioId === s.id ? 'sel' : ''}`} onClick={() => setStudioId(s.id)}
              style={{ borderColor: s.colors.primary === '#111111' ? s.colors.secondary : s.colors.primary }}>
              <div className="studio-name" style={{ background: s.colors.primary, color: s.colors.secondary }}>{s.name}</div>
              <div className="sub">{s.tier.replace('_', '-')} · est. {s.founded}</div>
              <p className="bio">{s.bio}</p>
              <table className="kv"><tbody>
                <tr><td>Cash</td><td><b>{money(cashIn(s))}</b></td></tr>
                <tr><td>Prestige</td><td><Stat v={s.prestige} /></td></tr>
                <tr><td>Distribution</td><td>home <Stat v={s.distribution.domestic} /> abroad <Stat v={s.distribution.international} /></td></tr>
                <tr><td>Known for</td><td>{Object.keys(s.genreSpecialties).map((g) => base.db.genres[g]?.name).join(', ') || '—'}</td></tr>
              </tbody></table>
            </button>
          ))}
        </div>
      </section>

      <section className="ng-step">
        <h2><span>3</span> Difficulty</h2>
        <p className="sub">Normal. Difficulty presets and sliders arrive with step 8.</p>
      </section>

      <section className="ng-step">
        <h2><span>4</span> Content</h2>
        <p className="sub">This game uses {loaded.length === 1 ? 'the base pack only' : `${loaded.length} packs, in this order`}: {loaded.map((p) => `${p.manifest.name} ${p.manifest.version}`).join(' · ')}.
          {' '}<button className="link" onClick={() => setScreen('mods')}>Mods…</button></p>
      </section>

      <div className="next">
        <button className="primary big" disabled={!chosen} onClick={() => {
          if (!chosen) return;
          if (autosave && confirmOverwrite && !confirm(`Start a new game as ${chosen.name} in ${year}?\n\nThis replaces your saved game:\n${autosave.label}\n\nExport it first if you want to keep it.`)) return;
          void startStudio(chosen.id, year);
        }}>
          {chosen ? `Run ${chosen.shortName ?? chosen.name} from ${year}` : 'Pick a studio'}
        </button>
      </div>
    </div>
  );
}
