import type { Actor, Director } from '../model/entities';
import type { CareerCurve } from '../model/common';
import { list } from '../model/pack';
import { Rng } from '../rng/rng';
import type { SimContext } from '../sim/quality';
import { actorMarketRate } from '../sim/salary';
import { clamp } from '../sim/util';

/**
 * Generated people. The balance report uses them to test the economy on a full-size
 * talent pool, independent of the hand-made sample data. Later, the same generator
 * brings newcomers into the industry each year.
 *
 * Generated ids use the pack prefix `gen:`, so they never collide with pack content.
 */

export interface TalentOptions {
  /** The year the people are generated for (ages are relative to it). */
  year: number;
  /** Age range of the people generated. */
  minAge: number;
  maxAge: number;
  /** Prefix for ids, so several batches don't collide. */
  batch: string;
  /** Newcomers: everyone debuts in `year` (otherwise debuts are spread back over their careers). */
  debutNow?: boolean;
}

const stat = (v: number) => Math.round(clamp(v, 1, 100));

function pickWeighted<K extends string>(rng: Rng, weights: Record<K, number>): K {
  const keys = Object.keys(weights) as K[];
  return rng.weighted(keys, (k) => weights[k]);
}

export function personName(ctx: SimContext, rng: Rng, gender: 'male' | 'female', n: number) {
  const firsts = list(ctx.db, `names.first.${gender}`);
  const lasts = list(ctx.db, 'names.last');
  const avoid = new Set(list(ctx.db, 'names.avoid'));
  for (let tries = 0; ; tries++) {
    const name = {
      first: firsts.length ? rng.pick(firsts) : gender === 'female' ? 'Jane' : 'John',
      last: lasts.length ? rng.pick(lasts) : `Doe-${n}`,
    };
    // Never a famous real person's name (names.avoid in the packs).
    if (!avoid.has(`${name.first} ${name.last}`) || tries >= 20) return name;
  }
}

function genreIds(ctx: SimContext, slugs: string[]): string[] {
  return Object.keys(ctx.db.genres).filter((id) => slugs.includes(id.slice(id.indexOf('.') + 1)));
}

const ARCHETYPE_GENRES: Record<string, string[]> = {
  action: ['action', 'scifi', 'fantasy', 'thriller'],
  comedy: ['comedy', 'romance', 'animation'],
  drama: ['drama', 'thriller', 'romance', 'horror'],
  allround: ['drama', 'comedy', 'action', 'fantasy', 'scifi', 'horror', 'romance', 'thriller', 'animation'],
};

export function generateActor(ctx: SimContext, rng: Rng, opts: TalentOptions, n: number): Actor {
  const t = ctx.cfg.talent;
  const archetype = pickWeighted(rng, t.archetypes);
  const gender = rng.chance(0.5) ? 'female' : 'male';
  const age = rng.int(opts.minAge, opts.maxAge);
  const birthYear = opts.year - age;
  const debutAge = Math.min(age, rng.int(t.debutAgeMin, t.debutAgeMax));
  const base = () => rng.normal(t.statMean, t.statSd);
  const stats = {
    range: base() + (archetype === 'drama' || archetype === 'allround' ? t.primaryBoost * 0.6 : 0),
    charisma: rng.normal(t.charismaMean, t.charismaSd),
    draw: rng.chance(t.starChance) ? rng.normal(t.starDrawMean, t.starDrawSd) : rng.normal(t.drawMean, t.drawSd),
    action: base() + (archetype === 'action' ? t.primaryBoost : archetype === 'allround' ? t.primaryBoost * 0.4 : 0),
    comedy: base() + (archetype === 'comedy' ? t.primaryBoost : archetype === 'allround' ? t.primaryBoost * 0.4 : 0),
    drama: base() + (archetype === 'drama' ? t.primaryBoost : archetype === 'allround' ? t.primaryBoost * 0.4 : 0),
  };
  // Stars are a little more charismatic on average, and nobody becomes a star with no screen presence.
  stats.charisma += (stats.draw - 50) * 0.25;
  const s = Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, stat(v)])) as Actor['stats'];
  const hidden: Actor['hidden'] = {
    consistency: stat(rng.normal(60, 15)),
    ego: stat(rng.normal(45, 16) + (s.draw - 50) * t.egoFromDraw),
    leakRisk: stat(rng.normal(32, 16)),
    professionalism: stat(rng.normal(66, 15)),
  };
  const genres: Record<string, number> = {};
  for (const g of genreIds(ctx, ARCHETYPE_GENRES[archetype]!)) if (rng.chance(0.35)) genres[g] = rng.int(3, 12);
  const id = `gen:actor.${opts.batch}_${n}`;
  const salary = actorMarketRate(ctx, s.draw, hidden.ego, ctx.cfg.economy.baseYear) * Math.exp(rng.normal(0, t.salarySigma));
  return {
    id,
    name: personName(ctx, rng, gender, n),
    gender,
    birthYear,
    debutYear: opts.debutNow ? opts.year : birthYear + debutAge,
    nationality: 'US',
    bio: '',
    career: { curve: pickWeighted(rng, t.curves) as CareerCurve },
    salary: { base: Math.round(salary / 1000) * 1000 },
    genres,
    tags: ['generated', archetype],
    stats: s,
    hidden,
    ext: {},
  };
}

