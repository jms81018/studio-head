import { useEffect, useState, type ReactNode } from 'react';

export interface BarRow {
  label: ReactNode;
  sub?: ReactNode;
  value: number;
  display: ReactNode;
  tone?: 'hi' | 'neg' | 'soft';
  big?: boolean;
}

/** Infographic bars: a label, a bar scaled to the largest value, and a big number. */
export function Bars({ rows, max, wide }: { rows: BarRow[]; max?: number; wide?: boolean }) {
  const top = max ?? Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  return (
    <div className={`ig ${wide ? 'wide' : ''}`}>
      {rows.map((r, i) => (
        <div key={i} className={`ig-row ${r.tone ?? ''} ${r.big ? 'big' : ''}`}>
          <div className="lab">{r.label}{r.sub && <small>{r.sub}</small>}</div>
          <div className="track"><div className="fill" style={{ width: `${(Math.abs(r.value) / top) * 100}%` }} /></div>
          <div className="val num">{r.display}</div>
        </div>
      ))}
    </div>
  );
}

/** Vertical bars, one per week, the first highlighted. */
export function WeekColumns({ values, max }: { values: number[]; max?: number }) {
  const top = max ?? Math.max(1, ...values);
  return (
    <>
      <div className="ig-cols">
        {values.map((v, i) => <div key={i} className={i === 0 ? 'first' : ''} style={{ height: `${(v / top) * 100}%` }} title={`Week ${i + 1}`} />)}
      </div>
      <div className="ig-axis">{values.map((_, i) => <span key={i}>{i + 1}</span>)}</div>
    </>
  );
}

/** A number that counts up to its value. */
export function CountUp({ value, format, ms = 700 }: { value: number; format: (v: number) => string; ms?: number }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setV(value * (1 - (1 - k) ** 3));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    // Animation can stand still in a covered window: the real number is always there on time.
    const end = setTimeout(() => { cancelAnimationFrame(raf); setV(value); }, ms);
    return () => { cancelAnimationFrame(raf); clearTimeout(end); };
  }, [value, ms]);
  return <>{format(v)}</>;
}
