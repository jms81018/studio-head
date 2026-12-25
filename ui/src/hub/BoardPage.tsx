import {
  boardMoney, boardMood, difficultyOf, firingRule, goalProgress, ledgerProfit, pastGoalText, yearOutcome, type BoardGoal,
} from '../../../engine';
import { LineChart } from '../design/LineChart';
import { money } from '../game/format';
import { ctxOf, useGame } from '../game/store';

const IS_MONEY = new Set<string>(['profit', 'cash', 'hit', 'genre_hit', 'rival']);
const amount = (kind: string, v: number) => (IS_MONEY.has(kind) ? boardMoney(v).replace('$-', '−$') : String(Math.round(v)));

/** What the board wants, what it thinks of you, and what it can do about it. */
export function BoardPage() {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const save = g.save!;
  const b = save.board;
  const d = difficultyOf(ctx.cfg, save.settings);
  if (d.freePlay || !b) {
    return (
      <div className="h-sheet h-page boardpage">
        <div className="h-sheet-head"><h1>Board</h1></div>
        <p className="h-empty">{d.freePlay ? 'This is a Free Play game: no board, no goals and no firing.' : 'The board meets in January.'}</p>
      </div>
    );
  }
  const studio = ctx.db.studios[save.studioId]!;
  const cfg = ctx.cfg.board;
  const line = ctx.cfg.difficulty.thinIce;
  const rule = firingRule(d);
  const open = !b.goals.length && b.proposed.length > 0;
  const rows = goalProgress(save, g.world!);
  const o = yearOutcome(save, g.world!, b.year, b.cashLow);
  const interest = save.ledger.find((l) => l.year === b.year)?.interest ?? 0;
  const mustBeat = (goal: BoardGoal) => (goal.kind === 'rival' ? o.rivalBest[goal.rival ?? ''] ?? 0 : goal.target);
  const points = [
    { x: save.startYear - 0.01, y: cfg.startConfidence, label: `Start, ${save.startYear}`, value: String(cfg.startConfidence) },
    ...b.history.map((h) => ({ x: h.year + 1, y: h.confidence, label: `Verdict on ${h.year}`, value: String(h.confidence) })),
    { x: save.date.year + save.date.week / 52, y: b.confidence, label: 'Now', value: String(b.confidence) },
  ];
  const twoYears = b.history.slice(-2);
  return (
    <div className="h-sheet h-page boardpage">
      <div className="h-sheet-head"><h1>Board</h1><span className="sub">Confidence <b>{b.confidence}</b> of 100: the board is <b>{boardMood(b.confidence)}</b></span></div>
      {b.thinIce && <p className="h-alert board-ice">You are on thin ice. {rule === 'warned' ? `Get above ${line} by the January verdict.` : ''}</p>}

      <h3 className="h-kicker">{open ? `Proposed for ${b.year}: strike one` : `Goals for ${b.year}`}</h3>
      <table className="h-table num goals">
        <thead><tr><th>Goal</th><th className="r" title="Confidence gained if met, lost if missed">Worth</th>{open ? <th /> : <><th className="wide">So far</th><th className="r">Now</th><th className="r">Needs</th><th>Standing</th></>}</tr></thead>
        <tbody>{rows.map(({ goal, actual, met, share }) => (
          <tr key={goal.id}>
            <td><b>{goal.text}</b></td>
            <td className="r">+{goal.weight} / −{Math.round(goal.weight * cfg.lossScale)}</td>
            {open ? <td className="r"><button className="h-btn ghost" onClick={() => g.strike(goal.id)}>Strike this one</button></td> : (
              <>
                <td className="wide"><span className={`goalbar${met ? ' met' : ''}`}><i style={{ width: `${Math.round(share * 100)}%` }} /></span></td>
                <td className="r">{amount(goal.kind, actual)}</td>
                <td className="r">{goal.kind === 'rival' && !mustBeat(goal) ? 'no rival opening yet' : amount(goal.kind, mustBeat(goal))}</td>
                <td className={met ? 'good' : ''}>{goal.kind === 'cash' ? (met ? 'Holding' : <span className="bad">Missed</span>) : met ? 'Met so far' : 'Not yet'}</td>
              </>
            )}
          </tr>
        ))}</tbody>
      </table>
      <p className="fin-note">{open
        ? <>Striking a goal costs {cfg.strikeCost} confidence. Say nothing for {cfg.strikeWeeks} weeks and the board drops its least important one for free.</>
        : <>Judged in January. Meet all of them for {cfg.allMetBonus} extra; miss all of them in a losing year and it costs {Math.round(cfg.noneMetPenalty * cfg.lossScale)} more.</>}
        {interest > 0 && <> The board looks at profit before bank interest ({money(interest)} so far this year).</>}</p>

      <div className="fin-top">
        <section>
          <h3 className="h-kicker">Confidence over time</h3>
          <LineChart title="Board confidence" min={0} max={100} format={(v) => String(Math.round(v))} points={points}
            marks={rule === 'never' ? [] : [{ y: line, label: 'thin ice', tone: 'bad' }]} />
        </section>
        <section>
          <h3 className="h-kicker">Your job</h3>
          <p className="fin-note">{rule === 'never'
            ? <>{d.jobSecurity ? 'Job security is on' : 'At this difficulty'}{d.jobSecurity ? ': the' : ' the'} board never fires you. Confidence still shows what it thinks of you.</>
            : rule === 'warned'
              ? <>A January verdict below <b>{line}</b> puts you on thin ice. A second one in a row costs you the job, unless the studio made money over those two years or is still worth what it was when you took over, allowing for prices.</>
              : <>The board fires you at any January verdict that leaves confidence at <b>zero</b>. Below {line} it warns you. Nothing else protects you.</>}</p>
          {rule === 'warned' && twoYears.length > 0 && twoYears.every((y) => y.profit !== undefined) && (
            <p className="fin-note">Last {twoYears.length === 1 ? 'year' : 'two years'}: <b className={twoYears.reduce((t, y) => t + y.profit!, 0) < 0 ? 'bad' : 'good'}>{money(twoYears.reduce((t, y) => t + y.profit!, 0))}</b>.</p>
          )}
          <p className="fin-note">{b.ratchet > 1.001 ? 'You have been meeting every goal, so targets are higher than usual.' : b.ratchet < 0.999 ? 'After a year with every goal missed, targets are lower than usual.' : 'Targets rise after a year with every goal met and ease after one with every goal missed.'}</p>
          {ctx.cfg.board.rerunsWhenSold && !!save.tv?.shows.length && <p className="fin-note">The board counts a show’s reruns in the year they are sold, not again as the money comes in.</p>}
        </section>
      </div>

      <h3 className="h-kicker">Past verdicts</h3>
      {b.history.length ? (
        <table className="h-table num">
          <thead><tr><th>Year</th><th>Goals</th><th className="r">Met</th><th className="r">Profit</th><th className="r">Confidence</th></tr></thead>
          <tbody>{[...b.history].reverse().map((h) => {
            const books = save.ledger.find((l) => l.year === h.year);
            const profit = h.profit ?? (books ? ledgerProfit(books) : undefined);
            return (
              <tr key={h.year}>
                <td><b>{h.year}</b></td>
                <td>{h.goals.map((x) => <div key={x.id} className="past-goal"><b className={x.met ? 'good' : 'bad'}>{x.met ? '✓' : '✗'}</b> {pastGoalText(ctx, studio, x) ?? x.kind} <span className="sub">got {amount(x.kind, x.actual)}</span></div>)}</td>
                <td className="r">{h.goals.filter((x) => x.met).length} of {h.goals.length}</td>
                <td className={`r${(profit ?? 0) < 0 ? ' bad' : ''}`}>{profit === undefined ? '—' : money(profit)}{!!books?.rerunsAhead && <div className="sub">{books.rerunsAhead > 0 ? `${money(books.rerunsAhead)} of it is reruns sold, not yet paid` : `without ${money(-books.rerunsAhead)} of reruns counted before`}</div>}</td>
                <td className="r">{h.confidence}</td>
              </tr>
            );
          })}</tbody>
        </table>
      ) : <p className="h-empty">The first verdict comes in January {b.year + 1}.</p>}
    </div>
  );
}
