/**
 * "Why did it do that?" Short, plain reasons for a film's result, read from the numbers the
 * simulation already kept (box office factors, scores, costs). The results screen shows the
 * strongest few, so a flop never feels random when it had a cause.
 */
import type { FilmResult } from './film';
import type { SimContext } from './quality';

export interface Reason {
  text: string;
  tone: 'good' | 'bad';
  /** How much it mattered (log-size of the effect); reasons are sorted by this. */
  weight: number;
}

const ln = Math.log;

export function explainResult(ctx: SimContext, r: Omit<FilmResult, 'competitors'>, max = 3): Reason[] {
  const f = r.boxOffice.factors;
  const legsNormal = ctx.cfg.boxOffice.legsBase;
  const out: Reason[] = [];
  const add = (cond: boolean, text: string, tone: Reason['tone'], weight: number) => { if (cond) out.push({ text, tone, weight: Math.abs(weight) }); };
  const g = (k: string) => f[k] ?? 1;

  // Opening weekend
  add(g('star') < 0.85, 'Opened small: nobody knew the lead.', 'bad', ln(g('star')));
  add(g('star') > 1.2, 'The star sold it: people came for the name on the poster.', 'good', ln(g('star')));
  add(g('marketing') < 0.7, 'Too few people knew it was coming: the marketing was thin.', 'bad', ln(g('marketing')));
  add(g('competition') < 0.85, 'A crowded weekend: rival films took the screens.', 'bad', ln(g('competition')));
  add(g('competition') > 1.1, 'A clear weekend with little competition.', 'good', ln(g('competition')));
  add(g('season') < 0.88, 'It opened in a quiet season.', 'bad', ln(g('season')));
  add(g('season') > 1.2, 'It opened in peak season.', 'good', ln(g('season')) * 0.7);
  add(g('luck') < 0.6, "It just didn't catch on. Some films don't.", 'bad', ln(g('luck')));
  add(g('luck') > 1.7, 'It caught a wave nobody saw coming: a sleeper hit.', 'good', ln(g('luck')));
  add(g('hype') > 1.12, 'The buzz from its big moments got people talking.', 'good', ln(g('hype')));

  // The run after the opening
  add(r.boxOffice.legs < 2.4, `Word of mouth killed it after the opening (audiences gave it ${r.audienceScore}).`, 'bad', ln(r.boxOffice.legs / legsNormal));
  add(r.boxOffice.legs > 4.5, `Word of mouth carried it for weeks (audiences gave it ${r.audienceScore}).`, 'good', ln(r.boxOffice.legs / legsNormal));
  add(g('breakout') > 1.25, 'It broke out: audiences loved it and kept coming back.', 'good', ln(g('breakout')));
  add(g('breakout') < 0.8, 'Audiences shrugged, and a film like this needs them to love it.', 'bad', ln(g('breakout')));
  add(r.criticScore < 40, `Critics savaged it (${r.criticScore}).`, 'bad', (40 - r.criticScore) / 60);

  // Production and money
  add(r.quality.event === 'troubled', 'A troubled shoot hurt the film.', 'bad', 0.3);
  add(r.quality.budgetEffect <= -4, 'It looked cheap: the budget was too thin for the script.', 'bad', -r.quality.budgetEffect / 25);
  add(r.quality.performances.some((p) => p.againstType && !p.inspired), 'Miscasting hurt the film.', 'bad', 0.25);
  add(r.quality.performances.some((p) => p.inspired), 'An against-type performance became the talk of the town.', 'good', 0.3);
  const c = r.costs;
  add(r.profit < 0 && c.feesTotal > c.production * 0.6, 'Talent fees ate the profit.', 'bad', ln(1 + c.feesTotal / Math.max(1, c.total)));
  add(r.profit < 0 && c.marketing > c.production * 1.2, 'It spent more selling the film than making it.', 'bad', ln(1 + c.marketing / Math.max(1, c.total)));
  add(r.profit > 0 && r.revenueSplit.theatrical < c.total, 'Lost money in theaters; home video and TV turned it into a profit.', 'good', 0.2);

  // Lead with what explains the verdict: bad reasons for a loss, good ones for a profit.
  const wanted: Reason['tone'] = r.profit < 0 ? 'bad' : 'good';
  return out.sort((a, b) => (a.tone === wanted ? 0 : 1) - (b.tone === wanted ? 0 : 1) || b.weight - a.weight).slice(0, max);
}
