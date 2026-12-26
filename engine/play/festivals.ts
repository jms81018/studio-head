/**
 * Festivals (docs/proposals/release.md, F2). On in the base game (owner).
 *
 * A finished film can be entered for a fee. If it is picked, it premieres there: the critics' reviews are published weeks before
 * it opens, good ones add hype and bad ones cost it, and it may win the top prize. The prize is honor: legacy points and a line
 * on the poster, never money. Rivals' films only make news. Every festival rolls its own dice.
 */
import { Rng } from '../rng/rng';
import { absWeek, fromAbsWeek } from '../ai/bots';
import type { Festival } from '../model/entities';
import type { Review } from '../sim/reception';
import { convertMoney } from '../sim/economy';
import type { SimContext } from '../sim/quality';
import { clamp } from '../sim/util';
import { campaignOf } from './campaign';
import { competitorsAround } from './desk';
import { citiesWeek } from './pattern';
import type { PlaySave, Production } from './state';

export interface FestivalEntry { id: string; week: number; paid: number; state: 'entered' | 'picked' | 'passed'; prize?: boolean }
export interface Notices { criticScore: number; audienceScore: number; reviews: Review[] }

export const festivalsOn = (ctx: SimContext) => ctx.cfg.festivals.enabled;
const runs = (f: Festival, year: number) => (f.from === undefined || year >= f.from) && (f.to === undefined || year <= f.to);
/** The festivals held in an absolute week. */
export const festivalsIn = (ctx: SimContext, week: number): Festival[] =>
  festivalsOn(ctx) ? Object.values(ctx.db.festivals).filter((f) => f.week - 1 === ((week % 52) + 52) % 52 && runs(f, Math.floor(week / 52))).sort((a, b) => (a.id < b.id ? -1 : 1)) : [];

export const entryFee = (ctx: SimContext, year: number) => Math.round(convertMoney(ctx.cfg, ctx.cfg.festivals.fee, ctx.cfg.economy.baseYear, year, 'productionCost'));

export interface FestivalOption { festival: Festival; week: number; fee: number; problem?: string }
/** The festivals between now and the opening, and why any of them won't do. */
export function festivalOptions(ctx: SimContext, play: PlaySave, p: Production): FestivalOption[] {
  const now = absWeek(play.date), opens = p.pattern === 'platform' ? citiesWeek(ctx, p) : absWeek(p.release), out: FestivalOption[] = [];
  if (!festivalsOn(ctx) || p.result || p.platform || p.notices) return out;
  for (let w = now + 1; w < opens; w++) for (const festival of festivalsIn(ctx, w)) {
    const fee = entryFee(ctx, Math.floor(w / 52));
    const problem = p.festival?.state === 'entered' ? 'It is already entered somewhere.'
      : w < p.schedule.ready ? 'It won’t be finished in time.'
        : w - now < ctx.cfg.festivals.enterWeeks ? 'Entries have closed.'
          : fee > play.cash ? 'Not enough cash.' : undefined;
    out.push({ festival, week: w, fee, ...(problem ? { problem } : {}) });
  }
  return out;
}

/** The next festivals a film could be ready for, whenever it opens: entering one means opening after it. */
export function festivalsAhead(ctx: SimContext, play: PlaySave, p: Production, count = 2): { festival: Festival; week: number }[] {
  const out: { festival: Festival; week: number }[] = [], from = Math.max(p.schedule.ready, absWeek(play.date) + ctx.cfg.festivals.enterWeeks);
  if (!festivalsOn(ctx) || p.result || p.platform || p.notices) return out;
  for (let w = from; w < from + 52 && out.length < count; w++) for (const festival of festivalsIn(ctx, w)) out.push({ festival, week: w });
  return out.slice(0, count);
}

/** How much a festival's programmers like a film, against its standard: its reviews as they'll read, its genre, the studio's name, and luck. */
export function appeal(ctx: SimContext, play: PlaySave, f: Festival, p: Production, critic: number, rng: Rng): number {
  const c = ctx.cfg.festivals;
  return critic + (f.tastes[p.pitch.script.genre] ?? 0) + (c.prestige * ((ctx.db.studios[play.studioId]?.prestige ?? 50) - 50)) / 50 + rng.normal(0, c.sd);
}

export interface FestivalOutcome { festival: Festival; picked: boolean; prize: boolean; hype: number; notices: Notices }
/** The festival a film is entered in is on this week: is it picked, how did it go, did it win. Changes the film. */
export function festivalWeek(ctx: SimContext, play: PlaySave, p: Production, now: number, notices: () => Notices): FestivalOutcome | undefined {
  const e = p.festival, festival = e && ctx.db.festivals[e.id], c = ctx.cfg.festivals;
  if (!e || !festival || e.state !== 'entered' || e.week > now || p.result) return undefined;
  const n = notices(), rng = new Rng(`${play.saveSeed}:festival:${festival.id}:${now}:${p.id}`);
  const picked = now >= p.schedule.ready && appeal(ctx, play, festival, p, n.criticScore, rng) >= festival.standard;
  if (!picked) { p.festival = { ...e, state: 'passed' }; return { festival, picked, prize: false, hype: 0, notices: n }; }
  // The jury compares it with a field of good films; the genre it likes helps here too.
  const field = festival.standard + c.field + Math.abs(rng.normal(0, c.sd));
  const prize = n.criticScore + (festival.tastes[p.pitch.script.genre] ?? 0) / 2 >= field;
  const hype = Math.round(clamp((n.criticScore - c.par) * c.hype + (prize ? c.prizeHype : 0), -c.maxHype, c.maxHype) * 10) / 10;
  p.festival = { ...e, state: 'picked', ...(prize ? { prize } : {}) };
  p.notices = n;
  const k = campaignOf(p);
  p.campaign = { ...k, swing: Math.round((k.swing + hype) * 10) / 10, lines: [...k.lines, { week: now, kind: 'festival', points: hype, counts: true, text: `${festival.shortName ?? festival.name}: ${prize ? 'it won the top prize' : hype >= 0 ? 'a warm premiere' : 'a cold premiere'}. Critics ${n.criticScore}.` }] };
  return { festival, picked, prize, hype, notices: n };
}

/** The rival film that takes a festival's top prize when ours doesn't: news only. */
export function rivalWinner(ctx: SimContext, play: PlaySave, f: Festival, now: number): { title: string; studioId: string } | undefined {
  const seen = new Set<string>(), all: { title: string; studioId: string; s: number }[] = [];
  for (let d = 2; d <= 14; d += 4) for (const c of competitorsAround(ctx, play, fromAbsWeek(now + d))) {
    if (seen.has(c.record.id) || c.record.studioId === play.studioId) continue;
    seen.add(c.record.id);
    all.push({ title: c.record.title, studioId: c.record.studioId, s: c.record.criticScore + (f.tastes[c.record.genre] ?? 0) });
  }
  const best = all.sort((a, b) => b.s - a.s || (a.title < b.title ? -1 : 1))[0];
  return best && best.s >= f.standard ? best : undefined;
}
