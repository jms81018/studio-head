/**
 * The production report (docs/proposals/production.md, P1): one line a week from a film's set. Information only, worked out from
 * what has already happened and what the studio already knows, never from anything hidden or still to come.
 */
import { Rng } from '../rng/rng';
import { absWeek } from '../ai/bots';
import { list } from '../model/pack';
import { knownRange } from '../sim/discovery';
import { personStatsAt } from '../sim/aging';
import type { SimContext } from '../sim/quality';
import { clamp } from '../sim/util';
import type { PlaySave, Production } from './state';

export type SetMood = 'easy' | 'businesslike' | 'tense' | 'poisonous';
export interface SetReport {
  /** Shooting days done and planned (five a week). */
  day: number;
  days: number;
  /** Days lost to delays so far. */
  behind: number;
  /** Spent on the shoot so far, and what the plan said by now. */
  spent: number;
  planned: number;
  mood: SetMood;
  quote: string;
}

/** Undefined unless it is shooting this week. */
export function setReport(ctx: SimContext, play: PlaySave, p: Production): SetReport | undefined {
  const now = absWeek(play.date), { shootStart, wrap } = p.schedule;
  if (now < shootStart || now >= wrap) return undefined;
  const past = (p.incidents ?? []).filter((i) => i.week <= now);
  const lost = past.filter((i) => i.kind === 'overrun' && i.choice).reduce((s, i) => s + (i.weeks ?? 0), 0);
  const weeks = Math.max(1, wrap - shootStart), done = now - shootStart + 1;
  const budget = p.budget - (p.contingency?.held ?? 0), planned = budget * clamp(done / Math.max(1, weeks - lost), 0, 1);
  const spent = budget * clamp(done / weeks, 0, 1) + (p.contingency?.used ?? 0);

  // The mood: trouble weighs most, then good dailies, then tempers we have already learned about.
  let heat = 0;
  for (const i of past) heat += { clash: 2.5, walkout: 2.5, injury: 1, overage: 0.5, overrun: 1, dailies: -1.5 }[i.kind as string] ?? 0;
  const people = [p.directorId, ...p.cast.filter((c) => c.role !== 'cameo' && c.role !== 'ensemble').slice(0, 4).map((c) => c.personId)];
  for (const id of people) {
    const who = ctx.db.actors[id] ?? ctx.db.directors[id];
    if (!who) continue;
    const hidden = personStatsAt(ctx.cfg, who, play.date, ctx.statChanges).hidden as Record<string, number | undefined>;
    const learned = (stat: 'ego' | 'professionalism') => {
      const truth = hidden[stat], seen = play.discovered[id]?.[stat];
      if (truth === undefined || !seen) return 50;
      const r = knownRange(ctx.cfg, play.discovered, play.saveSeed, id, stat, truth);
      return (r.lo + r.hi) / 2;
    };
    heat += Math.max(0, learned('ego') - 65) / 25 - Math.max(0, learned('professionalism') - 70) / 40;
  }
  const mood: SetMood = heat >= 3 ? 'poisonous' : heat >= 1.2 ? 'tense' : heat <= -0.6 ? 'easy' : 'businesslike';
  // One shuffled deck a shoot, dealt a week at a time: no line comes round again until they all have.
  const lines = new Rng(`${play.saveSeed}:set:${p.id}:${mood}`).shuffle([...list(ctx.db, `headlines.set_${mood}`)]);
  const quote = lines.length ? lines[(done - 1) % lines.length]! : '';
  return { day: Math.min(done, weeks) * 5, days: weeks * 5, behind: lost * 5, spent: Math.round(spent), planned: Math.round(planned), mood, quote };
}
