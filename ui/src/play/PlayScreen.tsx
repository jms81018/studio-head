import { useMemo } from 'react';
import { greenlightCosts, type CastSlot } from '../../../engine';
import { dateLabel, money, personName } from '../game/format';
import { ctxOf, useGame, type Phase } from '../game/store';
import { Premiere } from './Premiere';
import { FilmPoster } from '../design/art';
import { CastStep, DirectorStep, ExportButton, PitchStep, PosterPreview, ProductionStep, ReleaseStep, StudioStep } from './steps';

const STEPS: { phase: Phase; label: string }[] = [
  { phase: 'pitch', label: 'Pitch' }, { phase: 'director', label: 'Director' }, { phase: 'cast', label: 'Cast' },
  { phase: 'production', label: 'Production' }, { phase: 'release', label: 'Release' },
];

/**
 * The steps of making one film, from pitch to release plan, with the greenlight sheet beside them.
 * The film desk ('desk') plays straight to the opening; the hub ('hub') greenlights into the slate.
 */
export function DeskFlow({ mode }: { mode: 'desk' | 'hub' }) {
  const g = useGame();
  const ctx = ctxOf(g);
  const costs = useMemo(() => {
    const d = g.draft;
    if (!ctx || !g.save || !d.offer) return null;
    const cast = d.cast.filter((c): c is CastSlot => c !== null);
    return greenlightCosts(ctx, g.save, {
      pitch: d.offer.pitch, directorId: d.directorId ?? '', cast, budget: d.offer.budgetNeeded * d.budgetRatio, marketing: d.marketing ?? 0,
    });
  }, [ctx?.db, g.save, g.draft]);
  if (!ctx || !g.save) return null;
  const stepIdx = Math.max(0, STEPS.findIndex((s) => s.phase === g.phase));
  const phase = STEPS[stepIdx]!.phase;
  const d = g.draft;
  return (
    <div className="desk">
      <div>
        <div className="steps">
          {STEPS.map((s, i) => (
            <button key={s.phase} className={`${i === stepIdx ? 'on' : ''} ${i < stepIdx ? 'done' : ''}`} disabled={i > stepIdx} onClick={() => g.setPhase(s.phase)}>{i + 1}. {s.label}</button>
          ))}
        </div>
        {phase === 'pitch' && <PitchStep />}
        {phase === 'director' && <DirectorStep />}
        {phase === 'cast' && <CastStep />}
        {phase === 'production' && <ProductionStep />}
        {phase === 'release' && <ReleaseStep mode={mode} />}
      </div>

      <aside className="sheet panel">
        <h2>Greenlight sheet</h2>
        {d.offer ? (mode === 'hub' ? (
          <FilmPoster title={d.offer.pitch.script.title} genreId={d.offer.pitch.script.genre} year={(d.release ?? g.save.date).year}
            studio={ctx.db.studios[g.save.studioId]!.name} director={d.directorId ? ctx.db.directors[d.directorId] : undefined}
            cast={d.cast.filter((c) => c && (c.role === 'lead' || c.role === 'voice')).map((c) => ctx.db.actors[c!.personId]!).filter(Boolean)} />
        ) : <PosterPreview />) : <div className="sub">No script yet.</div>}
        {d.offer && costs && (
          <table className="kv"><tbody>
            <tr><td>Script</td><td>{d.offer.pitch.script.title} <span className="sub">({d.offer.pitch.coverage})</span></td></tr>
            <tr><td>Director</td><td>{d.directorId ? personName(ctx.db.directors[d.directorId]!) : '—'}</td></tr>
            {d.cast.filter(Boolean).map((c) => <tr key={c!.personId}><td>{c!.role}</td><td>{personName(ctx.db.actors[c!.personId]!)}</td></tr>)}
            <tr><td>Beats</td><td>{d.beatIds.map((b) => ctx.db.story_beats[b]?.name).join(', ') || '—'}</td></tr>
            <tr><td>Release</td><td>{d.release ? dateLabel(d.release) : '—'}</td></tr>
            <tr><td>Due now</td><td className={costs.upfront > g.save.cash ? 'bad' : ''}>{money(costs.upfront)}</td></tr>
            <tr className="total"><td>Total cost</td><td>{money(costs.total)}</td></tr>
            <tr><td>Cash after greenlight</td><td>{money(g.save.cash - costs.upfront)}</td></tr>
          </tbody></table>
        )}
        {mode === 'desk' && g.save.films.length > 0 && (
          <>
            <h3>Your films</h3>
            <table className="dense"><tbody>
              {[...g.save.films].reverse().map((f, i) => (
                <tr key={i}><td>{f.title}<div className="sub">{f.release.year} · {f.verdict}</div></td><td className={f.profit >= 0 ? 'good' : 'bad'}>{money(f.profit)}</td></tr>
              ))}
            </tbody></table>
          </>
        )}
      </aside>
    </div>
  );
}

/** The step 5 film desk: one film at a time, straight to its opening. Kept until the hub replaces it. */
export function PlayScreen() {
  const g = useGame();
  const ctx = ctxOf(g);
  if (!ctx) return <div className="panel">Loading…</div>;
  if (!g.save || g.phase === 'studio') return <StudioStep />;
  const studio = ctx.db.studios[g.save.studioId]!;
  const lifetime = g.save.films.reduce((s, f) => s + f.profit, 0);
  return (
    <div className="old-desk">
      <div className="studiobar" style={{ borderColor: studio.colors.secondary }}>
        <span className="sb-name" style={{ background: studio.colors.primary, color: studio.colors.secondary }}>{studio.name}</span>
        <span>{dateLabel(g.save.date)}</span>
        <span>Cash <b>{money(g.save.cash)}</b></span>
        <span>Films {g.save.films.length}</span>
        <span>Lifetime profit <b className={lifetime >= 0 ? 'good' : 'bad'}>{money(lifetime)}</b></span>
        <ExportButton className="link" />
        <button className="link" onClick={() => { if (confirm('Leave this studio? It stays saved and Continue brings you back, but a film you are still planning is lost.')) g.quit(); }}>Quit</button>
      </div>
      <p className="sub">The step 5 film desk, kept until the hub replaces it. It plays the same game as the Hub: greenlighting here runs the weeks up to the opening.</p>
      {g.phase === 'premiere' ? <Premiere /> : <DeskFlow mode="desk" />}
    </div>
  );
}
