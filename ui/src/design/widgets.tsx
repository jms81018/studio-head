import { useEffect, useState, type ReactNode } from 'react';
import type { EraSkin, HeatPart } from '../../../engine';

/** The applause dial: five zones of heat from the skin, a needle at the value. */
export function HeatDial({ value, label, skin }: { value: number; label: string; skin: EraSkin }) {
  const zones = skin.heatZones;
  const arc = (a0: number, a1: number, r: number) => {
    const p = (a: number) => [100 + r * Math.cos(Math.PI * (1 - a)), 100 - r * Math.sin(Math.PI * (1 - a))];
    const [x0, y0] = p(a0);
    const [x1, y1] = p(a1);
    return `M${x0},${y0} A${r},${r} 0 0 1 ${x1},${y1}`;
  };
  const needle = Math.PI * (1 - value / 100);
  return (
    <svg viewBox="0 0 200 122" role="img" aria-label={`${label} ${value} of 100, ${zones[Math.min(4, Math.floor(value / 20))]!.name}`}>
      {zones.map((z, i) => <path key={z.name} d={arc(i / 5 + 0.004, (i + 1) / 5 - 0.004, 80)} stroke={z.color} strokeWidth="22" fill="none" />)}
      {zones.map((z, i) => {
        const a = Math.PI * (1 - (i + 0.5) / 5);
        return <text key={z.name} x={100 + 80 * Math.cos(a)} y={100 - 80 * Math.sin(a) + 3} fontFamily="var(--f-head)" fontSize="8" fontWeight="700" fill="#fff" textAnchor="middle">{z.name.toUpperCase()}</text>;
      })}
      <line x1="100" y1="100" x2={100 + 70 * Math.cos(needle)} y2={100 - 70 * Math.sin(needle)} stroke="var(--ink)" strokeWidth="4" strokeLinecap="round" />
      <circle cx="100" cy="100" r="8" fill="var(--ink)" />
      <text x="100" y="119" textAnchor="middle" fontFamily="var(--f-head)" fontWeight="700" fontSize="12" fill="var(--ink)">{label.toUpperCase()} {value}</text>
    </svg>
  );
}

/** What the heat is made of, as signed bars. */
export function HeatParts({ parts }: { parts: HeatPart[] }) {
  const max = Math.max(1, ...parts.map((p) => Math.abs(p.value)));
  return (
    <div className="h-parts">
      {parts.map((p) => (
        <div key={p.label}><span>{p.label}</span><i className={p.value < 0 ? 'neg' : ''} style={{ width: `${(Math.abs(p.value) / max) * 100}%` }} /><span>{p.value > 0 ? '+' : ''}{p.value}</span></div>
      ))}
    </div>
  );
}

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
          <div className="track"><div className="fill" style={{ width: `${(Math.abs(r.value) / top) * 100}%`, animationDelay: `${i * 60}ms` }} /></div>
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
        {values.map((v, i) => <div key={i} className={i === 0 ? 'first' : ''} style={{ height: `${(v / top) * 100}%`, animationDelay: `${i * 40}ms` }} title={`Week ${i + 1}`} />)}
      </div>
      <div className="ig-axis">{values.map((_, i) => <span key={i}>{i + 1}</span>)}</div>
    </>
  );
}

/** A number that counts up to its value. */
export function CountUp({ value, format, ms = 1200 }: { value: number; format: (v: number) => string; ms?: number }) {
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
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return <>{format(v)}</>;
}
