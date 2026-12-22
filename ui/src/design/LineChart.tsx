import { useState, type ReactNode } from 'react';

export interface LinePoint { x: number; y: number; label: string; value: string }

/** One line over time in the paper look: a zero (or marked) line, first and last labels, and the value under the pointer. */
export function LineChart({ points, marks = [], min, max, format, title, height = 170 }: {
  points: LinePoint[]; marks?: { y: number; label: string; tone?: 'bad' }[]; min?: number; max?: number; format: (v: number) => string; title: string; height?: number;
}): ReactNode {
  const [at, setAt] = useState<number | null>(null);
  if (points.length < 2) return <p className="h-empty">The line starts once there are two points to join.</p>;
  const W = 720, H = height, L = 62, R = 14, T = 12, B = 20;
  const ys = [...points.map((p) => p.y), ...marks.map((m) => m.y)];
  let lo = min ?? Math.min(...ys), hi = max ?? Math.max(...ys);
  if (hi === lo) hi = lo + 1;
  if (min === undefined && lo !== 0) lo -= (hi - lo) * 0.06;
  if (max === undefined) hi += (hi - lo) * 0.06;
  const x0 = points[0]!.x, x1 = points.at(-1)!.x;
  const X = (v: number) => L + ((v - x0) / Math.max(1, x1 - x0)) * (W - L - R);
  const Y = (v: number) => H - B - ((v - lo) / (hi - lo)) * (H - T - B);
  const p = at === null ? null : points[at]!;
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const v = ((e.clientX - box.left) / box.width) * W;
    let best = 0;
    points.forEach((q, i) => { if (Math.abs(X(q.x) - v) < Math.abs(X(points[best]!.x) - v)) best = i; });
    setAt(best);
  };
  // Round numbers: steps of 1, 2 or 5 times a power of ten, about three to a chart.
  const raw = (hi - lo) / 3, ten = 10 ** Math.floor(Math.log10(raw));
  const step = ten * ([1, 2, 5, 10].find((k) => k * ten >= raw) ?? 10);
  const ticks = Array.from({ length: 9 }, (_, i) => (Math.ceil(lo / step) + i) * step).filter((t) => t <= hi).filter((t) => !marks.some((m) => Math.abs(Y(m.y) - Y(t)) < 13));
  const last = points.at(-1)!;
  return (
    <figure className="h-line">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}: ${points[0]!.label} ${points[0]!.value}, ${last.label} ${last.value}`} onPointerMove={move} onPointerLeave={() => setAt(null)}>
        {ticks.map((t) => <g key={t}><line x1={L} x2={W - R} y1={Y(t)} y2={Y(t)} className="grid" /><text x={L - 6} y={Y(t) + 4} textAnchor="end">{format(t)}</text></g>)}
        {marks.map((m) => <g key={m.label} className={m.tone ?? ''}><line x1={L} x2={W - R} y1={Y(m.y)} y2={Y(m.y)} className="mark" /><text x={L - 6} y={Y(m.y) + 4} textAnchor="end">{format(m.y)}</text><text x={L + 4} y={Y(m.y) - 4}>{m.label}</text></g>)}
        <polyline points={points.map((q) => `${X(q.x).toFixed(1)},${Y(q.y).toFixed(1)}`).join(' ')} className="line" />
        <circle cx={X((p ?? last).x)} cy={Y((p ?? last).y)} r="4" />
        {p && <line x1={X(p.x)} x2={X(p.x)} y1={T} y2={H - B} className="grid" />}
        <text x={L} y={H - 4}>{points[0]!.label}</text>
        <text x={W - R} y={H - 4} textAnchor="end">{last.label}</text>
      </svg>
      <figcaption>{(p ?? last).label}: <b>{(p ?? last).value}</b></figcaption>
    </figure>
  );
}
