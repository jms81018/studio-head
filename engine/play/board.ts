/**
 * Board goals in the weekly game: the board proposes four goals each January, you strike one (or it
 * drops its least important after a couple of weeks), a July check, and the January verdict.
 * Information only until step 8. The rules themselves are in sim/board.ts.
 */
import { firingDue, shieldOf } from '../sim/board';
import { absWeek } from '../ai/bots';
import type { GameDate } from '../model/world';
import { typicalOpenings, goalActual, goalMet, judgeYear, openYear, strikeOne, boardMoney, type BoardGoal, type BoardState, type BoardYear, type YearOutcome } from '../sim/board';
import type { SimContext } from '../sim/quality';
import type { SaveWorld } from '../save/save';
import type { PlaySave } from './state';
import type { Game } from './week';

const ledgerProfit = (l: PlaySave['ledger'][number]) => l.theatrical + l.ancillary - l.spent - l.marketing - l.overhead + (l.tvIn ?? 0) - (l.tvOut ?? 0);

/** A year's profit as the board reads it. With board.rerunsWhenSold, reruns count in the year they are sold and never again as they are paid. */
export const boardProfit = (l: PlaySave['ledger'][number]) => ledgerProfit(l) + (l.rerunsAhead ?? 0);

export const boardEnabled = (ctx: SimContext) => ctx.cfg.board.enabled && Object.keys(ctx.db.board_goals).length > 0;

/** The year as the board reads it, from the ledger, your releases and the history book. */
export function yearOutcome(play: PlaySave, world: SaveWorld, year: number, cashLow: number): YearOutcome {
  const ledger = play.ledger.find((l) => l.year === year);
  const films = play.films.filter((f) => f.release.year === year);
  const rivalBest = typicalOpenings(world.films.filter((f) => f.year === year), play.studioId);
  return {
    profit: ledger ? boardProfit(ledger) : 0, releases: films.length, cashLow,
    films: films.map((f) => ({ genre: f.genre, profit: f.profit, domestic: f.domestic ?? 0, opening: f.openingWeekend, critic: f.criticScore })),
    rivalBest,
    ...(play.awardWins ? { awards: play.awardWins[year] ?? 0 } : {}),
  };
}

/** Where each goal stands so far this year (for the strip and the July memo). */
export function goalProgress(play: PlaySave, world: SaveWorld): { goal: BoardGoal; actual: number; met: boolean; share: number }[] {
  const b = play.board;
  if (!b) return [];
  const o = yearOutcome(play, world, b.year, b.cashLow);
  return (b.goals.length ? b.goals : b.proposed).map((goal) => {
    const actual = goalActual(goal, o);
    const met = goalMet(goal, o);
    const share = goal.kind === 'rival' ? (met ? 1 : actual > 0 ? 0.5 : 0) : goal.kind === 'cash' ? (met ? 1 : 0) : goal.target > 0 ? Math.max(0, Math.min(1, actual / goal.target)) : met ? 1 : 0;
    return { goal, actual, met, share };
  });
}

export const boardMood = (c: number) => (c >= 80 ? 'delighted' : c >= 55 ? 'content' : c >= 40 ? 'restless' : c >= 20 ? 'losing patience' : 'furious');

export function goalLine(g: BoardGoal, actual?: number, met?: boolean): string {
  const money = new Set(['profit', 'cash', 'hit', 'genre_hit', 'rival']);
  const a = actual === undefined ? '' : ` (${money.has(g.kind) ? boardMoney(actual) : actual}${met === undefined ? '' : met ? ', met' : ', missed'})`;
  return `${g.text}${a}`;
}

export interface BoardStep {
  /** Memos for the week: title, body, needs the player. */
  memos: { title: string; body: string; attention: boolean; strike?: boolean }[];
  verdict?: BoardYear;
  /** The board fired the player at this verdict. */
  fired?: boolean;
}

