import { useState } from 'react';
import { absWeek, buyoutPrice, contractsOn, dealFee, dealWith, fromAbsWeek, holdOf, marketFee, mostFilms, openDeals, payout, poolCharacter, rivalDeal, talkProblem, type Deal, type DealAnswer } from '../../../engine';
import { dateLabel, money } from '../game/format';
import { ctxOf, useGame } from '../game/store';
import { PersonLink } from './Talent';

const STATE: Record<Deal['state'], string> = { open: 'running', done: 'all films made', ended: 'ran out', bought_out: 'bought out', lapsed: 'lapsed' };

/** One person's deal with us: what is left of it, holding a date, and talks. */
export function DealBox({ personId }: { personId: string }) {
  const g = useGame();
  const ctx = ctxOf(g)!, save = g.save!;
  const d = dealWith(save, personId), now = absWeek(save.date);
  const market = marketFee(ctx, personId, save.date);
  const [open, setOpen] = useState(false);
  const [films, setFilms] = useState(Math.min(3, mostFilms(ctx, save, personId)));
  const [years, setYears] = useState(3);
  const [step, setStep] = useState(10);
  const [fee, setFee] = useState(Math.round(market));
  const [said, setSaid] = useState<DealAnswer | null>(null);
  const [error, setError] = useState('');
  const [ahead, setAhead] = useState(() => Math.min(ctx.cfg.contracts.holdWeeks, Math.max(4, ...save.bookings.filter((b) => b.personId === personId && !b.hold).map((b) => b.to - now))));
  const c = ctx.cfg.contracts;
  const problem = talkProblem(ctx, save, personId);
  const held = holdOf(save, personId);
  const theirs = rivalDeal(save, personId);
  const name = (id: string) => ctx.db.studios[id]?.name ?? 'Another studio';
  const run = (f: () => void) => { try { f(); setError(''); } catch (e) { setError((e as Error).message); } };
  const total = Array.from({ length: films }, (_, k) => fee * Math.pow(1 + step / 100, k)).reduce((a, b) => a + b, 0);
  return (
    <section className="pn dealbox">
      <h3 className="bar">Contract<small>{d ? `${d.films - d.used} of ${d.films} films left` : theirs ? 'signed elsewhere' : 'film by film'}</small></h3>
      <div className="sec">
        {theirs && <p>Signed to {name(theirs.studioId)} until about {fromAbsWeek(theirs.until).year}. <span className="sub">Borrowing them adds {Math.round(c.rivals.loan * 100)}% to their fee.</span></p>}
        {d?.offer && <div className="demand"><p><b>{name(d.offer.studioId)}</b> offers {money(d.offer.fee)} a film from the day our deal ends. Answer by {dateLabel(fromAbsWeek(d.offer.by))}.</p>
          <div className="row"><button type="button" className="primary" onClick={() => run(() => g.answerDeal(d.id, 'match'))}>Match it for {Math.max(2, d.films - d.used)} films</button><button type="button" onClick={() => run(() => g.answerDeal(d.id, 'let_go'))}>Let them go</button></div></div>}
        {d?.request && <div className="demand"><p>Asks for {money(d.request.fee)} for the next film, instead of {money(dealFee(d))}.</p>
          <div className="row"><button type="button" onClick={() => run(() => g.answerDeal(d.id, 'raise'))}>Give the raise</button><button type="button" onClick={() => run(() => g.answerDeal(d.id, 'refuse'))}>Hold them to the deal</button></div></div>}
        {d?.goes && <p className="bad">Going to {name(d.goes)} when our deal ends.</p>}
        {d && <>
          <table className="kv"><tbody>
            <tr><td>Next film</td><td><b>{money(dealFee(d))}</b> <span className="sub">as a lead; the market says {money(market)}</span></td></tr>
            <tr><td>Until</td><td>{dateLabel(fromAbsWeek(d.until))}</td></tr>
            {d.characterId && <tr><td>As</td><td>{poolCharacter(ctx, save, d.characterId)?.name}</td></tr>}
            <tr><td>If it runs out</td><td>{money(payout(ctx, d))}</td></tr>
          </tbody></table>
          <div className="row">{held ? <><span>Holding from {dateLabel(fromAbsWeek(held.from))}</span><button type="button" onClick={() => run(() => g.holdDate(personId))}>Let it go</button></>
            : <><label>Hold a start in <input type="number" min={0} max={c.holdWeeks} value={ahead} onChange={(e) => setAhead(Number(e.target.value))} /> weeks</label><button type="button" onClick={() => run(() => g.holdDate(personId, now + ahead))}>Hold</button></>}
            <button type="button" onClick={() => run(() => g.endDeal(d.id))} title="End the deal today">Buy out, {money(buyoutPrice(ctx, d))}</button></div>
        </>}
        {!open ? <><button type="button" disabled={!!problem} onClick={() => setOpen(true)}>{d ? 'Renew' : 'Offer several films'}</button>{problem && !d && <span className="sub"> {problem}</span>}</>
          : <div className="dealform">
            <label>Films <input type="number" min={c.films[0]} max={c.films[1]} value={films} onChange={(e) => setFilms(Number(e.target.value))} /></label>
            <label>Years <input type="number" min={c.years[0]} max={c.years[1]} value={years} onChange={(e) => setYears(Number(e.target.value))} /></label>
            <label>First film, $K <input type="number" min={0} step={5} value={Math.round(fee / 1000)} onChange={(e) => setFee(Number(e.target.value) * 1000)} /></label>
            <label>Raise a film, % <input type="number" min={0} max={c.stepMax * 100} value={step} onChange={(e) => setStep(Number(e.target.value))} /></label>
            <p className="sub">{money(total)} for all {films} as a lead, smaller parts for less. {money(fee * c.advanceShare)} now, off the first fee. Films you never make cost {Math.round(c.payoutShare * 100)}% of their fee.</p>
            <div className="row"><button type="button" className="primary" disabled={!!problem || fee <= 0 || fee * c.advanceShare > save.cash} onClick={() => run(() => { const a = g.offerDeal(personId, { films, years, fee, step: step / 100 }); setSaid(a); if (a.says === 'yes') setOpen(false); })}>Make the offer</button>
              <button type="button" onClick={() => setOpen(false)}>Leave it</button></div>
          </div>}
        {said && <p role="status" className={said.says === 'yes' ? 'good' : said.says === 'gone' ? 'bad' : ''}>{said.text}{said.ask && <> <button type="button" onClick={() => setFee(said.ask!)}>Use {money(said.ask)}</button></>}</p>}
        {error && <p role="alert" className="bad">{error}</p>}
      </div>
    </section>
  );
}

