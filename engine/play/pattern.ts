/**
 * How a film opens (docs/proposals/release.md, F1): wide as always, a few cities first, or small throughout. Off until approved.
 *
 * A platform release plays in a few cities for some weeks before its booked date. The reviews come out then, and until the booked
 * date you can still go wide, stay small or stop. The booked date stays the main event, worked out exactly as any opening.
 */
import { absWeek } from '../ai/bots';
import type { Genre } from '../model/entities';
import type { Review } from '../sim/reception';
import type { SimContext } from '../sim/quality';
import { clamp } from '../sim/util';
import type { Production } from './state';

export type ReleasePattern = 'platform' | 'limited';
export type PlatformChoice = 'wide' | 'small' | 'stop';
export interface PlatformRun { criticScore: number; audienceScore: number; reviews: Review[]; /** What we've told the theaters; left out: the distribution desk decides on the numbers. */ choice?: PlatformChoice }
/** Times today's opening and domestic run, and the part of the usual campaign it needs. */
export interface PatternEffect { open: number; run: number; marketing: number }

export const patternsOn = (ctx: SimContext) => ctx.cfg.patterns.enabled;
const both = (critic: number, audience: number) => (critic + audience) / 2;

/** What the distribution desk would do with these reviews. */
export function deskChoice(ctx: SimContext, critic: number, audience: number): PlatformChoice {
  const a = ctx.cfg.patterns.auto, q = both(critic, audience);
  return q >= a.wide ? 'wide' : q >= a.small ? 'small' : 'stop';
}

/** Reviews and word of mouth do the selling that stars and spectacle do for a wide opening. `star`: what the names are worth to one. */
export function platformEffect(ctx: SimContext, genre: Pick<Genre, 'spectacle'>, star: number, critic: number, audience: number, choice: PlatformChoice): PatternEffect {
  const c = ctx.cfg.patterns, word = clamp(Math.exp((c.word * (both(critic, audience) - c.neutral)) / 10), c.wordRange[0], c.wordRange[1]);
  if (choice === 'stop') return { ...c.stop, marketing: c.upfront };
  if (choice === 'small') return { open: c.small.open * word, run: c.small.run * word * word, marketing: c.upfront };
  const wide = word * Math.pow(Math.max(0.2, star), -c.star) * Math.exp(-c.spectacle * genre.spectacle);
  return { open: wide, run: wide, marketing: 1 };
}
export const limitedEffect = (ctx: SimContext): PatternEffect => ctx.cfg.patterns.limited;

/** The week a platform release opens in its first cities. */
export const citiesWeek = (ctx: SimContext, p: Pick<Production, 'release'>) => absWeek(p.release) - ctx.cfg.patterns.weeks;
/** Playing in a few cities now, with the decision still open. */
export const inCities = (p: Production) => p.pattern === 'platform' && !!p.platform && !p.result;
export const choiceOf = (ctx: SimContext, r: PlatformRun): PlatformChoice => r.choice ?? deskChoice(ctx, r.criticScore, r.audienceScore);

/** What the pattern does to a film on its booked date. Undefined: wide, as always. */
export function patternEffect(ctx: SimContext, p: Pick<Production, 'pattern' | 'platform'>, genre: Pick<Genre, 'spectacle'>, star: number): PatternEffect | undefined {
  if (!patternsOn(ctx)) return undefined;
  if (p.pattern === 'limited') return limitedEffect(ctx);
  return p.pattern === 'platform' && p.platform ? platformEffect(ctx, genre, star, p.platform.criticScore, p.platform.audienceScore, choiceOf(ctx, p.platform)) : undefined;
}

/** Why a pattern can't be chosen now. */
export function patternProblem(ctx: SimContext, p: Production, pattern: ReleasePattern | 'wide', now: number, release: number, started: boolean): string | undefined {
  if (!patternsOn(ctx)) return 'Films open wide.';
  if (p.platform) return 'It is already playing in its first cities.';
  if (pattern === 'platform' && (release - ctx.cfg.patterns.weeks <= now || release - ctx.cfg.patterns.weeks < p.schedule.ready)) return `It needs ${ctx.cfg.patterns.weeks} weeks in a few cities before the booked date: pick a later one.`;
  if (started && (pattern === 'limited') !== (p.pattern === 'limited')) return 'The campaign has started: too late to change its size.';
  return undefined;
}
