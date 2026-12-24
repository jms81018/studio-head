import type { Critic, Genre } from '../model/entities';
import { list } from '../model/pack';
import type { Rng } from '../rng/rng';
import type { SimContext } from './quality';
import { clamp, fill } from './util';
import { criticRatingShift, type RatingEffects } from './ratings';

export interface ReceptionInputs {
  title: string;
  genre: Genre;
  year: number;
  quality: number;
  directorVision: number;
  directorCommercial: number;
  directorName: string;
  leadName: string;
  leadDraw: number;
  leadCharisma: number;
  budgetRatio: number;
  /** Someone's against-type gamble paid off. */
  inspired: boolean;
  /** Someone was cast against type and it didn't pay off. */
  failedGamble: boolean;
  beatAudience: number;
  /** Step 8b: rating effects (critic tastes and disappointed fans), relative to the genre's usual rating. */
  ratingFx?: RatingEffects;
  /** Points per critic for the booked story, by critic id. */
  storyCritics?: Record<string, number>;
}

export type ReviewTier = 'rave' | 'positive' | 'mixed' | 'pan';

export interface Review {
  criticId: string;
  name: string;
  outlet: string;
  score: number;
  tier: ReviewTier;
  quote: string;
}

export function activeCritics(ctx: SimContext, year: number): Critic[] {
  return Object.values(ctx.db.critics)
    .filter((c) => c.activeFrom <= year && (c.activeUntil === undefined || c.activeUntil >= year))
    .sort((a, b) => b.influence - a.influence || a.id.localeCompare(b.id));
}

function tierFor(ctx: SimContext, score: number): ReviewTier {
  const t = ctx.cfg.critics.tiers;
  return score >= t.rave ? 'rave' : score >= t.positive ? 'positive' : score >= t.mixed ? 'mixed' : 'pan';
}

/** One critic's review: quality bent by their biases and tastes, plus a quote. */
export function review(ctx: SimContext, critic: Critic, x: ReceptionInputs, rng: Rng, used?: Set<string>): Review {
  const c = ctx.cfg.critics;
  const t = critic.tastes;
  const spectacleMoney = x.genre.spectacle * clamp(Math.log2(Math.max(x.budgetRatio, 1e-6)), -1, 1);
  let score = x.quality + x.genre.criticBias + critic.harshness + (critic.genreBias[x.genre.id] ?? 0)
    + t.auteur * Math.max(0, x.directorVision - c.auteurThreshold) / (100 - c.auteurThreshold)
    + t.spectacle * spectacleMoney
    + t.starVehicle * Math.max(0, x.leadDraw - c.starThreshold) / (100 - c.starThreshold)
    + t.boldCasting * (x.inspired ? 1 : x.failedGamble ? -0.5 : 0)
    + t.family * (x.genre.familyAppeal - 50) / 50
    + (x.inspired ? c.inspiredBonus : 0)
    + criticRatingShift(critic, x.ratingFx)
    + (x.storyCritics?.[critic.id] ?? 0)
    + rng.normal(0, critic.volatility);
  score = Math.round(clamp(score, 1, 100));
  const tier = tierFor(ctx, score);
  const own = critic.quotes[tier];
  const shared = list(ctx.db, `quotes.${tier}`);
  // Critics don't echo each other on the same film: skip lines already used, when there's an alternative.
  const fresh = (xs: readonly string[]) => (used ? xs.filter((q) => !used.has(q)) : xs);
  const pool = fresh(own).length && rng.chance(0.5) ? fresh(own) : fresh(shared).length ? fresh(shared) : fresh(own).length ? fresh(own) : shared;
  const template = pool.length ? rng.pick(pool) : '{title}.';
  used?.add(template);
  const quote = fill(template, { title: x.title, lead: x.leadName, director: x.directorName, genre: x.genre.name.toLowerCase() });
  return { criticId: critic.id, name: critic.name, outlet: critic.outlet, score, tier, quote };
}

export interface Reception {
  reviews: Review[];
  criticScore: number;
  audienceScore: number;
  entertainment: number;
}

export function receive(ctx: SimContext, x: ReceptionInputs, rng: Rng): Reception {
  const critics = activeCritics(ctx, x.year);
  const used = new Set<string>();
  const reviews = critics.map((c) => review(ctx, c, x, rng, used));
  const w = critics.reduce((s, c) => s + c.influence, 0);
  const criticScore = critics.length
    ? Math.round(reviews.reduce((s, r, i) => s + r.score * critics[i]!.influence, 0) / w)
    : Math.round(clamp(x.quality + x.genre.criticBias, 1, 100));

  const a = ctx.cfg.audience;
  const spectacle = 50 + 50 * x.genre.spectacle * clamp(Math.log2(Math.max(x.budgetRatio, 1e-6)), -1, 1);
  const mix = a.entertainmentMix;
  const entertainment = (mix.charisma * x.leadCharisma + mix.commercial * x.directorCommercial + mix.spectacle * spectacle) / (mix.charisma + mix.commercial + mix.spectacle);
  const audienceScore = Math.round(clamp(
    a.base + a.qualityWeight * x.quality + a.entertainmentWeight * entertainment + a.starWeight * (x.leadDraw - 50)
      + x.beatAudience - (x.ratingFx?.active ? x.ratingFx.fanPenalty : 0) + (x.inspired ? a.inspiredBonus : 0) + rng.normal(0, a.noiseSd),
    1, 100,
  ));
  return { reviews, criticScore, audienceScore, entertainment };
}
