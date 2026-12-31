/**
 * "Why did it do that?" Short, plain reasons for a film's result, read from the numbers the
 * simulation already kept (box office factors, scores, costs). The results screen shows the
 * strongest few, so a flop never feels random when it had a cause.
 */
import { billedAs } from '../model/entities';
import type { FilmResult } from './film';
import type { SimContext } from './quality';
import { minutesText } from './length';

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

  add(g('pattern') > 1.05, 'Opening in a few cities first paid off: the reviews sold it.', 'good', ln(g('pattern')));
  add(g('pattern') < 0.95 && g('pattern') > 0.6, 'Its weeks in a few cities took the shine off the wide opening.', 'bad', ln(g('pattern')));
  add(g('pattern') <= 0.6, 'It never played widely, so few people could see it.', 'bad', 0.4);
  add(g('campaign') > 1.04, 'The campaign got people talking: the trailer and the tours paid off.', 'good', ln(g('campaign')));
  add(g('version') > 1.04, 'A new version of something everyone knows made people curious.', 'good', ln(g('version')));
  add(g('version') < 0.97, 'People compared it with a version they already loved.', 'bad', ln(g('version')));
  add(g('known') > 1.04, 'People turned out for characters they already knew.', 'good', ln(g('known')));
  add(g('campaign') < 0.96, 'The trailer and the press tour did it no favors.', 'bad', ln(g('campaign')));

  // The rating (step 8b; results saved before it have none)
  const rt = r.rating as FilmResult['rating'] | undefined;
  if (rt?.active) {
    add(rt.rating !== rt.usual && g('rating') < 0.95, `Rated ${rt.rating}, not the usual ${rt.usual}: fewer people could see it.`, 'bad', ln(g('rating')));
    add(rt.rating !== rt.usual && g('rating') > 1.04, `Rated ${rt.rating} instead of the usual ${rt.usual}: a wider audience could see it.`, 'good', ln(g('rating')));
    add(rt.fanPenalty > 0, `Fans expected more ${rt.fanShort.join(' and ')} and said so.`, 'bad', rt.fanPenalty / 25);
  }

  // The run after the opening, against a normal one for the era
  const legs = r.boxOffice.legs * g('front');
  add(legs < 2.4, `Word of mouth killed it after the opening (audiences gave it ${r.audienceScore}).`, 'bad', ln(legs / legsNormal));
  add(legs > 4.5, `Word of mouth carried it for weeks (audiences gave it ${r.audienceScore}).`, 'good', ln(legs / legsNormal));
  add(g('breakout') > 1.25, 'It broke out: audiences loved it and kept coming back.', 'good', ln(g('breakout')));
  add(g('breakout') < 0.8, 'Audiences shrugged, and a film like this needs them to love it.', 'bad', ln(g('breakout')));
  add(r.criticScore < 40, `Critics savaged it (${r.criticScore}).`, 'bad', (40 - r.criticScore) / 60);

  // Production and money
  add(r.quality.event === 'troubled', 'A troubled shoot hurt the film.', 'bad', 0.3);
  const l = r.length;
  if (l) {
    const by = `${minutesText(l.minutes)}, against the usual ${minutesText(l.usual)}`;
    add(l.minutes < l.usual && l.audience <= -1, `It felt thin (${by}).`, 'bad', -l.audience / 25);
    add(l.minutes > l.usual && l.audience <= -1, `It dragged (${by}).`, 'bad', -l.audience / 25);
    add(g('showings') < 0.95, `So long that cinemas fitted in fewer showings (${by}).`, 'bad', ln(g('showings')));
    add(l.critics >= 1, `Critics thought it earned its length (${by}).`, 'good', l.critics / 20);
  }
  const prep = r.quality.prep;
  add(prep?.where === 'location', 'Shooting on location showed on the screen.', 'good', 0.12);
  add(prep?.effects === 'real', 'Critics loved that the effects were built for real.', 'good', 0.2);
  add(prep?.effects === 'digital', 'Critics found it all effects.', 'bad', 0.16);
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

export interface SceneNote { text: string; tone: 'good' | 'bad' | 'learn' | 'plain' }

const STAT_WORD: Record<string, string> = { consistency: 'consistency', professionalism: 'professionalism', ego: 'ego', leakRisk: 'leak risk' };

/**
 * "Behind the scenes": what happened on the shoot and what the studio learned, in plain words,
 * for the results screen. Kept on the studio's own record of the film.
 */
export function behindTheScenes(ctx: SimContext, r: Omit<FilmResult, 'competitors'>): SceneNote[] {
  const name = (id: string) => {
    const p = ctx.db.actors[id] ?? ctx.db.directors[id];
    return p ? billedAs(p.name) : id.split('.').pop()!;
  };
  const out: SceneNote[] = [];
  if (r.quality.event === 'troubled') out.push({ text: 'A troubled shoot: problems on set cost the film.', tone: 'bad' });
  if (r.quality.event === 'magic') out.push({ text: 'Lightning in a bottle: everything clicked on set.', tone: 'good' });
  for (const p of r.quality.performances) {
    if (p.inspired) out.push({ text: `${name(p.personId)}'s against-type turn was inspired.`, tone: 'good' });
    else if ((p.match ?? 0) > ctx.cfg.casting.match.sd) out.push({ text: `${name(p.personId)} was born to play the part.`, tone: 'good' });
    else if ((p.match ?? 0) < -ctx.cfg.casting.match.sd) out.push({ text: `${name(p.personId)} never found the part.`, tone: 'bad' });
    else if (p.againstType) out.push({ text: `${name(p.personId)} was miscast.`, tone: 'bad' });
  }
  for (const b of r.beats.beats) {
    out.push({ text: `${b.name} ${b.quality >= 1 ? 'landed' : b.quality < 0 ? 'fell flat' : 'did its job'}.`, tone: b.quality >= 1 ? 'good' : b.quality < 0 ? 'bad' : 'plain' });
  }
  for (const c of r.statChanges.filter((x) => x.stat === 'draw')) {
    out.push({ text: `${name(c.personId)}'s draw ${c.delta > 0 ? 'rose' : 'fell'} ${Math.abs(c.delta)}.`, tone: c.delta > 0 ? 'good' : 'bad' });
  }
  for (const id of [...new Set(r.discoveries.map((d) => d.personId))]) {
    const ds = r.discoveries.filter((d) => d.personId === id);
    out.push({ text: `Learned about ${name(id)}: ${ds.map((d) => `${STAT_WORD[d.stat] ?? d.stat} ${d.range.lo}–${d.range.hi}`).join(', ')}.`, tone: 'learn' });
  }
  return out;
}
