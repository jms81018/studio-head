import { actorOptions, directorOptions, draftPlan, releaseWeeks, suggestedMarketing, type ActorOption, type FilmChoices } from '../play/desk';
import { castTheRest, partProblem, slotFor } from '../play/casting';
import { characterSuit, scriptParts } from '../sim/parts';
import type { PlaySave } from '../play/state';
import { projectRelease } from '../play/own';
import { bidProblems, openFilms } from '../play/market';
import type { SimContext } from '../sim/quality';
import { greenlightCosts } from '../play/week';
import { filmCap, filmsInProgress } from '../play/schedule';

const GRADES = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D', 'F'];

/** The best-graded affordable rival film worth an offer at the asking price, while the studio has room and little of its own waiting. */
export function simpleBid(ctx: SimContext, play: PlaySave, maxShareOfCash = 0.6): string | undefined {
  const good = (p: { pitch: { coverage: string } }) => GRADES.indexOf(p.pitch.coverage) <= GRADES.indexOf('C');
  const room = filmCap(ctx, ctx.db.studios[play.studioId]) - filmsInProgress(play.slate) - (play.projects ?? []).filter(good).length - (play.bids?.length ?? 0);
  if (room <= 0) return undefined;
  return openFilms(ctx, play).filter((x) => good(x.project) && !play.bids?.some((b) => b.planId === x.film.id) && (x.project.budgetNeeded + x.ask) * 1.5 <= play.cash * maxShareOfCash && !bidProblems(ctx, play, x.film.id, 'ask').length)
    .sort((a, b) => GRADES.indexOf(a.project.pitch.coverage) - GRADES.indexOf(b.project.pitch.coverage))[0]?.film.id;
}

/**
 * A plain, sensible plan for one of the desk's scripts, using only what a player can see:
 * the best-graded affordable script, the best available director and cast for it, a standard
 * budget and campaign, and the least crowded of the first few release weeks.
 * Used by tests and headless runs of the weekly game. Returns undefined if nothing is affordable.
 */
export function simplePlan(ctx: SimContext, play: PlaySave, maxShareOfCash = 0.6): FilmChoices | undefined {
  if (filmsInProgress(play.slate) >= filmCap(ctx, ctx.db.studios[play.studioId])) return undefined;
  const offers = [...play.desk.offers].sort((a, b) => GRADES.indexOf(a.pitch.coverage) - GRADES.indexOf(b.pitch.coverage));
  const own = [...(play.projects ?? [])].sort((a, b) => GRADES.indexOf(a.pitch.coverage) - GRADES.indexOf(b.pitch.coverage));
  for (const offer of [...own, ...offers]) {
    const project = own.find((p) => p === offer);
    if (GRADES.indexOf(offer.pitch.coverage) > GRADES.indexOf('C')) continue;
    // Out of reach before anyone is paid: don't bother casting it.
    const g0 = ctx.db.genres[offer.pitch.script.genre]!;
    if (offer.budgetNeeded + suggestedMarketing(ctx, g0, offer.pitch.script.scope, play.date.year) > play.cash * maxShareOfCash) continue;
    const plan = draftPlan(play, offer.pitch, offer.budgetNeeded);
    const directors = directorOptions(ctx, play, plan).filter((d) => !d.busy);
    const director = directors.find((d) => d.director.id === project?.directorId) ?? directors[0];
    if (!director) continue;
    const genre = ctx.db.genres[offer.pitch.script.genre]!;
    // The best fit free for each part, from the lead down.
    const options = actorOptions(ctx, play, plan);
    const used = new Set<string>();
    let cast = scriptParts(ctx, offer.pitch.script).filter((p) => !p.optional).flatMap((part) => {
      const suited = ctx.cfg.casting.characterFit.enabled
        ? (o: ActorOption) => o.fit + characterSuit(ctx, o.actor, part.character, play.date.year).points : (o: ActorOption) => o.fit;
      let best: ActorOption | undefined;
      for (const o of options) if (!used.has(o.actor.id) && !partProblem(ctx, o, part) && (!best || suited(o) > suited(best))) best = o;
      if (!best) return [];
      used.add(best.actor.id);
      return [slotFor(part, best.actor.id)];
    });
    if (ctx.cfg.casting.ensembles && cast.length && !cast.some((c) => c.role === 'voice')) {
      // A full cast: the lead as always, then the casting director fills the rest for what two supporting players would cost.
      const parts = scriptParts(ctx, offer.pitch.script);
      const lead = cast[0]!;
      const usual = options.filter((o) => !o.busySupporting && o.actor.id !== lead.personId).slice(0, 2).reduce((t, o) => t + o.fees.supporting, 0);
      cast = castTheRest(ctx, offer.pitch.script, options, parts.map((_, i) => (i === 0 ? lead : null)), usual, play.date).cast.filter((c) => c !== null);
    }
    if (project) {
      // Keep whoever comes with the film and is free; the rest are picked as for any script.
      const free = new Set(options.filter((o) => !o.busy).map((o) => o.actor.id));
      const kept = project.cast.filter((c) => free.has(c.personId));
      cast = cast.map((c) => kept.find((k) => k.partId === c.partId) ?? c).filter((c, i, all) => all.findIndex((x) => x.personId === c.personId) === i);
      const missing = scriptParts(ctx, offer.pitch.script).filter((p) => !p.optional && !cast.some((c) => c.partId === p.id));
      for (const part of missing) { const o = options.find((x) => !cast.some((c) => c.personId === x.actor.id) && !partProblem(ctx, x, part)); if (o) cast.push(slotFor(part, o.actor.id)); }
    }
    if (cast.length < scriptParts(ctx, offer.pitch.script).filter((p) => !p.optional).length) continue;
    const weeks = releaseWeeks(ctx, play, offer.pitch.script).slice(0, 8);
    const week = project ? { date: projectRelease(ctx, play, project) } : weeks.reduce((best, w) => (w.season / w.crowding > best.season / best.crowding ? w : best));
    const choices: FilmChoices = {
      pitch: offer.pitch, directorId: director.director.id, cast, budget: offer.budgetNeeded, beatIds: [],
      marketing: suggestedMarketing(ctx, genre, offer.pitch.script.scope, week.date.year), release: week.date,
    };
    const costs = greenlightCosts(ctx, play, choices);
    if (costs.total <= play.cash * maxShareOfCash) return choices;
  }
  return undefined;
}