/** Everyone we have signed for several films, and what it would cost not to use them. */
export function DealsPage() {
  const g = useGame();
  const ctx = ctxOf(g)!, save = g.save!, now = absWeek(save.date);
  const open = openDeals(save).sort((a, b) => a.until - b.until), past = (save.deals ?? []).filter((d) => d.state !== 'open').reverse();
  return (
    <div className="h-sheet h-page">
      <div className="h-sheet-head"><h1>Deals</h1><span className="h-actions"><button className="h-btn ghost" onClick={() => g.setView({ kind: 'talent' })}>All talent</button></span></div>
      {!contractsOn(ctx) ? <p className="h-empty">People are hired film by film in this game.</p> : <>
        <p className="skillkey"><span>A deal fixes the price for several films. Films you don’t make by its end are paid out in part. Make an offer from someone’s page.</span></p>
        {open.length ? <table className="h-table num"><thead><tr><th>Who</th><th className="r">Films left</th><th className="r">Next film</th><th className="r">Market today</th><th>Until</th><th>Date held</th><th className="r">If it runs out</th></tr></thead><tbody>
          {open.map((d) => { const m = marketFee(ctx, d.personId, save.date), f = dealFee(d), h = holdOf(save, d.personId); return <tr key={d.id}><td><PersonLink id={d.personId} />{d.characterId && <span className="sub"> as {poolCharacter(ctx, save, d.characterId)?.name}</span>}{d.offer ? <span className="tag">rival offer</span> : d.request ? <span className="tag">wants more</span> : d.goes ? <span className="tag">leaving</span> : null}</td><td className="r">{d.films - d.used} of {d.films}</td><td className={`r ${f <= m ? 'good' : 'bad'}`}>{money(f)}</td><td className="r">{money(m)}</td><td className={d.until - now <= 26 ? 'bad' : ''}>{dateLabel(fromAbsWeek(d.until))}</td><td>{h ? dateLabel(fromAbsWeek(h.from)) : '—'}</td><td className="r">{money(payout(ctx, d))}</td></tr>; })}
        </tbody></table> : <p className="h-empty">Nobody is signed for more than one film.</p>}
        {past.length > 0 && <><h3 className="h-kicker">Past deals</h3><table className="h-table num"><thead><tr><th>Who</th><th>Signed</th><th className="r">Films made</th><th>How it ended</th><th className="r">Paid to settle</th></tr></thead><tbody>
          {past.map((d) => <tr key={d.id}><td><PersonLink id={d.personId} /></td><td>{dateLabel(fromAbsWeek(d.signed))}</td><td className="r">{d.used} of {d.films}</td><td>{STATE[d.state]}</td><td className="r">{d.paidOut ? money(d.paidOut) : '—'}</td></tr>)}
        </tbody></table></>}
      </>}
    </div>
  );
}
