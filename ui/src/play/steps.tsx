import { useMemo, useState } from 'react';
import { FolderButtons } from '../components/FolderButtons';
import { isDesktop } from '../platform/desktop';
import {
  actorOptions, beatOptions, castRoles, directorOptions, draftPlan, greenlightCosts, greenlightProblems, releaseWeeks, suggestedMarketing,
  convertMoney, FIRST_START_YEAR, LAST_START_YEAR,
  type ActorOption, type Booking, type CastSlot, type Studio,
} from '../../../engine';
import { Portrait } from '../components/Portrait';
import { Poster, RangeBar, Stat } from '../components/bits';
import { dateLabel, money, personName, seasonLabel } from '../game/format';
import { ctxOf, useGame } from '../game/store';
import { downloadText, pickTextFile } from '../platform/download';

const scopeLabel = (s: number) => (s < 0.75 ? 'Small' : s < 1.25 ? 'Standard' : s < 1.75 ? 'Big' : 'Epic');
const gradeClass = (g: string) => (g.startsWith('A') ? 'hi' : g.startsWith('B') ? 'mid' : g.startsWith('C') ? 'lo' : 'vlo');

// ─── Studio ─────────────────────────────────────────────────────────────────

export function StudioStep() {
  const { base, startStudio, autosave, continueSave, saveNotes, importSave, building } = useGame();
  const [year, setYear] = useState(FIRST_START_YEAR);
  if (!base) return null;
  const start = (s: Studio) => {
    if (autosave && !confirm(`Start a new game as ${s.name} in ${year}?\n\nThis replaces your saved game:\n${autosave.label}\n\nExport it first if you want to keep it.`)) return;
    void startStudio(s.id, year);
  };
  if (building) {
    return (
      <div className="building">
        <h1>Writing the history books</h1>
        <p className="lede">Playing {FIRST_START_YEAR} to {building.target - 1} so your {building.target} has a past: every rival release, every casting, every newcomer.</p>
        <div className="build-bar"><div style={{ width: `${Math.round(building.progress * 100)}%` }} /></div>
        <p className="sub">Now in {building.year} · {Math.round(building.progress * 100)}%</p>
      </div>
    );
  }
  const cashIn = (s: Studio) => convertMoney(base.cfg, s.cash, base.currencyYears[s.id.split(':')[0]!] ?? base.cfg.economy.baseYear, year, 'productionCost');
  const doImport = async () => {
    const text = await pickTextFile();
    if (text === null) return;
    if (autosave && !confirm(`Load this file?\n\nIt replaces your saved game:\n${autosave.label}`)) return;
    await importSave(text);
  };
  const studios = Object.values(base.db.studios);
  return (
    <div>
      {autosave && (
        <div className="continue">
          <div>
            <div className="sub">Saved game</div>
            <b>{autosave.label}</b>
            {autosave.savedAt && <span className="sub"> · saved {new Date(autosave.savedAt).toLocaleString()}</span>}
          </div>
          <div className="continue-actions">
            <ExportButton />
            <button className="primary" onClick={() => void continueSave()}>Continue</button>
          </div>
        </div>
      )}
      {saveNotes.length > 0 && <ul className="save-notes">{saveNotes.map((n) => <li key={n}>{n}</li>)}</ul>}
      <h1>{autosave ? 'Or start a new studio' : 'Choose your studio'}</h1>
      <p className="lede">
        It's March{' '}
        <select className="year-pick" value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Start year">
          {Array.from({ length: LAST_START_YEAR - FIRST_START_YEAR + 1 }, (_, i) => FIRST_START_YEAR + i).map((y) => <option key={y} value={y}>{y}</option>)}
        </select>. Pick the lot you'll run. Each has its own cash, reach and reputation.
        {year > FIRST_START_YEAR && <> The years since 1985 are played out first, so the business has a history (a few seconds).</>}
      </p>
      <div className="studios">
        {studios.map((s: Studio) => (
          <div key={s.id} className="studio pickable" style={{ borderColor: s.colors.primary === '#111111' ? s.colors.secondary : s.colors.primary }}>
            <div className="studio-name" style={{ background: s.colors.primary, color: s.colors.secondary }}>{s.name}</div>
            <div className="sub">{s.tier.replace('_', '-')} · est. {s.founded}</div>
            <p className="bio">{s.bio}</p>
            <table className="kv"><tbody>
              <tr><td>Cash</td><td><b>{money(cashIn(s))}</b></td></tr>
              <tr><td>Prestige</td><td><Stat v={s.prestige} /></td></tr>
              <tr><td>Distribution</td><td>home <Stat v={s.distribution.domestic} /> abroad <Stat v={s.distribution.international} /></td></tr>
              <tr><td>Known for</td><td>{Object.keys(s.genreSpecialties).map((g) => base.db.genres[g]?.name).join(', ') || '—'}</td></tr>
            </tbody></table>
            <button className="primary" onClick={() => start(s)}>Run {s.shortName ?? s.name}</button>
          </div>
        ))}
      </div>
      <p className="sub">The game autosaves {isDesktop ? 'to your Saves folder' : 'in this browser'} after every release{autosave ? '; starting a new studio replaces the saved one' : ''}.
        {' '}<button className="link" onClick={() => void doImport()}>Load a save file…</button>
        {' '}<FolderButtons className="link" /></p>
    </div>
  );
}

