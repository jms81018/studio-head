import { guideStep } from '../game/guide';
import { useOptions } from '../game/options';
import { useGame } from '../game/store';

/** The guide's strip, under the top bar while a first film is being made. */
export function Guide() {
  const g = useGame();
  const on = useOptions((o) => o.guide);
  const step = on && g.save ? guideStep(g.save, g.view, g.phase) : undefined;
  if (!step) return null;
  const go = step.go;
  return (
    <aside className="guide" aria-label="Guide to your first film">
      {step.point && <style>{`.app.playing :is(${step.point}) { outline: 2px solid var(--acc); outline-offset: -2px; }`}</style>}
      <p aria-live="polite"><b>{step.title}.</b> {step.text}</p>
      {go && <button type="button" className="h-btn small" onClick={() => { if (go.view.kind === 'greenlight') g.setPhase('pitch'); g.setView(go.view); }}>{go.label}</button>}
      <button type="button" className="h-btn small ghost" onClick={() => useOptions.getState().set({ guide: false })}>{step.last ? 'Thanks, that’s all' : 'Stop the guide'}</button>
    </aside>
  );
}