/** A specialist's genre points: strengths, weaknesses and the rest, for every genre. */
function specialistGenres(ctx: SimContext, rng: Rng): Record<string, number> {
  const s = ctx.cfg.talent.directorSpread;
  const order = Object.keys(ctx.db.genres);
  for (let i = order.length - 1; i > 0; i--) { const j = rng.int(0, i); [order[i], order[j]] = [order[j]!, order[i]!]; }
  const strengths = rng.int(1, s.strengthsMax);
  return Object.fromEntries(order.map((g, i) => [g, rng.int(...(i < strengths ? s.strength : i < strengths + s.weaknesses ? s.weakness : s.other))]));
}

export function generateDirector(ctx: SimContext, rng: Rng, opts: TalentOptions, n: number): Director {
  const t = ctx.cfg.talent;
  const archetype = pickWeighted(rng, t.directorArchetypes);
  const gender = rng.chance(0.35) ? 'female' : 'male';
  const age = rng.int(opts.minAge, opts.maxAge);
  const birthYear = opts.year - age;
  const base = () => rng.normal(t.directorStatMean, t.directorStatSd);
  const b = t.directorBoost;
  const s: Director['stats'] = {
    vision: stat(base() + (archetype === 'auteur' ? b : 0)),
    craft: stat(base() + (archetype === 'craftsman' ? b : archetype === 'commercial' ? b * 0.3 : 0)),
    actorDirection: stat(base() + (archetype === 'auteur' ? b * 0.4 : 0)),
    commercial: stat(base() + (archetype === 'commercial' ? b : archetype === 'auteur' ? -b * 0.5 : 0)),
  };
  let genres: Record<string, number> = {};
  const all = Object.keys(ctx.db.genres);
  for (let i = 0; i < 2 && all.length; i++) genres[rng.pick(all)] = rng.int(5, 15);
  // Drawn from their own dice, so everything else about the person is the same with the switch on or off.
  if (t.directorSpread.enabled) genres = specialistGenres(ctx, new Rng(`specialties:${opts.batch}:${n}:${s.vision}:${s.craft}:${s.commercial}:${birthYear}`));
  const reputation = (s.vision + s.craft + s.commercial) / 3;
  const sal = ctx.cfg.salary;
  const market = sal.directorMinFee + (sal.directorMaxFee - sal.directorMinFee) * Math.pow(reputation / 100, sal.directorExponent);
  return {
    id: `gen:director.${opts.batch}_${n}`,
    name: personName(ctx, rng, gender, n),
    gender,
    birthYear,
    debutYear: opts.debutNow ? opts.year : birthYear + Math.min(age, rng.int(24, 34)),
    nationality: 'US',
    bio: '',
    career: { curve: pickWeighted(rng, t.curves) as CareerCurve },
    salary: { base: Math.round(market * Math.exp(rng.normal(0, t.salarySigma)) / 1000) * 1000 },
    genres,
    tags: ['generated', archetype],
    stats: s,
    hidden: {
      consistency: stat(rng.normal(62, 14)),
      ego: stat(rng.normal(50, 18) + (archetype === 'auteur' ? 12 : 0)),
      budgetDiscipline: stat(rng.normal(58, 16)),
      professionalism: stat(rng.normal(66, 14)),
    },
    ext: {},
  };
}

/** A batch of generated actors and directors. */
export function generateTalent(
  ctx: SimContext, rng: Rng, opts: TalentOptions & { actors: number; directors: number },
): { actors: Actor[]; directors: Director[] } {
  const actors: Actor[] = [];
  const directors: Director[] = [];
  for (let i = 0; i < opts.actors; i++) actors.push(generateActor(ctx, rng, opts, i));
  for (let i = 0; i < opts.directors; i++) directors.push(generateDirector(ctx, rng, { ...opts, minAge: Math.max(opts.minAge, 28) }, i));
  return { actors, directors };
}

/** A copy of the context with extra people added (the original database is not changed). */
export function withTalent(ctx: SimContext, people: { actors: Actor[]; directors: Director[] }): SimContext {
  const actors = { ...ctx.db.actors };
  const directors = { ...ctx.db.directors };
  for (const a of people.actors) actors[a.id] = a;
  for (const d of people.directors) directors[d.id] = d;
  return {
    ...ctx,
    db: { ...ctx.db, actors, directors },
    currencyYears: { ...ctx.currencyYears, gen: ctx.cfg.economy.baseYear },
  };
}