/** Download the current game, or the autosave when no game is running. */
export function ExportButton({ className }: { className?: string }) {
  const exportSave = useGame((g) => g.exportSave);
  return (
    <button className={className} title="Download this save as a file, to back it up or move it to another computer"
      onClick={() => void exportSave().then((f) => f && downloadText(f.name, f.text))}>Export save</button>
  );
}

// ─── Pitch ──────────────────────────────────────────────────────────────────

export function PitchStep() {
  const g = useGame();
  const ctx = ctxOf(g);
  if (!ctx || !g.save) return null;
  return (
    <div>
      <div className="row"><h1>The pitch meeting</h1><button onClick={g.newPitches}>Hear other pitches</button></div>
      <p className="lede">Writers are pitching. The grade is your script reader's coverage: a hint, not the truth.</p>
      <div className="pitches">
        {g.offers.map((o) => {
          const genre = ctx.db.genres[o.pitch.script.genre]!;
          const sel = g.draft.offer?.pitch.script.id === o.pitch.script.id;
          return (
            <div key={o.pitch.script.id} className={`pitch ${sel ? 'sel' : ''}`} onClick={() => g.setDraft({ offer: o, directorId: undefined, cast: [], beatIds: [] })}>
              <div className="pitch-strip" style={{ background: genre.color }}>{genre.name} · {scopeLabel(o.pitch.script.scope)}</div>
              <div className="pitch-body">
                <div className="row">
                  <h3 className="pitch-title" style={{ fontFamily: `${genre.posterFont}, Georgia, serif` }}>{o.pitch.script.title}</h3>
                  <span className={`grade stat ${gradeClass(o.pitch.coverage)}`}>{o.pitch.coverage}</span>
                </div>
                <p className="logline">{o.pitch.script.logline}</p>
                <div className="sub">Script {money(o.price)} · needs about {money(o.budgetNeeded)} to shoot</div>
              </div>
            </div>
          );
        })}
      </div>
      <div className="next"><button className="primary" disabled={!g.draft.offer} onClick={() => g.setPhase('director')}>Buy the script →</button></div>
    </div>
  );
}

// ─── Director ───────────────────────────────────────────────────────────────

