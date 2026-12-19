import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';

/**
 * Ask the player for a line of text. window.prompt doesn't exist in the desktop build (Electron
 * doesn't implement it), so every name the game asks for goes through this dialog instead.
 */
interface Question { text: string; initial: string; ok: string; resolve: (answer: string | null) => void }

const useAsk = create<{ q: Question | null }>(() => ({ q: null }));

/** Resolves to the trimmed answer, or null if the player cancelled or left it blank. */
export function askText(text: string, initial = '', ok = 'OK'): Promise<string | null> {
  return new Promise((resolve) => {
    useAsk.getState().q?.resolve(null);
    useAsk.setState({ q: { text, initial, ok, resolve } });
  });
}

/** Render once near the top of the app. */
export function AskHost() {
  const q = useAsk((s) => s.q);
  const [value, setValue] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!q) return;
    setValue(q.initial);
    setTimeout(() => input.current?.select(), 0);
  }, [q]);
  if (!q) return null;
  const done = (answer: string | null) => {
    useAsk.setState({ q: null });
    q.resolve(answer && answer.trim() ? answer.trim() : null);
  };
  return (
    <div className="overlay ask-overlay" onClick={() => done(null)}>
      <form className="ask" role="dialog" aria-label={q.text} onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } }}
        onSubmit={(e) => { e.preventDefault(); done(value); }}>
        <label>{q.text}<input ref={input} type="text" value={value} onChange={(e) => setValue(e.target.value)} maxLength={80} /></label>
        <div className="ask-actions">
          <button type="button" className="h-btn ghost" onClick={() => done(null)}>Cancel</button>
          <button type="submit" className="h-btn sim" disabled={!value.trim()}>{q.ok}</button>
        </div>
      </form>
    </div>
  );
}
