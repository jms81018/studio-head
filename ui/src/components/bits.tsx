import type { Genre, KnownRange } from '../../../engine';
import { statClass } from '../game/format';

export function Stat({ v }: { v: number }) {
  return <span className={`stat ${statClass(v)}`}>{Math.round(v)}</span>;
}

/** A hidden stat the player only knows as a range. */
export function RangeBar({ label, r, bad }: { label: string; r: KnownRange; bad?: boolean }) {
  return (
    <div className="rangebar" title={`${label}: somewhere between ${r.lo} and ${r.hi}`}>
      <span className="rb-label">{label}</span>
      <span className="rb-track">
        <span className={`rb-fill ${bad ? 'bad' : ''}`} style={{ left: `${r.lo}%`, width: `${Math.max(2, r.hi - r.lo)}%` }} />
      </span>
      <span className="rb-num">{r.lo === r.hi ? r.lo : `${r.lo}–${r.hi}`}</span>
    </div>
  );
}

/** A poster built from the genre's colors and font. */
export function Poster({ title, genre, names, studio, tagline, size = 1 }: {
  title: string; genre: Genre; names: string[]; studio: string; tagline?: string; size?: number;
}) {
  const w = 150 * size;
  return (
    <div className="poster" style={{
      width: w, height: w * 1.48,
      background: `linear-gradient(160deg, ${genre.color} 0%, #0d0d10 78%)`,
      fontFamily: `${genre.posterFont}, Georgia, serif`,
      fontSize: 10 * size,
    }}>
      <div className="poster-names">{names.slice(0, 2).join('   ')}</div>
      <div className="poster-title" style={{ fontSize: Math.max(14, 30 - title.length * 0.6) * size }}>{title}</div>
      {tagline && <div className="poster-tag">{tagline}</div>}
      <div className="poster-foot">{studio}</div>
    </div>
  );
}

/** A meter that animates to its value. */
export function Meter({ value, max, color, label }: { value: number; max: number; color?: string; label?: string }) {
  return (
    <div className="meter">
      <div className="meter-fill" style={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%`, background: color }} />
      {label && <span className="meter-label">{label}</span>}
    </div>
  );
}
