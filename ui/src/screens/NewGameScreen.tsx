import { useOptions } from '../game/options';
import { logoUrl, StudioPlate } from '../design/art';
import { useMemo, useState } from 'react';
import { scarceRules, applyScenarios, decisionLine, scenarioIssues, distributorCut, convertMoney, defaultBalance, firstStartYear, lastStartYear, monthOf, presetDifficulty, startWeek, type Difficulty, type SimContext, type WorldHistory, type Studio, type Submissions } from '../../../engine';
import { Stat } from '../components/bits';
import { money } from '../game/format';
import { useGame } from '../game/store';
import { WhoAreYou, type Who } from './WhoAreYou';

/**
 * New Game: start year, studio, difficulty (Normal until step 8), the mods this game will use,
 * then the world build with its progress bar.
 */
export function NewGameScreen() {
  const guide = useOptions((o) => o.guide);
  const { base, packs, startStudio, building, setScreen, universe, universes, switchUniverse } = useGame();
  const first = base ? firstStartYear(base) : 1985;
  const last = base ? lastStartYear(base) : 2025;
  const [pickedYear, setYear] = useState<number | null>(null);
  const year = pickedYear ?? first;
  const [studioId, setStudioId] = useState<string | null>(null);
  const [subs, setSubs] = useState<Submissions | null>(null);
  const [diff, setDiff] = useState<Difficulty>(() => presetDifficulty(defaultBalance, 'normal'));
  const [rights, setRights] = useState<'on' | 'off'>('on');
  const [pd, setPd] = useState<'follow' | 'freeze'>('follow');
  const [history, setHistory] = useState<WorldHistory>('realistic');
  const [who, setWho] = useState<Who | undefined>();
  const [picked, setPicked] = useState<string[]>([]);
  const scenarios = useMemo(() => (base ? scenarioCards(base, year) : []), [base, year]);
  if (!base) return null;
  const chosenScenarios = picked.filter((id) => scenarios.some((s) => s.id === id));
  const clashes = scenarioIssues(base, chosenScenarios);

  if (building) {
    return (
      <div className="menu-page building">
        <h1>Writing the history books</h1>
        <p className="lede">Playing {first} to {building.target - 1} so your {building.target} has a past: every rival release, every casting, every newcomer.</p>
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
        <h2><span>1</span> Universe</h2>
        {universes.map((u) => (
          <label key={u.id} className="opt-row"><input type="radio" name="universe" checked={universe?.id === u.id}
            onChange={() => { setYear(null); setStudioId(null); setPicked([]); void switchUniverse?.(u.id); }} /> <b>{u.name}</b> <span className="sub">{u.description}</span></label>
        ))}
        {universes.length < 2 && <p className="sub">A mod that replaces the whole universe shows up here once it's in your mods folder.</p>}
      </section>

      <section className="ng-step">
        <h2><span>2</span> When</h2>
        <p className="lede">
          It's {monthOf({ year, week: startWeek(base) }).split(' ')[0]}{' '}
          <select className="year-pick" value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Start year">
            {Array.from({ length: last - first + 1 }, (_, i) => first + i).map((y) => <option key={y} value={y}>{y}</option>)}
          </select>.
          {year > first && <> The years since {first} are played out first, so the business has a history (a few seconds).</>}
        </p>
      </section>

      <section className="ng-step">
        <h2><span>3</span> Who are you?</h2>
        <WhoAreYou key={`${universe?.id}${year}`} year={year} onChange={(p, studio) => { setWho(p); if (studio && !studioId) setStudioId(studio); }} />
      </section>

      <section className="ng-step">
        <h2><span>4</span> Your studio</h2>
        <div className="studios">
          {studios.map((s: Studio) => (
            <button key={s.id} className={`studio pickable ${studioId === s.id ? 'sel' : ''}`} onClick={() => setStudioId(s.id)}
              style={{ borderColor: s.colors.primary === '#111111' ? s.colors.secondary : s.colors.primary }}>
              <StudioPlate studio={s} date={{ year, week: 1 }} className="studio-name" />{logoUrl(s, { year, week: 1 }) && <b>{s.name}</b>}
              <div className="sub">{s.tier.replace('_', '-')} · est. {s.founded}</div>
              <p className="bio">{s.bio}</p>
              <table className="kv"><tbody>
                <tr><td>Cash</td><td><b>{money(cashIn(s))}</b></td></tr>
                <tr><td>Prestige</td><td><Stat v={s.prestige} /></td></tr>
                <tr><td>Distribution</td><td>home <Stat v={s.distribution.domestic} /> abroad <Stat v={s.distribution.international} /></td></tr>
                {s.producer?.releasedBy && <tr><td>Released by</td><td>{base.db.studios[s.producer.releasedBy]?.shortName ?? base.db.studios[s.producer.releasedBy]?.name}, for {Math.round(distributorCut(base, s) * 100)}% of the income</td></tr>}
                <tr><td>Known for</td><td>{Object.keys(s.genreSpecialties).map((g) => base.db.genres[g]?.name).join(', ') || '—'}</td></tr>
              </tbody></table>
            </button>
          ))}
        </div>
      </section>

      <section className="ng-step">
        <h2><span>5</span> What if…</h2>
        {scenarios.length === 0 && <p className="sub">{year > first ? `Scenarios start in ${first}.` : 'No scenarios in this universe yet. A mod can add some.'}</p>}
        {scenarios.map((s) => (
          <label key={s.id} className="opt-row"><input type="checkbox" checked={picked.includes(s.id)}
            onChange={(e) => setPicked(e.target.checked ? [...picked, s.id] : picked.filter((x) => x !== s.id))} /> <b>{s.name}</b> <span className="sub">{s.about}</span>
            <span className="sub ng-changes">{s.lines.join(' ')}</span></label>
        ))}
        {clashes.map((c) => <p key={c} className="ng-clash" role="alert">{c} Untick one of them.</p>)}
        {base.cfg.boxOffice.plannedFilms?.enabled && base.cfg.boxOffice.plannedFilms.drift.enabled && Object.keys(base.db.planned_films).length > 0 && ([['historical', 'Historical', 'rivals stay close to what really happened, until you interfere'], ['realistic', 'Realistic', 'about 1 in 5 of their films goes differently'], ['chaos', 'Chaos', 'more than half do; every save is another planet']] as [WorldHistory, string, string][]).map(([v, l, n]) => (
          <label key={v} className="opt-row"><input type="radio" name="history" checked={history === v} onChange={() => setHistory(v)} /> <b>{l}</b> <span className="sub">{n}</span></label>
        ))}
        {scenarios.length > 0 && <p className="sub">Pick any, or none to start from the world as it was. Changed films get new results, rolled for this game.</p>}
      </section>

      <section className="ng-step">
        <h2><span>6</span> Scripts</h2>
        {([['on', 'Scripts arrive on the desk', 'about 7 in 10 in the kinds of picture your studio is known for'], ['focus', 'Only our kind of picture', 'every script that arrives fits the studio'], ['off', 'Off', 'nothing arrives unasked; you commission every script']] as [Submissions, string, string][]).map(([v, l, n]) => (
          <label key={v} className="opt-row"><input type="radio" name="subs" checked={(subs ?? chosen?.submissions ?? 'on') === v} onChange={() => setSubs(v)} /> <b>{l}</b> <span className="sub">{n}</span></label>
        ))}
        <p className="sub">You can always commission a script to order, and change this later in Options.</p>
      </section>

      <section className="ng-step">
        <h2><span>7</span> Difficulty</h2>
        <DifficultyPicker value={diff} onChange={setDiff} scarce={!!scarceRules(base)} />
      </section>

      <section className="ng-step">
        <h2><span>8</span> Character rights</h2>
        {([['on', 'On', 'a character needs their owner\u2019s permission; other studios\u2019 characters are locked'], ['off', 'Off', 'any studio can use any character, for the whole game']] as ['on' | 'off', string, string][]).map(([v, l, n]) => (
          <label key={v} className="opt-row"><input type="radio" name="rights" checked={rights === v} onChange={() => setRights(v)} /> <b>{l}</b> <span className="sub">{n}</span></label>
        ))}
        <h3>Public domain</h3>
        {([['follow', 'Follow the law', 'old works become free for everyone on their real dates; what was added later stays owned'], ['freeze', 'Freeze', 'nothing new becomes free after your start']] as ['follow' | 'freeze', string, string][]).map(([v, l, n]) => (
          <label key={v} className="opt-row"><input type="radio" name="public" disabled={rights === 'off'} checked={pd === v} onChange={() => setPd(v)} /> <b>{l}</b> <span className="sub">{n}</span></label>
        ))}
        {rights === 'off' && <p className="sub">With character rights off, this makes no difference.</p>}
      </section>

      <section className="ng-step">
        <h2><span>9</span> Content</h2>
        <p className="sub">This game uses {loaded.length === 1 ? 'the base pack only' : `${loaded.length} packs, in this order`}: {loaded.map((p) => `${p.manifest.name} ${p.manifest.version}`).join(' · ')}.
          {' '}<button className="link" onClick={() => setScreen('mods')}>Mods…</button></p>
      </section>

      <div className="next">
        <label className="opt-row"><input type="checkbox" checked={guide} onChange={(e) => useOptions.getState().set({ guide: e.target.checked })} /> Talk me through my first film</label>
        <button className="primary big" disabled={!chosen || clashes.length > 0} onClick={() => chosen && void startStudio(chosen.id, year, { ...(subs ? { submissions: subs } : {}), difficulty: diff, scenarios: chosenScenarios, history, characterRights: rights, publicDomain: pd, ...(who ? { player: who } : {}) })}>
          {chosen ? `Run ${chosen.shortName ?? chosen.name} from ${year}` : 'Pick a studio'}
        </button>
      </div>
    </div>
  );
}

/** The scenarios that can start a game in this year, each with what it changes in plain words. */
function scenarioCards(base: SimContext, year: number) {
  if (year !== firstStartYear(base)) return [];
  const slate = base.cfg.boxOffice.plannedFilms?.enabled;
  return Object.values(base.db.scenarios).filter((s) => (s.startYear ?? year) === year).flatMap((s) => {
    // While planned films are switched off, a scenario about them would change nothing.
    if (!slate && !s.changes.some((c) => c.do === 'owner' || base.db.films[c.film])) return [];
    const lines = (applyScenarios(base, [s.id], year, 'preview')?.log ?? []).map(decisionLine);
    return lines.length ? [{ id: s.id, name: s.name, about: s.about, lines }] : [];
  });
}

const PRESET_NOTES: Record<'easy' | 'normal' | 'hard', string> = {
  easy: 'More cash, fewer rival releases, fewer things going wrong, a patient board that never fires you, a generous bank.',
  normal: 'The game as balanced. The bank lends when cash runs short, the board bails you out once, and fires you only after a year on thin ice.',
  hard: 'Less cash, more rivals, more trouble on set, an impatient board that fires you at zero confidence, and no bank: eight weeks in the red is the end.',
};

/** Presets plus every slider (Custom), Free Play and job security. */
function DifficultyPicker({ value, onChange, scarce }: { value: Difficulty; onChange: (d: Difficulty) => void; scarce: boolean }) {
  const set = (patch: Partial<Difficulty>) => onChange({ ...value, ...patch, preset: 'custom' });
  const pick = (p: 'easy' | 'normal' | 'hard') => onChange(presetDifficulty(defaultBalance, p, { freePlay: value.freePlay, jobSecurity: value.jobSecurity }));
  const radios = <K extends keyof Difficulty>(key: K, opts: [Difficulty[K], string][]) => (
    <span>{opts.map(([v, l]) => (
      <label key={String(v)} style={{ marginRight: 10 }}><input type="radio" name={String(key)} checked={(value[key] ?? (key === 'stars' ? 'usual' : undefined)) === v} onChange={() => set({ [key]: v } as Partial<Difficulty>)} /> {l}</label>
    ))}</span>
  );
  return (
    <div className="ng-diff">
      <div className="opt-row">
        {(['easy', 'normal', 'hard'] as const).map((p) => (
          <button key={p} className={`h-btn ${value.preset === p ? 'primary' : 'ghost'}`} onClick={() => pick(p)}>{p[0]!.toUpperCase() + p.slice(1)}</button>
        ))}
        <span className="sub" style={{ marginLeft: 10 }}>{value.preset === 'custom' ? 'Custom: your own mix below.' : PRESET_NOTES[value.preset]}{scarce && value.stars === 'scarce' ? ' Fewer big names too: stars sell fewer tickets and cost less, and great directors are rare.' : ''}</span>
      </div>
      <details>
        <summary>Custom settings</summary>
        <table className="kv"><tbody>
          <tr><td>Starting cash</td><td>{radios('cash', [[0.5, '×½'], [0.75, '×¾'], [1, 'as usual'], [1.5, '×1½'], [2, '×2']])}</td></tr>
          <tr><td>Rival releases</td><td>{radios('rivals', [['low', 'fewer'], ['normal', 'usual'], ['high', 'more']])}</td></tr>
          <tr><td>Random events</td><td>{radios('events', [[0.5, 'rare'], [0.75, 'fewer'], [1, 'usual'], [1.25, 'more'], [1.5, 'many']])}</td></tr>
          <tr><td>Scandals</td><td>{radios('scandals', [['off', 'none'], ['normal', 'usual'], ['high', 'more']])} <span className="sub">walk-outs and feuds on set</span></td></tr>
          <tr><td>Board patience</td><td>{radios('patience', [['patient', 'patient'], ['normal', 'usual'], ['impatient', 'impatient']])}</td></tr>
          <tr><td>Firing</td><td>{radios('firing', [['never', 'never'], ['warned', 'after a warning year'], ['zero', 'at zero confidence']])}</td></tr>
          <tr><td>Safety net</td><td>{radios('net', [['big', 'generous bank'], ['standard', 'bank and one bailout'], ['none', 'none']])}</td></tr>
          <tr><td>Hidden stats</td><td>{radios('hiddenStats', [['wide', 'harder to read'], ['normal', 'usual'], ['narrow', 'easier'], ['shown', 'shown']])}</td></tr>
          {scarce && <tr><td>Stars</td><td>{radios('stars', [['usual', 'usual'], ['scarce', 'scarce']])} <span className="sub">scarce: stars sell fewer tickets and cost less, and great directors are rare</span></td></tr>}
        </tbody></table>
      </details>
      <label className="opt-row"><input type="checkbox" checked={value.jobSecurity} onChange={(e) => onChange({ ...value, jobSecurity: e.target.checked })} /> <b>Job security</b> <span className="sub">the board never fires you, whatever the difficulty (the bank still can)</span></label>
      <label className="opt-row"><input type="checkbox" checked={value.freePlay} onChange={(e) => onChange({ ...value, freePlay: e.target.checked })} /> <b>Free Play</b> <span className="sub">no board goals and no firing; the bank and its bailout are always there</span></label>
    </div>
  );
}