export function DirectorStep() {
  const g = useGame();
  const ctx = ctxOf(g);
  const offer = g.draft.offer;
  const opts = useMemo(() => (ctx && g.save && offer ? directorOptions(ctx, g.save, draftPlan(g.save, offer.pitch, offer.budgetNeeded)) : []), [ctx?.db, g.save, offer]);
  if (!ctx || !offer) return null;
  const genre = ctx.db.genres[offer.pitch.script.genre]!;
  return (
    <div>
      <h1>Hire a director</h1>
      <p className="lede">"Handling" is how well they'd execute <i>{offer.pitch.script.title}</i>: their craft, vision and work with actors, plus experience in {genre.name.toLowerCase()}. A great director lifts a script; a weak one wastes it.</p>
      <table className="dense pick">
        <thead><tr><th></th><th>Director</th><th>Age</th><th>Vision</th><th>Craft</th><th>Actors</th><th>Commercial</th><th>Handling</th><th>Fee</th><th>What you know</th></tr></thead>
        <tbody>
          {opts.map((o) => (
            <tr key={o.director.id} className={g.draft.directorId === o.director.id ? 'sel' : o.busy ? 'dim busy' : ''} onClick={() => !o.busy && g.setDraft({ directorId: o.director.id })}>
              <td><Portrait person={o.director} size={28} /></td>
              <td><b>{personName(o.director)}</b>{o.busy ? <Busy b={o.busy} /> : <div className="sub">{o.director.bio.slice(0, 70)}{o.director.bio.length > 70 ? '…' : ''}</div>}</td>
              <td>{o.age}</td>
              <td><Stat v={o.stats.vision!} /></td><td><Stat v={o.stats.craft!} /></td><td><Stat v={o.stats.actorDirection!} /></td><td><Stat v={o.stats.commercial!} /></td>
              <td><Stat v={o.execution} /></td>
              <td>{money(o.fee)}</td>
              <td className="hiddencol">
                {o.hidden.consistency && <RangeBar label="Steady" r={o.hidden.consistency} />}
                {o.hidden.ego && <RangeBar label="Ego" r={o.hidden.ego} bad />}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="next">
        <button onClick={() => g.setPhase('pitch')}>← Back</button>
        <button className="primary" disabled={!g.draft.directorId} onClick={() => g.setPhase('cast')}>Cast the film →</button>
      </div>
    </div>
  );
}

// ─── Cast ───────────────────────────────────────────────────────────────────

const roleName = (r: CastSlot['role']) => ({ lead: 'Lead', supporting: 'Supporting', voice: 'Voice lead', cameo: 'Cameo' })[r];

export function CastStep() {
  const g = useGame();
  const ctx = ctxOf(g);
  const offer = g.draft.offer;
  const [slot, setSlot] = useState(0);
  const opts = useMemo(() => (ctx && g.save && offer ? actorOptions(ctx, g.save, draftPlan(g.save, offer.pitch, offer.budgetNeeded)) : []), [ctx?.db, g.save, offer]);
  if (!ctx || !offer) return null;
  const genre = ctx.db.genres[offer.pitch.script.genre]!;
  const roles = castRoles(genre);
  const cast = roles.map((_, i) => g.draft.cast[i] ?? null);
  const byId = new Map(opts.map((o) => [o.actor.id, o]));
  const role = roles[slot]!;
  const assign = (o: ActorOption) => {
    const next = [...cast];
    const already = next.findIndex((c) => c?.personId === o.actor.id);
    if (already >= 0) next[already] = null;
    next[slot] = { personId: o.actor.id, role };
    g.setDraft({ cast: next });
    const empty = next.findIndex((c) => c === null);
    if (empty >= 0) setSlot(empty);
  };
  return (
    <div>
      <h1>Casting</h1>
      <p className="lede">Fit is how well someone suits {genre.name.toLowerCase()} right now. Draw sells tickets; it doesn't make the film better. Casting against type is a gamble.</p>
      <div className="slots">
        {roles.map((r, i) => {
          const o = cast[i] ? byId.get(cast[i]!.personId) : undefined;
          return (
            <div key={i} className={`slot ${slot === i ? 'on' : ''}`} onClick={() => setSlot(i)}>
              <div className="kicker">{roleName(r)}</div>
              {o ? <div className="row"><Portrait person={o.actor} size={28} /><div><b>{personName(o.actor)}</b><div className="sub">fit {o.fit} · draw {Math.round(o.stats.draw!)} · {money(o.fees[r])}</div></div></div>
                : <div className="sub">Pick someone below</div>}
            </div>
          );
        })}
      </div>
      <table className="dense pick">
        <thead><tr><th></th><th>Actor</th><th>Age</th><th>Fit</th><th>Draw</th><th>Charisma</th><th>Range</th><th>Action</th><th>Comedy</th><th>Drama</th><th>Fee as {roleName(role).toLowerCase()}</th><th>What you know</th></tr></thead>
        <tbody>
          {opts.map((o) => {
            const taken = cast.findIndex((c) => c?.personId === o.actor.id);
            return (
              <tr key={o.actor.id} className={taken === slot ? 'sel' : taken >= 0 || o.busy ? 'dim' : ''} onClick={() => !o.busy && assign(o)}>
                <td><Portrait person={o.actor} size={24} /></td>
                <td><b>{personName(o.actor)}</b>{taken >= 0 && <span className="tag">{roleName(roles[taken]!)}</span>}{o.busy && <Busy b={o.busy} />}</td>
                <td>{o.age}</td>
                <td><Stat v={o.fit} /></td><td><Stat v={o.stats.draw!} /></td><td><Stat v={o.stats.charisma!} /></td><td><Stat v={o.stats.range!} /></td>
                <td><Stat v={o.stats.action!} /></td><td><Stat v={o.stats.comedy!} /></td><td><Stat v={o.stats.drama!} /></td>
                <td>{money(o.fees[role])}</td>
                <td className="hiddencol">
                  {o.hidden.professionalism && <RangeBar label="Pro" r={o.hidden.professionalism} />}
                  {o.hidden.leakRisk && <RangeBar label="Leaks" r={o.hidden.leakRisk} bad />}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="next">
        <button onClick={() => g.setPhase('director')}>← Back</button>
        <button className="primary" disabled={cast.some((c) => c === null)} onClick={() => g.setPhase('production')}>Into production →</button>
      </div>
    </div>
  );
}

/** Why someone can't be hired: who has them, and for how long. */
function Busy({ b }: { b: Booking }) {
  const g = useGame();
  const ctx = ctxOf(g);
  if (!ctx || !g.save) return null;
  const studio = ctx.db.studios[b.studioId];
  const mine = b.studioId === g.save.studioId;
  const weeks = b.to - (g.save.date.year * 52 + g.save.date.week - 1);
  return <div className="sub busy-note">Busy: {mine ? 'your' : `${studio?.shortName ?? 'a rival'}'s`} ‘{b.title}’, free in {weeks} wk</div>;
}

// ─── Production: budget and story beats ─────────────────────────────────────

export function ProductionStep() {
  const g = useGame();
  const ctx = ctxOf(g);
  const offer = g.draft.offer;
  if (!ctx || !offer) return null;
  const genre = ctx.db.genres[offer.pitch.script.genre]!;
  const beats = beatOptions(ctx, genre.id);
  const free = ctx.cfg.beats.free;
  const r = g.draft.budgetRatio;
  const toggle = (id: string) => g.setDraft({ beatIds: g.draft.beatIds.includes(id) ? g.draft.beatIds.filter((b) => b !== id) : [...g.draft.beatIds, id] });
  return (
    <div>
      <h1>Production</h1>
      <h2>Budget</h2>
      <div className="panel">
        <div className="row">
          <div><b>{money(offer.budgetNeeded * r)}</b> <span className="sub">for {scopeLabel(offer.pitch.script.scope).toLowerCase()} {genre.name.toLowerCase()} that needs about {money(offer.budgetNeeded)}</span></div>
          <div className="sub">{r < 0.8 ? 'It will look cheap.' : r < 0.95 ? 'Tight.' : r <= 1.15 ? 'About right.' : genre.spectacle >= 0.6 ? 'Big money on screen: spectacle sells.' : 'Diminishing returns.'}</div>
        </div>
        <input className="wide" type="range" min={0.5} max={2} step={0.05} value={r} onChange={(e) => g.setDraft({ budgetRatio: Number(e.target.value) })} />
      </div>
      <h2>Story beats</h2>
      <p className="lede">Key moments. A skilled director lands them; a weak one makes them feel cheap. The first {free} are free; more crowd the story.</p>
      <div className="beats">
        {beats.map(({ beat, blocked }) => {
          const on = g.draft.beatIds.includes(beat.id);
          return (
            <div key={beat.id} className={`beat ${on ? 'on' : ''} ${blocked ? 'dim' : ''}`} onClick={() => !blocked && toggle(beat.id)}>
              <div className="row"><b>{beat.name}</b><span className="tag">{beat.category}</span></div>
              <div className="sub">{beat.description}</div>
              <div className="beat-fx">
                {beat.hype !== 0 && <span>hype {beat.hype > 0 ? '+' : ''}{beat.hype}%</span>}
                {beat.audience !== 0 && <span>audience {beat.audience > 0 ? '+' : ''}{beat.audience}</span>}
                {beat.fanReaction !== 0 && <span>fans {beat.fanReaction > 0 ? '+' : ''}{beat.fanReaction}%</span>}
                {beat.quality.skill >= 3 && <span>needs a skilled director</span>}
                {blocked && <span className="bad">{blocked}</span>}
              </div>
            </div>
          );
        })}
      </div>
      <div className="next">
        <button onClick={() => g.setPhase('cast')}>← Back</button>
        <button className="primary" onClick={() => g.setPhase('release')}>Plan the release →</button>
      </div>
    </div>
  );
}

// ─── Release: marketing and date ────────────────────────────────────────────

export function ReleaseStep({ mode = 'desk' }: { mode?: 'desk' | 'hub' }) {
  const g = useGame();
  const ctx = ctxOf(g);
  const offer = g.draft.offer;
  const weeks = useMemo(() => (ctx && g.save ? releaseWeeks(ctx, g.save) : []), [ctx?.db, g.save]);
  if (!ctx || !offer || !g.save) return null;
  const genre = ctx.db.genres[offer.pitch.script.genre]!;
  const sel = weeks.find((w) => g.draft.release && w.date.year === g.draft.release.year && w.date.week === g.draft.release.week);
  const typical = suggestedMarketing(ctx, genre, offer.pitch.script.scope, (sel ?? weeks[0]!).date.year);
  const marketing = g.draft.marketing ?? typical;
  const choices = sel ? {
    pitch: offer.pitch, directorId: g.draft.directorId ?? '', cast: g.draft.cast.filter((c): c is CastSlot => c !== null),
    budget: Math.round(offer.budgetNeeded * g.draft.budgetRatio), beatIds: g.draft.beatIds, marketing, release: sel.date,
  } : null;
  const problems = choices && g.base ? greenlightProblems(g.base, g.save, choices) : [];
  const costs = choices ? greenlightCosts(ctx, g.save, choices) : null;
  return (
    <div>
      <h1>Release</h1>
      <h2>Opening weekend</h2>
      <p className="lede">Taller bars are busier seasons; red means a crowded weekend. Rival films are fixed: what you see is what you'll face.</p>
      <div className="calendar">
        {weeks.map((w) => {
          const on = sel === w;
          const crowd = w.crowding;
          return (
            <div key={`${w.date.year}-${w.date.week}`} className={`cal ${on ? 'on' : ''}`} onClick={() => g.setDraft({ release: w.date, marketing })}
              title={`${dateLabel(w.date)} · ${seasonLabel(w.season)} · ${w.rivals.length} rival release(s)${w.rivals.length ? ': ' + w.rivals.map((r) => r.record.title).join(', ') : ''}`}>
              <div className="cal-bar" style={{ height: `${w.season * 50}px`, background: crowd > 1.25 ? 'var(--bad)' : crowd > 1.05 ? '#b08a2a' : 'var(--good)' }} />
              <div className="cal-n">{w.rivals.length || ''}</div>
              <div className="cal-d">{dateLabel(w.date).split(',')[0]}</div>
            </div>
          );
        })}
      </div>
      {sel && (
        <div className="panel">
          <b>{dateLabel(sel.date)}</b> · {seasonLabel(sel.season)} · {sel.rivals.length ? `against ${sel.rivals.map((r) => r.record.title).join(', ')}` : 'no other wide release that week'}
        </div>
      )}
      <h2>Marketing</h2>
      <div className="panel">
        <div className="row"><b>{money(marketing)}</b><span className="sub">typical for this film: {money(typical)}. Double the spend buys about 30% more opening, not 100%.</span></div>
        <input className="wide" type="range" min={0} max={typical * 3} step={typical / 20} value={marketing} onChange={(e) => g.setDraft({ marketing: Number(e.target.value) })} />
      </div>
      <div className="next">
        <button onClick={() => g.setPhase('production')}>← Back</button>
        {problems.length > 0 && <span className="bad">{problems.join(' ')}</span>}
        {costs && !problems.length && <span className="sub">{money(costs.upfront)} now, {money(costs.marketing)} for the campaign {ctx.cfg.studioSim.marketingWeeksBefore} weeks before release.</span>}
        <button className="primary big" disabled={!sel || problems.length > 0} onClick={() => {
          if (g.draft.marketing === undefined) g.setDraft({ marketing });
          if (mode === 'hub') g.greenlightDraft(); else g.release();
        }}>
          {mode === 'hub' ? 'Greenlight' : 'Greenlight and play to the opening'}
        </button>
      </div>
    </div>
  );
}

export function PosterPreview() {
  const g = useGame();
  const ctx = ctxOf(g);
  const offer = g.draft.offer;
  if (!ctx || !offer || !g.save) return null;
  const genre = ctx.db.genres[offer.pitch.script.genre]!;
  const names = g.draft.cast.filter((c) => c && (c.role === 'lead' || c.role === 'voice')).map((c) => personName(ctx.db.actors[c!.personId]!).toUpperCase());
  const studio = ctx.db.studios[g.save.studioId]!;
  return <Poster title={offer.pitch.script.title} genre={genre} names={names} studio={studio.shortName ?? studio.name} />;
}
