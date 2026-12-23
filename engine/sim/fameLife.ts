import type { SimContext } from './quality';
import type { FilmRecord, StatChange } from '../model/world';
import { Rng } from '../rng/rng';
import { isWorking, personStatsAt } from './aging';

/**
 * Trial switch (aging.fameLife, off by default): how fame moves beyond the career curve, reviewed once a year in January
 * from the films of the year before. Breakouts and comebacks have to be earned by a hit; stars cool off, faster with age,
 * after flops or when they are in everything. The luck is the save's own, so no two games make the same stars.
 */
export function fameReview(ctx: SimContext, films: readonly FilmRecord[], year: number, seed: string): StatChange[] {
  const f = ctx.cfg.aging.fameLife;
  if (!f?.enabled) return [];
  const work = new Map<string, { leads: number; hit: number; flops: number; title: string; id: string }>();
  for (const film of films) {
    if (film.year !== year - 1 || film.budget <= 0) continue;
    const roi = ((film.domestic + film.international) / film.budget) * (ctx.cfg.results.rivalCareers?.roiPerGross ?? 1);
    for (const c of film.credits) {
      const share = c.role === 'lead' || c.role === 'co_lead' || c.role === 'voice' ? 1 : c.role === 'supporting' ? f.supportingShare : 0;
      if (!share) continue;
      const w = work.get(c.personId) ?? { leads: 0, hit: 0, flops: 0, title: film.title, id: film.id };
      if (share === 1) w.leads++;
      const hit = roi >= ctx.cfg.results.hitFrom ? share * Math.min(2, roi / ctx.cfg.results.hitFrom) : 0;
      if (hit > w.hit) Object.assign(w, { hit, title: film.title, id: film.id });
      if (roi < ctx.cfg.results.flopBelow) w.flops++;
      work.set(c.personId, w);
    }
  }
  const out: StatChange[] = [];
  const date = { year, week: 1 };
  const actors = Object.values(ctx.db.actors).filter((a) => isWorking(ctx.cfg, a, year));
  // The public has room for so many stars: when there are too many, fewer break out and more fade, and the other way round.
  const stars = actors.filter((a) => (personStatsAt(ctx.cfg, a, date, ctx.statChanges).stats.draw ?? 0) >= f.star).length;
  const crowd = Math.min(2, Math.max(0.5, stars / Math.max(1, actors.length * f.starShare)));
  const room = 1 / crowd ** f.crowding;
  for (const a of actors) {
    const { stats } = personStatsAt(ctx.cfg, a, date, ctx.statChanges);
    const draw = stats.draw ?? 0;
    const age = year - a.birthYear;
    const w = work.get(a.id);
    const rng = new Rng(`${seed}:fame:${a.id}:${year}`);
    const say = (delta: number, kind: StatChange['kind'], reason: string, film = false) => {
      const d = Math.round(delta);
      if (d) out.push({ personId: a.id, date, stat: 'draw', delta: d, kind, reason, ...(film && w ? { sourceId: w.id } : {}) });
    };
    // Fixed for the save and never shown: whether the camera, and the public, love them this time round.
    const spark = new Rng(`${seed}:spark:${a.id}`).normal(0, 1) + ((stats.charisma ?? 50) - 50) / f.charismaPerSpark;
    const high = careerHigh(ctx, a.id, draw);
    const [luck, size, calm] = [rng.next(), rng.next(), rng.next()];

    if (w?.hit && high >= f.star && draw <= high - f.fallen) {
      if (luck < f.comeback * w.hit) { say((high - draw) * (0.4 + 0.5 * size), 'comeback', `comeback in ${w.title}`, true); continue; }
    }
    if (w?.hit && draw < f.star && age <= f.breakoutUntil) {
      const young = Math.min(1, Math.max(0.15, (f.breakoutUntil - age) / 12));
      if (luck < Math.min(0.6, f.breakout * room * w.hit * young * Math.exp(f.sparkWeight * spark))) {
        say((f.breakoutCeiling - draw) * (0.3 + 0.55 * size), 'fame', `broke out in ${w.title}`, true); continue;
      }
    }
    if (draw >= f.coolFrom) {
      const older = Math.max(0.4, 1 + (age - f.coolAge) * f.coolPerYear);
      let loss = (draw - f.coolFrom + 5) * f.cool * crowd * older * 2 * calm * (w?.hit ? 0.4 : 1);
      if (luck < f.coldSpell * crowd * older * (w?.hit ? 0.25 : 1) * (w?.flops ? 2 : 1)) loss += f.coldMin + (f.coldMax - f.coldMin) * size;
      say(-loss, 'fame', 'the public moved on');
      const extra = (w?.leads ?? 0) - f.leadsAYear;
      if (extra > 0) say(-extra * f.overexposed, 'fame', 'in everything last year');
    }
  }
  return out;
}

/** The most famous they could be again at this age: what they have now plus everything lost since their best days. Years take their share for good. */
function careerHigh(ctx: SimContext, id: string, now: number): number {
  const all = ctx.statChanges === undefined ? [] : Array.isArray(ctx.statChanges) ? ctx.statChanges.filter((c: StatChange) => c.personId === id) : (ctx.statChanges as Map<string, StatChange[]>).get(id) ?? [];
  let sum = 0;
  let best = 0;
  for (const c of all) if (c.stat === 'draw') best = Math.max(best, (sum += c.delta));
  return Math.min(95, now + best - sum);
}
