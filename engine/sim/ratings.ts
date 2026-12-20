/**
 * Step 8b: content levels and ratings. Pure and draws nothing from the rng, so a film at its genre's
 * usual content plays exactly as it did before ratings existed.
 *
 * Content: four tags (violence, language, sex, drugs), 0–3 each. A film starts at its genre's usual
 * content (genres.json → content), the player may change any level at greenlight, and story beats add
 * their tags on top (a beat's tag is a minimum). rating_rules.json turns content into a rating for the
 * release year. Every effect is measured against the rating the genre's usual content gets that year.
 */
import { CONTENT_TAGS, type ContentLevels, type Critic, type Genre, type RatingRule, type Studio } from '../model/entities';
import type { Rating } from '../model/common';
import type { SimContext } from './quality';
import { clamp } from './util';

export type ContentChoice = Partial<ContentLevels>;

const NONE: ContentLevels = { violence: 0, language: 0, sex: 0, drugs: 0 };

export function genreContent(genre: Genre): ContentLevels {
  return { ...NONE, ...genre.content };
}

/** The film's content: the choice (else the genre's usual), raised to any beat's tags. */
export function filmContent(ctx: SimContext, genre: Genre, choice: ContentChoice | undefined, beatIds: readonly string[]): ContentLevels {
  const c: ContentLevels = { ...genreContent(genre), ...(choice ?? {}) };
  for (const id of beatIds) {
    const tags = ctx.db.story_beats[id]?.tags ?? {};
    for (const t of CONTENT_TAGS) if (tags[t] !== undefined) c[t] = Math.max(c[t], clamp(Math.round(tags[t]!), 0, 3));
  }
  return c;
}

/** Rules in force in a year, mildest first. */
export function rulesFor(ctx: SimContext, year: number): RatingRule[] {
  return Object.values(ctx.db.rating_rules)
    .filter((r) => (r.from === undefined || r.from <= year) && (r.until === undefined || r.until >= year))
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

/** The rule a film with this content gets: the mildest whose limits hold every tag (else the strictest). */
export function ruleFor(ctx: SimContext, content: ContentLevels, year: number): RatingRule | undefined {
  const rules = rulesFor(ctx, year);
  return rules.find((r) => CONTENT_TAGS.every((t) => content[t] <= r.max[t])) ?? rules.at(-1);
}

export function rateContent(ctx: SimContext, content: ContentLevels, year: number): Rating {
  return ruleFor(ctx, content, year)?.rating ?? 'NR';
}

export function usualRule(ctx: SimContext, genre: Genre, year: number): RatingRule | undefined {
  return ruleFor(ctx, genreContent(genre), year);
}

/** Share of the genre's audience that is under 17. */
export function youthShare(ctx: SimContext, genre: Genre): number {
  const r = ctx.cfg.ratings;
  return clamp(r.youthBase + r.youthFamilyScale * genre.familyAppeal / 100, 0, 1);
}

function reachOf(ctx: SimContext, genre: Genre, rule: RatingRule): number {
  const u = youthShare(ctx, genre);
  return ((1 - u) + u * rule.youth) * rule.screens;
}

export interface RatingEffects {
  rating: Rating;
  usual: Rating;
  content: ContentLevels;
  /** Opening multiplier from who can see it (1 at the usual rating). */
  reach: number;
  /** Opening % from studio brand fit (0 at the usual rating). */
  brandPct: number;
  /** Audience score points lost to disappointed genre fans (0 at the genre's usual content). */
  fanPenalty: number;
  /** Tags that fell short of what fans expect. */
  fanShort: string[];
  /** Merchandise potential 0–100, recorded for version 2. */
  merch: number;
  /** True when effects apply (ratings.enabled). */
  active: boolean;
}

export function ratingEffects(ctx: SimContext, genre: Genre, studio: Studio, choice: ContentChoice | undefined, beatIds: readonly string[], year: number): RatingEffects {
  const content = filmContent(ctx, genre, choice, beatIds);
  const rule = ruleFor(ctx, content, year);
  const usual = usualRule(ctx, genre, year);
  const merch = Math.round(clamp((rule?.merch ?? 1) * (0.6 * genre.familyAppeal + 40 * genre.spectacle), 0, 100));
  const base: RatingEffects = { rating: rule?.rating ?? 'NR', usual: usual?.rating ?? 'NR', content, reach: 1, brandPct: 0, fanPenalty: 0, fanShort: [], merch, active: false };
  if (!ctx.cfg.ratings.enabled || !rule || !usual) return base;
  const cfg = ctx.cfg.ratings;
  const fanShort = CONTENT_TAGS.filter((t) => (genre.fanContent[t] ?? 0) > content[t]);
  const fanPenalty = fanShort.reduce((s, t) => s + cfg.fanPenalty * ((genre.fanContent[t] ?? 0) - content[t]), 0);
  if (rule.id === usual.id) return { ...base, fanPenalty, fanShort, active: true };
  const fam = (studio.brand.familyFriendly - 50) / 50;
  const edgy = (studio.brand.edgy - 50) / 50;
  const brandPct = cfg.brandWeight * (fam * (rule.family - usual.family) + edgy * (rule.edge - usual.edge));
  return { ...base, reach: reachOf(ctx, genre, rule) / reachOf(ctx, genre, usual), brandPct, fanPenalty, fanShort, active: true };
}

/** A critic's score shift for this rating, relative to the genre's usual rating. */
export function criticRatingShift(critic: Critic, fx: RatingEffects | undefined): number {
  if (!fx?.active || fx.rating === fx.usual) return 0;
  return (critic.ratingBias[fx.rating] ?? 0) - (critic.ratingBias[fx.usual] ?? 0);
}
