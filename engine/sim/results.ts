import type { CastSlot } from '../model/production';
import type { DiscoveredStats, GameDate, KnownRange, StatChange } from '../model/world';
import type { Rng } from '../rng/rng';
import { knownRange, narrowRange } from './discovery';
import { priceIndex } from './economy';
import type { PerformanceResult, SimContext } from './quality';
import { clamp } from './util';

export function verdictFor(ctx: SimContext, roi: number): string {
  for (const [min, name] of ctx.cfg.results.verdicts) if (roi >= min) return name;
  return ctx.cfg.results.verdicts.at(-1)![1];
}

/**
 * Draw falls after flops and rises (by less) after hits.
 * Leads take the full change, co-leads and supporting players a share, ensemble and cameos nothing.
 */
export function drawChanges(
  ctx: SimContext, cast: readonly CastSlot[], performances: readonly PerformanceResult[], roi: number,
  date: GameDate, filmId: string, title: string,
): StatChange[] {
  const r = ctx.cfg.results;
  let base = 0;
  let kind: 'flop' | 'hit' | null = null;
  if (roi < r.flopBelow) {
    base = -(r.flopMin + (r.flopMax - r.flopMin) * clamp((r.flopBelow - roi) / r.flopBelow, 0, 1));
    kind = 'flop';
  } else if (roi >= r.hitFrom) {
    base = r.hitMin + (r.hitMax - r.hitMin) * clamp(Math.log2(roi / r.hitFrom) / Math.log2(3), 0, 1);
    kind = 'hit';
  }
  const out: StatChange[] = [];
  for (const slot of cast) {
    const share = slot.role === 'lead' || slot.role === 'voice' ? 1 : slot.role === 'co_lead' ? ctx.cfg.casting.coLeadDrawChange : slot.role === 'supporting' ? r.supportingShare : 0;
    let delta = base * share;
    const perf = performances.find((p) => p.personId === slot.personId);
    const inspired = perf?.inspired ?? false;
    if (inspired) delta += r.inspiredDraw;
    delta = Math.round(delta);
    if (delta === 0) continue;
    const reason = inspired && kind !== 'flop'
      ? `inspired against-type turn in ${title}`
      : kind === 'flop' ? `${title} flopped` : kind === 'hit' ? `${title} was a hit` : `buzz from ${title}`;
    out.push({ personId: slot.personId, date, stat: 'draw', delta, kind: 'fame', reason, sourceId: filmId });
  }
  return out;
}

export interface LegacyInputs {
  criticScore: number;
  audienceScore: number;
  worldwide: number;
  year: number;
  inspired: boolean;
  magic: boolean;
}

/** Long-term standing of a film: acclaim, love, and box office relative to its era. */
export function legacyPoints(ctx: SimContext, x: LegacyInputs): number {
  const r = ctx.cfg.results;
  const tix = priceIndex(ctx.cfg, 'ticketPrice', x.year) / priceIndex(ctx.cfg, 'ticketPrice', ctx.cfg.economy.baseYear);
  const eraHit = ctx.cfg.boxOffice.baseOpening * tix * r.eraTypicalOpenings * ctx.cfg.boxOffice.legsBase;
  const box = Math.max(0, Math.log2(Math.max(1, x.worldwide) / eraHit));
  return Math.round(
    r.legacyCritic * Math.max(0, x.criticScore - 70) + r.legacyAudience * Math.max(0, x.audienceScore - 70)
      + r.legacyBoxOffice * box + (x.inspired ? r.legacyInspired : 0) + (x.magic ? r.legacyMagic : 0),
  );
}

export interface Discovery {
  personId: string;
  stat: string;
  range: KnownRange;
}

/**
 * Results reveal hidden stats: ranges narrow for the cast's consistency and the
 * director's, and a troubled production exposes ego and professionalism fast.
 * Returns the new ranges; the caller writes them into the save.
 */
export function discoveriesFromFilm(
  ctx: SimContext, saveSeed: string, discovered: DiscoveredStats, rng: Rng,
  people: readonly { personId: string; hidden: Record<string, number>; isDirector: boolean; isLead: boolean }[],
  troubled: boolean,
): Discovery[] {
  const r = ctx.cfg.results;
  const out: Discovery[] = [];
  const narrow = (personId: string, stat: string, truth: number, factor: number) => {
    const cur = knownRange(ctx.cfg, discovered, saveSeed, personId, stat, truth);
    const next = narrowRange(rng, cur, truth, Math.floor((cur.hi - cur.lo) * factor));
    if (next.lo !== cur.lo || next.hi !== cur.hi) out.push({ personId, stat, range: next });
  };
  for (const p of people) {
    if (p.hidden.consistency !== undefined) narrow(p.personId, 'consistency', p.hidden.consistency, r.revealConsistency);
    if (p.isDirector || p.isLead) {
      const f = troubled ? r.revealTroubled : r.revealProfessionalism;
      if (p.hidden.professionalism !== undefined) narrow(p.personId, 'professionalism', p.hidden.professionalism, f);
      if (troubled && p.hidden.ego !== undefined) narrow(p.personId, 'ego', p.hidden.ego, r.revealTroubled);
    }
  }
  return out;
}
