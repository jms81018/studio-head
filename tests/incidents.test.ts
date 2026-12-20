/**
 * Live production, step 2: problems during the shoot, their choices and defaults, and the contingency.
 * On in balance.json (production.incidents.enabled); `off` turns it off to check the switch.
 */
import { describe, expect, it } from 'vitest';
import {
  absWeek, advanceWeek, botIncidentChoice, contingencyFor, decideIncident, defaultBalance, gameContext, generatePitch, greenlight,
  incidentChoices, openIncidents, playContext, productionEffect, productionRisk, readSaveFile, resolveIncident, Rng, rollIncidents,
  scheduleFor, simplePlan, startGame, SAVE_VERSION, type FilmPlan, type Game, type SimContext,
} from '../engine';
import { loadBase } from './helpers';

const { db, currencyYears } = await loadBase();
// Step 3's delays and screening are tested in post.test.ts; here only the shoot's problems.
const noPost = { ...defaultBalance, production: { ...defaultBalance.production, post: { ...defaultBalance.production.post, enabled: false } } };
const on: SimContext = { cfg: noPost, db, currencyYears };
const off: SimContext = {
  ...on, cfg: { ...noPost, production: { ...noPost.production, incidents: { ...noPost.production.incidents, enabled: false } } },
};
const MID = 'base:studio.ninth_circle';
const ctxOf = (base: SimContext, g: Game) => playContext(gameContext(base, g.world), g.play);
const directors = Object.values(db.directors);
const actors = Object.values(db.actors).filter((a) => a.debutYear <= 1985);

/** A random plausible film: a desk script, a random director and cast. */
function randomPlan(rng: Rng): FilmPlan {
  const pitch = generatePitch(on, rng);
  const cast = [0, 1, 2].map((i) => ({ personId: rng.pick(actors).id, role: (i === 0 ? 'lead' : 'supporting') as 'lead' | 'supporting' }));
  return { script: pitch.script, studioId: MID, directorId: rng.pick(directors).id, cast, budget: 10_000_000, shootDate: { year: 1985, week: 10 } };
}

