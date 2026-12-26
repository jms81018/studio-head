import type { Outlook } from '../../../engine';
import { money } from '../game/format';

const signed = (v: number) => `${v < 0 ? '−' : '+'}${money(Math.abs(v))}`;
const tone = (v: number) => (v < 0 ? 'bad' : 'good');

/** What a film has to make, and what films like it usually do. `night`: the opening is in, the run isn't. */
export function OutlookCard({ o, night = false, note }: { o: Outlook; night?: boolean; note?: string }) {
  const top = Math.max(o.gross.high, o.breakEven) * 1.05;
  const at = (v: number) => `${Math.min(100, (100 * v) / top)}%`;
  return (
    <div className="ol">
      <div className="ol-head"><span>Breaks even at</span><b>{money(o.breakEven)}</b><span>worldwide{!night && <>, or an opening of about {money(o.breakEvenOpening)}</>}</span></div>
      <div className="ol-bar" role="img" aria-label={`Expected worldwide ${money(o.gross.low)} to ${money(o.gross.high)}, break-even ${money(o.breakEven)}`}>
        <i style={{ left: at(o.gross.low), width: `calc(${at(o.gross.high)} - ${at(o.gross.low)})` }} /><em style={{ left: at(o.gross.mid) }} /><u style={{ left: at(o.breakEven) }} />
      </div>
      <table className="kv"><tbody>
        {!night && <tr><td>Opening</td><td>{money(o.opening.low)} to {money(o.opening.high)}</td></tr>}
        <tr><td>Worldwide</td><td>{money(o.gross.low)} to {money(o.gross.high)}</td></tr>
        <tr><td>Result</td><td><span className={tone(o.profit.low)}>{signed(o.profit.low)}</span> to <span className={tone(o.profit.high)}>{signed(o.profit.high)}</span></td></tr>
        <tr className="total"><td>Makes money</td><td>{Math.round(o.chance * 10) >= 10 ? 'almost certainly' : Math.round(o.chance * 10) <= 0 ? 'almost never' : Math.round(o.chance * 10) === 1 ? 'once in 10' : `${Math.round(o.chance * 10)} times in 10`}</td></tr>
      </tbody></table>
      {note && <p className="sub">{note}</p>}
    </div>
  );
}
