/** The studio's own dates, for the Calendar page: read from the save, nothing here changes the game. */
import type { SimContext } from '../sim/quality';
import { hypeEnabled, trailerWeeksBefore } from '../sim/hype';
import { campaignOf } from './campaign';
import type { PlaySave, Production } from './state';
import { absWeek } from '../ai/bots';
import { myDeadlines } from './rights';
import { openPromises } from './canon';
import { openDeals } from './contracts';
import { anyName } from './player';

export type CalendarKind = 'shoot' | 'wrap' | 'ready' | 'trailer' | 'campaign' | 'tour' | 'opening' | 'script' | 'board' | 'rights' | 'promise' | 'deal' | 'festival';

export interface CalendarEvent {
  /** Absolute week. */
  week: number;
  kind: CalendarKind;
  /** The film's or script's title; empty for the board. */
  title: string;
  text: string;
  filmId?: string;
}

const LABEL: Record<CalendarKind, string> = {
  shoot: 'starts shooting', wrap: 'wraps', ready: 'is finished', trailer: 'trailer', campaign: 'campaign money goes out',
  festival: 'festival', tour: 'press tour', opening: 'opens', script: 'script due', rights: 'rights end unless a film starts shooting', promise: 'audiences stop waiting for more', deal: 'deal with us ends', board: "The board's verdict and new goals",
};

function filmDates(ctx: SimContext, p: Production): [CalendarKind, number][] {
  const r = absWeek(p.release);
  const out: [CalendarKind, number][] = [
    ['shoot', p.schedule.shootStart], ['wrap', p.schedule.wrap], ['ready', p.schedule.ready],
    ['campaign', r - ctx.cfg.studioSim.marketingWeeksBefore], ['opening', r],
  ];
  if (hypeEnabled(ctx)) {
    const c = campaignOf(p);
    out.push(['trailer', c.trailerRan ?? r - trailerWeeksBefore(ctx, c.trailer)]);
    if (p.festival) out.push(['festival', p.festival.week]);
    if (c.tour.length) out.push(['tour', c.tourRan ?? r - ctx.cfg.hype.tour.weeksBefore]);
  }
  return out;
}

/** Everything of the studio's own between two absolute weeks (from inclusive, to exclusive), in order. */
export function studioCalendar(ctx: SimContext, save: PlaySave, from: number, to: number): CalendarEvent[] {
  const out: CalendarEvent[] = [];
  const onSlate = new Set(save.slate.map((p) => p.id));
  for (const p of save.slate) {
    for (const [kind, week] of filmDates(ctx, p)) out.push({ week, kind, title: p.pitch.script.title, text: LABEL[kind], filmId: p.id });
  }
  for (const f of save.films) {
    if (f.id && onSlate.has(f.id)) continue;
    out.push({ week: absWeek(f.release), kind: 'opening', title: f.title, text: 'opened', ...(f.id ? { filmId: f.id } : {}) });
  }
  for (const c of save.commissions ?? []) out.push({ week: c.due, kind: 'script', title: ctx.db.genres[c.genre]?.name ?? 'Commissioned', text: LABEL.script });
  for (const d of openDeals(save)) out.push({ week: d.until, kind: 'deal', title: anyName(ctx.db, save.player, d.personId), text: LABEL.deal });
  for (const p of openPromises(save)) out.push({ week: p.due, kind: 'promise', title: p.title, text: LABEL.promise });
  for (const d of myDeadlines(ctx, save)) out.push({ week: d.week, kind: 'rights', title: d.property.name, text: d.end.why === 'unused' ? LABEL.rights : 'rights end' });
  if (save.board) for (let y = save.date.year + 1; absWeek({ year: y, week: 1 }) < to; y++) out.push({ week: absWeek({ year: y, week: 1 }), kind: 'board', title: '', text: LABEL.board });
  return out.filter((e) => e.week >= from && e.week < to).sort((a, b) => a.week - b.week);
}
