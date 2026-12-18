import { useMemo } from 'react';
import { filmCost, type CastSlot } from '../../../engine';
import { dateLabel, money, personName } from '../game/format';
import { ctxOf, useGame, type Phase } from '../game/store';
import { Premiere } from './Premiere';
import { CastStep, DirectorStep, ExportButton, PitchStep, PosterPreview, ProductionStep, ReleaseStep, StudioStep } from './steps';

const STEPS: { phase: Phase; label: string }[] = [
  { phase: 'pitch', label: 'Pitch' }, { phase: 'director', label: 'Director' }, { phase: 'cast', label: 'Cast' },
  { phase: 'production', label: 'Production' }, { phase: 'release', label: 'Release' },
];

/** Play one film at a time, end to end. */
export function PlayScreen() {
  const g = useGame();
  const ctx = ctxOf(g);

  const cost = useMemo(() => {
    const d = g.draft;
    if (!ctx || !g.save || !d.offer) return 0;
    const cast = d.cast.filter((c): c is CastSlot => c !== null);
    return filmCost(ctx, g.save, {
      pitch: d.offer.pitch, directorId: d.directorId ?? '', cast,
      budget: d.offer.budgetNeeded * d.budgetRatio, marketing: d.marketing ?? 0,
    });
  }, [ctx?.db, g.save, g.draft]);

  if (!ctx) return <div className="panel">Loading…</div>;
  if (!g.save || g.phase === 'studio') return <StudioStep />;
  const studio = ctx.db.studios[g.save.studioId]!;
  const stepIdx = STEPS.findIndex((s) => s.phase === g.phase);
  const d = g.draft;

  return (
    <div>
      <div className="studiobar" style={{ borderColor: studio.colors.secondary }}>
        <span className="sb-name" style={{ background: studio.colors.primary, color: studio.colors.secondary }}>{studio.name}</span>
        <span>{dateLabel(g.save.date)}</span>
        <span>Cash <b>{money(g.save.cash)}</b></span>
        <span>Films {g.save.films.length}</span>
        <span>Lifetime profit <b className={g.save.films.reduce((s, f) => s + f.profit, 0) >= 0 ? 'good' : 'bad'}>{money(g.save.films.reduce((s, f) => s + f.profit, 0))}</b></span>
        <ExportButton className="link" />
        <button className="link" onClick={() => { if (confirm('Leave this studio? It stays saved and Continue brings you back, but a film you are still planning is lost.')) g.quit(); }}>Quit</button>
      </div>

      {g.phase === 'premiere' ? <Premiere /> : (
        <div className="desk">
          <div>
            <div className="steps">
              {STEPS.map((s, i) => (
                <button key={s.phase} className={`${i === stepIdx ? 'on' : ''} ${i < stepIdx ? 'done' : ''}`} disabled={i > stepIdx} onClick={() => g.setPhase(s.phase)}>{i + 1}. {s.label}</button>
              ))}
            </div>
            {g.phase === 'pitch' && <PitchStep />}
            {g.phase === 'director' && <DirectorStep />}
            {g.phase === 'cast' && <CastStep />}
            {g.phase === 'production' && <ProductionStep />}
            {g.phase === 'release' && <ReleaseStep cost={cost} />}
          </div>

          <aside className="sheet panel">
            <h2>Greenlight sheet</h2>
            {d.offer ? <PosterPreview /> : <div className="sub">No script yet.</div>}
            {d.offer && (
              <table className="kv"><tbody>
                <tr><td>Script</td><td>{d.offer.pitch.script.title} <span className="sub">({d.offer.pitch.coverage})</span></td></tr>
                <tr><td>Director</td><td>{d.directorId ? personName(ctx.db.directors[d.directorId]!) : '—'}</td></tr>
                {d.cast.filter(Boolean).map((c) => <tr key={c!.personId}><td>{c!.role}</td><td>{personName(ctx.db.actors[c!.personId]!)}</td></tr>)}
                <tr><td>Beats</td><td>{d.beatIds.map((b) => ctx.db.story_beats[b]?.name).join(', ') || '—'}</td></tr>
                <tr><td>Release</td><td>{d.release ? dateLabel(d.release) : '—'}</td></tr>
                <tr className="total"><td>Total cost</td><td className={cost > g.save.cash ? 'bad' : ''}>{money(cost)}</td></tr>
                <tr><td>Cash after</td><td>{money(g.save.cash - cost)}</td></tr>
              </tbody></table>
            )}
            {g.save.films.length > 0 && (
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
      )}
    </div>
  );
}