/** Run the board for a week (the week has already turned). Changes `board` in place. */
export function boardWeek(ctx: SimContext, play: PlaySave, world: SaveWorld, board: BoardState, date: GameDate): BoardStep {
  const out: BoardStep = { memos: [] };
  const studio = ctx.db.studios[play.studioId]!;
  const now = absWeek(date);
  if (date.week === 1 && board.year === date.year - 1) {
    if (board.goals.length) {
      const o = yearOutcome(play, world, board.year, board.cashLow);
      const lines = board.goals.map((g) => goalLine(g, goalActual(g, o), goalMet(g, o)));
      const before = board.confidence;
      const v = judgeYear(ctx, board, o);
      out.verdict = v;
      const met = v.goals.filter((g) => g.met).length;
      out.memos.push({
        title: `The board's verdict on ${board.year}: ${met} of ${v.goals.length}`,
        body: `${lines.map((l) => `• ${l}`).join(' ')} Confidence ${before} → ${board.confidence}: the board is ${boardMood(board.confidence)}.`,
        attention: false,
      });
      // Job security (difficulty): Easy never fires; Normal only after a thin-ice January; Hard at zero.
      const rule = ctx.cfg.board.firing;
      const line = ctx.cfg.difficulty.thinIce;
      if (rule !== 'never') {
        const worth = { cash: play.cash - (play.finance?.debt ?? 0), year: date.year };
        const due = firingDue(ctx, board, worth);
        if (due !== 'safe') {
          if (due === 'fire') out.fired = true;
          else {
            const shielded = board.thinIce ? shieldOf(ctx, board, worth) : undefined;
            board.thinIce = true;
            out.memos.push({
              title: 'You are on thin ice',
              body: shielded === 'profit'
                ? `The board's confidence is ${board.confidence}, still under ${line}, but the studio made money over the last two years, so you keep your job. The board expects the goals met.`
                : shielded === 'cash'
                ? `The board's confidence is ${board.confidence}, still under ${line}. The studio is still worth what it was when you took the job, so you keep it, for now. Lose that cushion and the board will act.`
                : rule === 'warned'
                ? `The board's confidence is ${board.confidence}, under ${line}. Chairman's words: one more year like that and we will be looking for someone else. Lift it above ${line} by next January.`
                : `The board's confidence is ${board.confidence}. If it reaches zero at a January verdict, the board will let you go.`,
              attention: true,
            });
          }
        } else delete board.thinIce;
      }
    }
  }
  if (date.week === 1 && board.year !== date.year) openBoardYear(ctx, play, board, date, out);
  board.cashLow = Math.min(board.cashLow, play.cash);
  // Nobody struck a goal: the board drops its least important itself.
  if (!board.goals.length && board.proposed.length && now >= (board.opened ?? absWeek({ year: board.year, week: 1 })) + ctx.cfg.board.strikeWeeks && board.year === date.year) {
    Object.assign(board, strikeOne(board.proposed));
    const dropped = board.proposed.find((g) => g.id === board.struck);
    out.memos.push({ title: `The board's goals for ${board.year} are set`, body: `With no word from your office, the board dropped “${(dropped?.text ?? '').replace(/\.$/, '')}”. The year's goals: ${board.goals.map((g) => `• ${g.text}`).join(' ')}`, attention: false });
  }
  if (date.week === 27 && board.goals.length && board.year === date.year) {
    const p = goalProgress(play, world);
    out.memos.push({
      title: `Midyear: ${p.filter((x) => x.met).length} of ${p.length} board goals met so far`,
      body: `${p.map((x) => `• ${goalLine(x.goal, x.actual, x.met ? true : undefined)}`).join(' ')} The board is ${boardMood(board.confidence)}.`,
      attention: false,
    });
  }
  void studio;
  return out;
}

/** A new year's proposals (also used at game start). */
export function openBoardYear(ctx: SimContext, play: PlaySave, board: BoardState, date: GameDate, out: BoardStep) {
  openYear(ctx, board, ctx.db.studios[play.studioId]!, date.year, play.saveSeed, play.cash, absWeek(date));
  out.memos.push({
    title: `The board's goals for ${date.year}: strike one`,
    body: `The board proposes four goals for ${date.year}. Strike the one you won't chase (it costs a little goodwill), or in ${ctx.cfg.board.strikeWeeks} weeks the board drops its least important. ${board.proposed.map((g) => `• ${g.text}`).join(' ')}`,
    attention: true, strike: true,
  });
}

/** The player strikes one proposed goal. */
export function strikeGoal(ctx: SimContext, game: Game, goalId: string): Game {
  const b = game.play.board;
  if (!b || b.goals.length || !b.proposed.some((g) => g.id === goalId)) return game;
  const board: BoardState = { ...b, history: [...b.history], ...strikeOne(b.proposed, goalId) };
  board.confidence = Math.max(0, board.confidence - ctx.cfg.board.strikeCost);
  const inbox = game.play.inbox.map((i) => (i.boardStrike && i.attention ? { ...i, attention: false } : i));
  return { ...game, play: { ...game.play, board, inbox } };
}
