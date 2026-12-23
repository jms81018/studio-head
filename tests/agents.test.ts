import { describe, expect, it } from 'vitest';
import {
  absWeek, advanceWeek, agentCards, agentOf, answerAgent, castForOffer, claimHolds, defaultBalance, gameContext, greenlight, offerProblems, playContext,
  readSaveFile, releaseWeeks, scheduleFor, scriptForOffer, setAgentLetters, simplePlan, startGame, suggestedMarketing, toSaveFile, type AgentOffer, type Game, type SimContext,
} from '../engine';
import { loadBase } from './helpers';

const res = await loadBase();
const on: SimContext = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears };
const off: SimContext = { ...on, cfg: { ...defaultBalance, agents: { ...defaultBalance.agents, enabled: false } } };
const MID = 'base:studio.ninth_circle';

/** Play weeks with the simple bot making films; `each` sees every week. */
function play(base: SimContext, seed: string, weeks: number, each?: (g: Game) => Game, start = startGame(base, MID, 1985, seed)): Game {
  let g = start;
  for (let i = 0; i < weeks && !g.play.over; i++) {
    const b = gameContext(base, g.world);
    if (g.play.slate.filter((p) => !p.result).length < 3) {
      const plan = simplePlan(playContext(b, g.play), g.play);
      if (plan) g = greenlight(b, g, plan).game;
    }
    g = advanceWeek(gameContext(base, g.world), g).game;
    if (each) g = each(g);
  }
  return g;
}
const strip = (g: Game) => { const { agents: _a, ...p } = g.play; return JSON.stringify({ world: g.world, play: { ...p, inbox: p.inbox.filter((i) => i.kind !== 'agent') } }); };

describe('agents: unanswered letters change nothing', () => {
  it.each(['a', 'b', 'c'])('game %s is the same with and without agents', (seed) => {
    const w = play(on, seed, 156);
    expect(w.play.agents!.next).toBeGreaterThan(20);
    expect(strip(w)).toBe(strip(play(off, seed, 156)));
  });
});

describe('agents: the letters', () => {
  const seen = new Map<string, { o: AgentOffer; title: string; body: string }>();
  const lost: AgentOffer[] = [];
  let bodies = 0;
  const g = play(on, 'letters', 260, (x) => {
    for (const i of x.play.inbox) if (i.kind === 'agent' && !seen.has(i.offerId!)) { seen.set(i.offerId!, { o: x.play.agents!.offers.find((o) => o.id === i.offerId)!, title: i.title, body: i.body }); }
    const tray = x.play.inbox.filter((i) => i.kind === 'agent').map((i) => i.body);
    bodies += tray.length - new Set(tray).size;
    for (const o of x.play.agents!.offers) if (o.answer === 'lost' && !lost.includes(o)) lost.push(o);
    return x;
  });
  const all = [...seen.values()];

  it('come two or three a month, of every kind', () => {
    expect(all.length / 60).toBeGreaterThan(1);
    expect(all.length / 60).toBeLessThan(3);
    expect(new Set(all.map((x) => x.o.kind))).toEqual(new Set(['client', 'part', 'newcomer', 'package', 'script']));
  });
  it('are filled in, and never the same twice in one tray', () => {
    for (const x of all) expect(`${x.title} ${x.body}`).not.toMatch(/\{\w+\}|undefined|\ba (action|animated)/);
    expect(bodies).toBe(0);
  });
  it('come from the client\'s own agent, and not about the same person twice in a year', () => {
    const last = new Map<string, number>();
    for (const { o } of all) {
      const year = Math.floor(o.week / 52);
      expect(agentOf(playContext(gameContext(on, g.world), g.play), o.people[0]!, year)?.id).toBe(o.agentId);
      expect(o.week - (last.get(o.people[0]!) ?? -999)).toBeGreaterThanOrEqual(52);
      last.set(o.people[0]!, o.week);
    }
  });
  it('lapse, and rivals sometimes get there first', () => {
    const r = Object.values(g.play.agents!.record);
    expect(r.reduce((t, x) => t + x.ignored, 0)).toBeGreaterThan(5);
    expect(lost.length).toBeGreaterThan(0);
    expect(g.play.agents!.offers.filter((o) => !o.answer).length).toBeLessThanOrEqual(3);
  });
  it('survive saving and loading', () => {
    const file = JSON.parse(JSON.stringify(toSaveFile(g.play, res.packs, 'x', 'x', g.world)));
    expect(readSaveFile(file, res.packs).save.play.agents).toEqual(g.play.agents);
    expect(readSaveFile(file, res.packs).save.play.inbox).toEqual(g.play.inbox);
  });
  it('stop when the setting is off', () => {
    const q = play(on, 'quiet', 60, undefined, setAgentLetters(startGame(on, MID, 1985, 'quiet'), 'off'));
    expect(q.play.inbox.some((i) => i.kind === 'agent')).toBe(false);
  });
});