describe('problems during the shoot', () => {
  it('are on in balance.json, and switching them off leaves no incidents or contingency', () => {
    expect(defaultBalance.production.incidents.enabled).toBe(true);
    const g0 = startGame(off, MID, 1985, 'inc-off');
    const { production } = greenlight(off, g0, simplePlan(ctxOf(off, g0), g0.play)!);
    expect(production.incidents).toBeUndefined();
    expect(production.contingency).toBeUndefined();
  });

  it('trouble keeps the old chance; dailies keep the lightning chance; overruns follow their formula', () => {
    const rng = new Rng('roll');
    const n = 6000;
    let trouble = 0, expectTrouble = 0, dailies = 0, overrun = 0, expectOverrun = 0, contingency = 0, inShoot = true;
    for (let i = 0; i < n; i++) {
      const plan = randomPlan(rng);
      const sc = scheduleFor(on, plan.script, 1000);
      const incs = rollIncidents(on, plan, sc, rng, `t${i}`);
      const q = on.cfg.quality.events;
      const risk = productionRisk(on, plan);
      expectTrouble += q.troubledBaseChance + q.troubledRiskChance * risk * risk;
      if (incs.some((x) => x.kind === 'clash' || x.kind === 'injury' || x.kind === 'walkout')) trouble++;
      if (incs.some((x) => x.kind === 'dailies')) dailies++;
      overrun += incs.filter((x) => x.kind === 'overage').reduce((s, x) => s + x.amount!, 0);
      // What the formula expects for this director: slots x chance x sizeMean x discipline factor x budget.
      const o = on.cfg.production.incidents.overage;
      const d = db.directors[plan.directorId]!.hidden.budgetDiscipline ?? o.disciplineMid;
      const factor = Math.min(o.factorMax, Math.max(o.factorMin, 1 + o.disciplineScale * (o.disciplineMid - d) / 50));
      expectOverrun += o.slots * o.chance * o.sizeMean * factor * plan.budget;
      contingency += contingencyFor(on, plan.budget);
      inShoot &&= incs.every((x) => x.week >= sc.shootStart && x.week < sc.wrap);
    }
    expect(inShoot).toBe(true);
    const e = expectTrouble / n;
    expect(Math.abs(trouble / n - e)).toBeLessThan(3 * Math.sqrt((e * (1 - e)) / n)); // within three standard errors
    expect(dailies / n).toBeGreaterThan(0.012);
    expect(dailies / n).toBeLessThan(0.028);
    // Overruns follow the formula (within 6%). The contingency is sized for the directors studios
    // actually hire, so over a random pool it is not all spent.
    expect(overrun / expectOverrun).toBeGreaterThan(0.94);
    expect(overrun / expectOverrun).toBeLessThan(1.06);
    expect(overrun / contingency).toBeGreaterThan(0.7);
    expect(overrun / contingency).toBeLessThan(1.1);
  });

  it('the default for trouble costs the old troubled penalty; the other choices trade quality for money', () => {
    const P = on.cfg.quality.events.troubledPenalty;
    const film = { budget: 10_000_000, directorId: directors[0]!.id, cast: [{ personId: actors[0]!.id, role: 'lead' as const }], greenlit: { year: 1985, week: 10 } };
    for (const kind of ['clash', 'injury', 'walkout'] as const) {
      const inc = { id: `x.${kind}`, kind, week: 1, people: [directors[0]!.id, actors[0]!.id], defaultChoice: { clash: 'ride', injury: 'double', walkout: 'writeout' }[kind] };
      const choices = incidentChoices(on, inc, film);
      expect(choices[0]!.id).toBe(inc.defaultChoice);
      expect(choices[0]!.quality).toBe(-P);
      expect(choices[0]!.cost).toBe(0);
      for (const c of choices.slice(1)) expect(c.quality).toBeGreaterThan(-P);
      expect(productionEffect([resolveIncident(on, inc, inc.defaultChoice, film, 2, true)])).toEqual({ event: 'troubled', effect: -P });
    }
    const over = { id: 'x.o', kind: 'overage' as const, week: 1, people: [directors[0]!.id], amount: 500_000, defaultChoice: 'approve' };
    const [approve, lean, cut] = incidentChoices(on, over, film);
    expect(approve).toMatchObject({ quality: 0, cost: 500_000 });
    expect(lean!.cost).toBe(250_000);
    expect(cut!.cost).toBe(0);
    expect(cut!.quality).toBeLessThan(lean!.quality);
    // Default bots take the line producer's call; competent bots pay for a cheap fix.
    expect(botIncidentChoice(on, over, film, 'default')).toBe('approve');
  });

  it('in the weekly game: a memo stops the sim, the default lands after a week, the contingency settles at the wrap', () => {
    let g = startGame(on, MID, 1985, 'inc-weekly');
    // Greenlight until a film with at least one problem, then play it to release.
    let id = '';
    for (let i = 0; i < 12 && !id; i++) {
      const plan = simplePlan(ctxOf(on, g), g.play);
      if (plan) {
        const out = greenlight(on, g, plan);
        g = out.game;
        if (out.production.incidents!.length) id = out.production.id;
      }
      g = advanceWeek(on, g).game;
    }
    expect(id).not.toBe('');
    const p0 = g.play.slate.find((x) => x.id === id)!;
    expect(p0.contingency!.held).toBe(contingencyFor(on, p0.budget));
    const cashAt = (game: Game) => game.play.cash;
    let decidedOne = false;
    while (absWeek(g.play.date) < p0.schedule.wrap) {
      g = advanceWeek(on, g).game;
      const p = g.play.slate.find((x) => x.id === id)!;
      for (const inc of openIncidents(g.play, p)) {
        const memo = g.play.inbox.find((m) => m.incidentId === inc.id)!;
        expect(memo.attention).toBe(true);
        if (!decidedOne && inc.kind === 'overage') {
          // Decide one ourselves: cut the scenes, nothing spent.
          const before = cashAt(g);
          g = decideIncident(on, g, id, inc.id, 'cut');
          expect(cashAt(g)).toBe(before);
          expect(g.play.inbox.find((m) => m.incidentId === inc.id)!.attention).toBe(false);
          decidedOne = true;
        }
      }
    }
    const p = g.play.slate.find((x) => x.id === id)!;
    // Every problem was decided by the wrap, by us or by default a week after it surfaced.
    for (const inc of p.incidents!) {
      expect(inc.choice).toBeDefined();
      if (inc.byDefault) expect(inc.decidedWeek).toBe(inc.week + 1);
    }
    const used = p.incidents!.reduce((s, i) => s + (i.cost ?? 0), 0);
    expect(p.contingency!.used).toBe(used);
    expect(p.contingency!.refunded).toBe(Math.max(0, p.contingency!.held - used));
    expect(p.log!.length).toBeGreaterThan(0);
    // The save keeps all of it.
    const file = JSON.parse(JSON.stringify({ format: 'studio-head-save', version: SAVE_VERSION, savedAt: '2026-01-01', label: 't', packs: [{ id: 'base', version: '0.2.0' }], play: g.play, world: g.world }));
    const { save } = readSaveFile(file, []);
    expect(save.play.slate.find((x) => x.id === id)!.incidents).toEqual(p.incidents);
  });
});
