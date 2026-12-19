import { actorOptions, castRoles, directorOptions, draftPlan, releaseWeeks, suggestedMarketing, type FilmChoices } from '../play/desk';
import type { PlaySave } from '../play/state';
import type { SimContext } from '../sim/quality';
import { greenlightCosts } from '../play/week';
import { filmCap, filmsInProgress } from '../play/schedule';

const GRADES = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D', 'F'];

/**
 * A plain, sensible plan for one of the desk's scripts, using only what a player can see:
 * the best-graded affordable script, the best available director and cast for it, a standard
 * budget and campaign, and the least crowded of the first few release weeks.
 * Used by tests and headless runs of the weekly game. Returns undefined if nothing is affordable.
 */
export function simplePlan(ctx: SimContext, play: PlaySave, maxShareOfCash = 0.6): FilmChoices | undefined {
  if (filmsInProgress(play.slate) >= filmCap(ctx, ctx.db.studios[play.studioId])) return undefined;
  const offers = [...play.desk.offers].sort((a, b) => GRADES.indexOf(a.pitch.coverage) - GRADES.indexOf(b.pitch.coverage));
  for (const offer of offers) {
    if (GRADES.indexOf(offer.pitch.coverage) > GRADES.indexOf('C')) continue;
    const plan = draftPlan(play, offer.pitch, offer.budgetNeeded);
    const director = directorOptions(ctx, play, plan).find((d) => !d.busy);
    if (!director) continue;
    const genre = ctx.db.genres[offer.pitch.script.genre]!;
    const free = actorOptions(ctx, play, plan).filter((a) => !a.busy);
    const roles = castRoles(genre);
    if (free.length < roles.length) continue;
    const cast = roles.map((role, i) => ({ personId: free[i]!.actor.id, role }));
    const weeks = releaseWeeks(ctx, play, offer.pitch.script).slice(0, 8);
    const week = weeks.reduce((best, w) => (w.season / w.crowding > best.season / best.crowding ? w : best));
    const choices: FilmChoices = {
      pitch: offer.pitch, directorId: director.director.id, cast, budget: offer.budgetNeeded, beatIds: [],
      marketing: suggestedMarketing(ctx, genre, offer.pitch.script.scope, week.date.year), release: week.date,
    };
    const costs = greenlightCosts(ctx, play, choices);
    if (costs.total <= play.cash * maxShareOfCash) return choices;
  }
  return undefined;
}