describe('agents: answering', () => {
  /** The first open offer of a kind you could say yes to. */
  function until(kind: AgentOffer['kind'], ok: (g: Game, o: AgentOffer) => boolean = () => true) {
    for (let s = 0; s < 12; s++) {
      let g = startGame(on, MID, 1985, `ans${s}`);
      for (let i = 0; i < 80; i++) {
        g = advanceWeek(gameContext(on, g.world), g).game;
        const o = g.play.agents!.offers.find((x) => x.kind === kind && !x.answer);
        if (o && ok(g, o)) return { g, o, base: gameContext(on, g.world) };
      }
    }
    throw new Error(`no ${kind}`);
  }

  it('buys a director\'s script at the usual price, with the fee fixed', () => {
    const { g, o, base } = until('script');
    expect(offerProblems(playContext(base, g.play), g.play, o.id)).toEqual([]);
    const a = answerAgent(base, g, o.id, true);
    expect(g.play.cash - a.play.cash).toBe(o.script!.price);
    expect(a.play.development.at(-1)).toMatchObject({ pitch: { script: { id: o.script!.pitch.script.id } }, director: { id: o.people[0] } });
    expect(a.play.agents!.record[o.agentId]!.taken).toBe(1);
    expect(() => answerAgent(base, a, o.id, true)).toThrow();
  });

  it('a yes to a client opens a script with them cast, and counts once they are hired', () => {
    const { g, o, base } = until('part', (x, y) => !!scriptForOffer(x.play, y));
    const a = answerAgent(base, g, o.id, true);
    expect(a.play.cash).toBe(g.play.cash);
    expect(a.play.shortlist).toContain(o.people[0]);
    const ctx = playContext(base, a.play);
    const script = scriptForOffer(a.play, o)!;
    const cast = castForOffer(ctx, a.play, o, script);
    expect(cast[0]?.personId).toBe(o.people[0]);
    // Fill the other parts with the bot's pick for that script, then greenlight.
    const plan = simplePlan(ctx, { ...a.play, desk: { ...a.play.desk, offers: [script] }, development: [] })!;
    const others = plan.cast.filter((c) => c.personId !== o.people[0]);
    const full = plan.cast.map((c, i) => (i === 0 ? { ...c, personId: o.people[0]! } : others.shift() ?? c));
    if (new Set(full.map((c) => c.personId)).size === full.length) {
      const release = releaseWeeks(ctx, a.play, script.pitch.script)[0]!.date;
      expect(absWeek(release)).toBeGreaterThanOrEqual(scheduleFor(ctx, script.pitch.script, absWeek(a.play.date)).ready);
      const done = greenlight(base, a, { ...plan, pitch: script.pitch, cast: full, release, marketing: suggestedMarketing(ctx, ctx.db.genres[script.pitch.script.genre]!, 1, 1985) }).game;
      expect(done.play.agents!.record[o.agentId]!.taken).toBe(1);
    }
    // Saying yes and never casting them is remembered.
    let idle = a;
    for (let i = 0; i < 12; i++) idle = advanceWeek(base, idle).game;
    expect(idle.play.agents!.record[o.agentId]!.dropped).toBe(1);
  });

  it('honest agents are right more often than the others, by what the player can check', () => {
    const tally = new Map<string, [number, number]>();
    for (let s = 0; s < 8; s++) {
      const g = play({ ...on, cfg: { ...on.cfg, agents: { ...on.cfg.agents, perMonth: 4.33, maxOpen: 9 } } }, `claims${s}`, 60, (x) => {
        for (const c of x.play.agents!.claims) {
          const ctx = playContext(gameContext(on, x.world), x.play);
          const key = `${s}|${c.agentId}|${c.personId}|${c.trait}`;
          if (tally.has(key)) continue;
          // Judge by the truth here: give the player perfect knowledge.
          const known = { ...ctx, cfg: { ...ctx.cfg, discovery: { ...ctx.cfg.discovery, initialRangeWidth: 0 } } } as SimContext;
          const held = claimHolds(known, x.play, c);
          if (held !== undefined) tally.set(key, [ctx.db.agents[c.agentId]!.honesty, held ? 1 : 0]);
        }
        return x;
      });
      expect(agentCards(playContext(gameContext(on, g.world), g.play), g.play).length).toBeGreaterThan(4);
    }
    const rate = (f: (h: number) => boolean) => { const v = [...tally.values()].filter(([h]) => f(h)); return v.reduce((t, x) => t + x[1], 0) / v.length; };
    expect(tally.size).toBeGreaterThan(50);
    expect(rate((h) => h >= 74)).toBeGreaterThan(rate((h) => h < 60) + 0.1);
  });
});
