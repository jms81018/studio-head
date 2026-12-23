import { GAME_TITLE } from '../../../platform/title';

const FRAME: [number, number][] = [[22, 22], [598, 22], [598, 226], [22, 226]];
const LIP: [number, number][] = [[84, 248], [536, 248]];

/** Bulbs evenly along a path; every third one is dark, like a chase caught mid-step. */
function bulbs(path: readonly [number, number][], gap: number, r: number, closed: boolean) {
  const out = [];
  const n = closed ? path.length : path.length - 1;
  for (let k = 0; k < n; k++) {
    const [x1, y1] = path[k]!;
    const [x2, y2] = path[(k + 1) % path.length]!;
    const count = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / gap));
    for (let j = 0; j < count; j++) out.push(<circle key={out.length} cx={x1 + ((x2 - x1) * j) / count} cy={y1 + ((y2 - y1) * j) / count} r={r} className={out.length % 3 === 2 ? 'off' : 'on'} />);
  }
  return <g>{out}</g>;
}

/** The game's name on a theater marquee: the last word big, the rest above it. Follows GAME_TITLE. */
export function Marquee() {
  const words = GAME_TITLE.toUpperCase().split(' ');
  const last = words.pop()!;
  const top = words.join(' ');
  return (
    <svg className="marquee" viewBox="0 0 620 270" role="img" aria-label={GAME_TITLE}>
      <polygon className="lip" points="40,238 580,238 560,258 60,258" />
      <rect className="case" x="10" y="10" width="600" height="228" />
      <rect className="face" x="34" y="34" width="552" height="180" />
      {bulbs(FRAME, 24, 5.5, true)}
      {bulbs(LIP, 28, 4.5, false)}
      {top && <><text className="top" x="310" y="82" fontSize="42" textLength={Math.min(400, top.length * 30)} lengthAdjust="spacingAndGlyphs">{top}</text>
        <rect className="rule" x="60" y="64" width="80" height="5" /><rect className="rule" x="480" y="64" width="80" height="5" /></>}
      <text className="big" x="310" y={top ? 200 : 170} fontSize="118" textLength={Math.min(500, last.length * 72)} lengthAdjust="spacingAndGlyphs">{last}</text>
    </svg>
  );
}
