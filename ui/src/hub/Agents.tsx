import { Fragment } from 'react';
import { agentCards, absWeek, offerProblems, scriptForOffer, type AgentCard, type AgentOffer, type PlaySave, type SimContext } from '../../../engine';
import { dateLabel, money, personName } from '../game/format';
import { fromAbsWeek } from '../../../engine';
import { ctxOf, useGame } from '../game/store';
import { PersonLink } from './Talent';

/** The answer to an offer, or how it ended. */
export function OfferActions({ ctx, save, id }: { ctx: SimContext; save: PlaySave; id: string }) {
  const g = useGame();
  const o = save.agents?.offers.find((x) => x.id === id);
  if (!o) return null;
  const name = personName(ctx.db.actors[o.people[0]!] ?? ctx.db.directors[o.people[0]!]!);
  if (o.answer) return <span className="h-decided">{ending(o, name)}{o.answer === 'interested' && <> <button className="namelink" onClick={() => g.setView({ kind: 'person', personId: o.people[0]! })}>Open their page</button></>}</span>;
  const script = o.kind === 'script' ? undefined : scriptForOffer(save, o);
  const blocked = offerProblems(ctx, save, id);
  const gone = o.kind === 'part' && !script;
  const yes = o.kind === 'script' ? `Buy it · ${money(o.script!.price)}` : script ? `Cast ${name} in ‘${script.pitch.script.title}’` : 'Yes, keep them in mind';
  const left = o.until - absWeek(save.date);
  return (
    <div className="h-choices">
      {!gone && <button className="h-stamp" disabled={blocked.length > 0} onClick={() => g.answerAgent(id, true)}>{yes}</button>}
      <button className="h-stamp" onClick={() => g.answerAgent(id, false)}>No, thank you</button>
      {o.people.map((p) => <PersonLink key={p} id={p} />)}
      <span className="h-contingency">
        {blocked.length ? `${blocked.join(' ')} ` : ''}{gone ? 'That script has left your desk. ' : ''}{o.kind !== 'script' && !gone && !script ? `You have no ${(ctx.db.genres[o.genre]?.name ?? '').toLowerCase()} script yet, so a yes only adds them to your shortlist. ` : ''}
        {left <= 0 ? 'Last week to answer.' : `${left} week${left === 1 ? '' : 's'} left to answer.`}
      </span>
    </div>
  );
}

function ending(o: AgentOffer, name: string): string {
  switch (o.answer) {
    case 'interested': return `You said yes. ${name} is waiting to be cast; if it doesn't happen within a couple of months, the agent will remember.`;
    case 'taken': return o.kind === 'script' ? 'You bought it. It is in development.' : `${name} got the job.`;
    case 'passed': return 'You said no. No hard feelings.';
    case 'lost': return `Too late: ${name} signed for ‘${o.lostTo}’.`;
    case 'dropped': return `You said yes, then never cast ${name}.`;
    default: return 'You never answered.';
  }
}

const KIND: Record<AgentOffer['kind'], string> = { client: 'offered', part: 'wants a part', newcomer: 'introduced', package: 'package', script: 'brought a script' };
const ANSWER: Record<string, string> = { interested: 'you said yes', taken: 'done', passed: 'you passed', ignored: 'never answered', dropped: 'said yes, never cast', lost: 'signed elsewhere' };

/** The agents in business this year: who they represent, how you've dealt with them, how their word has held up. */
export function AgentsPage({ agentId }: { agentId?: string }) {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const save = g.save!;
  const cards = agentCards(ctx, save);
  const on = cards.find((c) => c.agent.id === agentId);
  const word = (c: AgentCard) => { const n = c.record.right + c.record.wrong; return n ? `${c.record.right} of ${n}` : '—'; };
  const letters = (save.agents?.offers ?? []).filter((o) => o.agentId === agentId).reverse();
  return (
    <div className="h-sheet tex h-page">
      <div className="h-sheet-head"><h1>Agents</h1><span className="h-actions"><button className="h-btn ghost" onClick={() => g.setView({ kind: 'talent' })}>All talent</button></span></div>
      <p className="skillkey"><span><b>Their word</b> is how often what they told you about a client's temperament has held up, going by what you've since learned about them.</span></p>
      <table className="h-table num agents">
        <thead><tr><th>Agent</th><th>Agency</th><th>Biggest names</th><th className="r">Clients</th><th className="r">Deals done</th><th className="r">You passed</th><th className="r">Left hanging</th><th className="r">Their word</th></tr></thead>
        <tbody>{cards.map((c) => (
          <tr key={c.agent.id} className={`link ${c.agent.id === agentId ? 'you' : ''}`} onClick={() => g.setView({ kind: 'agents', agentId: c.agent.id })}>
            <td><b>{c.agent.name}</b>{c.open > 0 && <span className="tag">{c.open} waiting</span>}</td><td>{c.agent.agency}</td>
            <td>{c.clients.slice(0, 3).map((id, i) => <span key={id}>{i > 0 && ', '}<PersonLink id={id} /></span>)}</td>
            <td className="r">{c.clients.length}</td><td className="r">{c.record.taken}</td><td className="r">{c.record.passed}</td><td className="r">{c.record.ignored + c.record.dropped}</td><td className="r">{word(c)}</td>
          </tr>
        ))}</tbody>
      </table>
      {on ? (
        <>
          <h3 className="h-kicker">{on.agent.name}, {on.agent.agency}</h3>
          <p className="fin-note">{on.agent.bio}</p>
          <div className="studio-cols">
            <section><h3 className="h-kicker">Clients</h3>{on.clients.slice(0, 24).map((id, i, all) => <Fragment key={id}><span className="nowrap"><PersonLink id={id} />{i < all.length - 1 && ','}</span> </Fragment>)}{on.clients.length > 24 && <span className="sub"> and {on.clients.length - 24} more</span>}</section>
            <section><h3 className="h-kicker">Letters this past year</h3>
              {letters.length ? letters.map((o) => <div key={o.id}>{dateLabel(fromAbsWeek(o.week))}: <PersonLink id={o.people[0]!} /> <span className="sub">{KIND[o.kind]}, {o.answer ? ANSWER[o.answer] : 'waiting for your answer'}</span></div>) : <p className="h-empty">Nothing yet.</p>}
            </section>
          </div>
        </>
      ) : <p className="h-empty">Pick an agent to see everyone they represent.</p>}
    </div>
  );
}
