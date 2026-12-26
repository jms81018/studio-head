import { announceProblem, buyProblems, FAN_KIND, fanRecord, type ActorOption, type FanAnswer, type FanCast, type FanPick } from '../../../engine';
import { Portrait } from '../components/Portrait';
import { ctxOf, useGame } from '../game/store';
import { money, personName } from '../game/format';
import { PersonLink } from '../hub/Talent';

export const FAN_ANSWER: Record<FanAnswer, string> = {
  front: 'They got the one they wanted.', listed: 'One of their names, if not the first.', shrug: 'Not on their list, but they can see it.',
  busy: 'Not the one they wanted, but that one was busy.', angry: 'They wanted somebody else, and say so.',
};

/** Who fans want in this part. One click puts them in it. */
export function FanStrip({ picks, options, feeOf, problemOf, chosen, onPick, picked }: {
  picks: readonly FanPick[]; options: ReadonlyMap<string, ActorOption>; feeOf: (o: ActorOption) => number; problemOf: (o: ActorOption) => string | undefined;
  chosen?: string | undefined; onPick: (o: ActorOption) => void; picked: Record<string, string>;
}) {
  const g = useGame(), ctx = ctxOf(g)!, save = g.save!, script = g.draft.offer!.pitch.script;
  const held = save.development.find((h) => h.pitch.script.id === script.id), r = fanRecord(save);
  const price = g.draft.offer!.price, no = held ? announceProblem(ctx, save, g.world, script.id, picked) : !!script.planId || buyProblems(ctx, save, script.id).length > 0;
  return (
    <div className="fanstrip" aria-label="Fans want">
      <div className="fanstrip-head"><b>Fans want</b>{r.settled > 0 && <span className="sub">right {r.right} of {r.settled} times so far</span>}</div>
      {picks.map((p) => {
        const o = options.get(p.personId);
        const problem = o ? problemOf(o) : 'not available';
        return (
          <button key={p.personId} type="button" className={`fanpick ${chosen === p.personId ? 'on' : ''}`} disabled={!o || !!problem} onClick={() => o && onPick(o)} title={problem ? `${problem}. Fans don't mind that; you do.` : `Put them in the part`}>
            {o && <Portrait person={o.actor} size={24} />}
            <span><b>{personName(o?.actor ?? ctx.db.actors[p.personId] ?? { name: { first: 'Someone', last: 'gone' } })}</b><em>{p.share}% · {FAN_KIND[p.kind]}{o && ` · ${problem ? 'busy' : money(feeOf(o))}`}</em></span>
          </button>
        );
      })}
      {held?.announced !== undefined ? <span className="sub">Announced. The papers are following it.</span>
        : !no && <button type="button" className="fan-announce" onClick={() => { if (!held) g.buyDraftScript(); g.announce(script.id, picked); }}
          title="Tell the papers who the film is about and keep the script in development. Fans argue in the news for a few weeks. Free, once the script is ours.">{held ? 'Announce first, cast later' : `Buy the script (${money(price)}) and announce it`}</button>}
    </div>
  );
}

/** The argument with fans over one film's cast, in a few lines. */
export function FanArgument({ fan, right, character }: { fan: FanCast; right?: boolean | undefined; character: string }) {
  const settled = right === undefined ? '' : right ? ' Fans were right.' : ' Fans were wrong.';
  return <span>Fans wanted {fan.picks.slice(0, 3).map((p, i) => <span key={p.personId}>{i > 0 && ', '}<PersonLink id={p.personId} /> ({p.share}%)</span>)} as {character}. You cast <PersonLink id={fan.castId} />. {FAN_ANSWER[fan.answer]}<b>{settled}</b></span>;
}
