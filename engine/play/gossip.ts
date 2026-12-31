/**
 * The gossip column: rumors credited to sources whose reliability the player never sees, only their
 * track record. Every rumor is a claim that settles later against what really happens, so the record
 * is earned. Information only: nothing here touches money, hype or box office.
 *
 * Kinds (step 1): trouble on your own sets (from the production log, and leaks), rival films'
 * quality (settled by their reviews), rival casting (settled by the booking).
 * Step 2 adds behaviour (hidden stats) and release-date rumors.
 *
 * False rumors use the same templates with the facts flipped or a plausible wrong name, so they read
 * like true ones; the source's voice and record are how you tell them apart.
 */
import { billedAs } from '../model/entities';
import type { GossipSource } from '../model/entities';
import { absWeek, fromAbsWeek } from '../ai/bots';
import { isWorking, personStatsAt } from '../sim/aging';
import type { SimContext } from '../sim/quality';
import { clamp } from '../sim/util';
import { knownRange, reveal } from '../sim/discovery';
import type { DiscoveredStats } from '../model/world';
import { Rng } from '../rng/rng';
import { rivalSlate } from './desk';
import type { Incident } from './incidents';
import type { Booking, PlaySave, Production } from './state';
import { freshHeadline, phrase } from './text';

export type RumorKind = 'set' | 'rival' | 'casting' | 'behaviour' | 'date' | 'award';

export interface Rumor {
  id: string;
  /** Absolute week it ran. */
  week: number;
  sourceId: string;
  kind: RumorKind;
  /** set: clash | injury | walkout | overage | overrun (a leak may say trouble | buzz) · rival: bad | good · casting: cast · behaviour: difficult | pro | unreliable · date: slip */
  claim: string;
  /** set/date: production id · rival: film record id · casting/behaviour: person id */
  subject: string;
  /** rival: release week (absolute) · casting: rival film id · behaviour: stat · date: release week when it ran */
  about?: string;
  /** Short phrase for settlement notes ("‘Starfall’ was in trouble"). */
  what: string;
  text: string;
  /** The week by which it should have settled; unsettled rumors past it are dropped, not counted. */
  settleBy: number;
  settled?: 'called' | 'missed';
  settledWeek?: number;
  /** A true story that escaped your set. */
  leak?: boolean;
  /** Whether the source told the truth as it stood (hidden; for checks and tests, never shown). */
  truth?: boolean;
}

export interface SourceYear { year: number; called: number; missed: number }

export interface GossipState {
  /** Current reliability per source (drifts yearly unless the source is fixed). */
  reliability: Record<string, number>;
  /** Settled rumors per source per year, kept for good. */
  record: Record<string, SourceYear[]>;
  rumors: Rumor[];
  next: number;
}

const cfgOf = (ctx: SimContext) => ctx.cfg.gossip;
export const gossipEnabled = (ctx: SimContext) => cfgOf(ctx).enabled;

export const activeSources = (ctx: SimContext, year: number): GossipSource[] =>
  Object.values(ctx.db.gossip_sources).filter((s) => s.activeFrom <= year && (s.activeUntil === undefined || s.activeUntil >= year));

export function newGossip(ctx: SimContext): GossipState {
  return { reliability: Object.fromEntries(Object.values(ctx.db.gossip_sources).map((s) => [s.id, s.reliability])), record: {}, rumors: [], next: 1 };
}

/** A copy safe to change this week. */
export const copyGossip = (g: GossipState): GossipState => ({
  reliability: { ...g.reliability }, record: Object.fromEntries(Object.entries(g.record).map(([k, v]) => [k, v.map((y) => ({ ...y }))])),
  rumors: g.rumors.map((r) => ({ ...r })), next: g.next,
});

export const reliabilityOf = (ctx: SimContext, g: GossipState, id: string) => g.reliability[id] ?? ctx.db.gossip_sources[id]?.reliability ?? 50;

/** The new year: each source's reliability takes a small random step, inside the bounds. Fixed sources stay put. */
export function driftReliability(ctx: SimContext, g: GossipState, year: number, saveSeed: string) {
  const c = cfgOf(ctx);
  const rng = new Rng(`${saveSeed}:gossip-drift:${year}`);
  for (const s of Object.values(ctx.db.gossip_sources)) {
    const step = rng.normal(0, c.driftSd);
    if (s.fixed) continue;
    g.reliability[s.id] = Math.round(clamp(reliabilityOf(ctx, g, s.id) + step, c.minReliability, c.maxReliability) * 10) / 10;
  }
}

/** Called and missed: in the last 52 weeks, and in all.  */
export function trackRecord(g: GossipState, sourceId: string, now: number) {
  const recent = g.rumors.filter((r) => r.sourceId === sourceId && r.settled && now - (r.settledWeek ?? 0) < 52);
  const all = (g.record[sourceId] ?? []).reduce((t, y) => ({ called: t.called + y.called, missed: t.missed + y.missed }), { called: 0, missed: 0 });
  return { called: recent.filter((r) => r.settled === 'called').length, missed: recent.filter((r) => r.settled === 'missed').length, allCalled: all.called, allMissed: all.missed };
}

// ─── Making rumors ──────────────────────────────────────────────────────────

/** Things going wrong on a production (great dailies are good news; a test screening is routine). */
const TROUBLE = new Set<Incident['kind']>(['clash', 'injury', 'walkout', 'overage', 'overrun', 'postdelay', 'late', 'conflict']);
const isTrouble = (i: Incident) => TROUBLE.has(i.kind);
/** A set rumor is about the shoot as it stands: trouble that surfaces within this many weeks still counts. */
const SET_WINDOW = 4;
/** The kinds of set trouble a rumor can name; it comes true only if that kind happens. */
const SET_KINDS = ['clash', 'injury', 'walkout', 'overage', 'overrun'] as const;
const SET_WHAT: Record<string, string> = {
  clash: 'a feud on the set', injury: 'an injury', walkout: 'a star walking off', overage: 'money trouble', overrun: 'the shoot running long',
  trouble: 'trouble on the set', buzz: 'great dailies',
};

const setWhat = (ctx: SimContext, k: string) => phrase(ctx.db, `set_${k}`, SET_WHAT[k] ?? k);

const personName = (ctx: SimContext, id: string | undefined) => {
  const p = id ? ctx.db.actors[id] ?? ctx.db.directors[id] : undefined;
  return p ? billedAs(p.name) : 'someone';
};

export interface RumorContext {
  ctx: SimContext;
  play: PlaySave;
  now: number;
  rng: Rng;
  used: Set<string>;
  /** Rival films' casts for shoots starting on week w, as they would be hired from today's bookings. */
  predictCast: (w: number) => Booking[];
}

const LOWER_OK = /^(All|The|A|An|Word|Which|Expect|People|Insiders|Pencil|Someone|Somebody|Things|It|Everyone)\b/;

/** The source's voice: one of its intros, joined to the body so the sentence still reads. */
export function voice(rc: Pick<RumorContext, 'rng'>, source: GossipSource, body: string, headline = false): string {
  // A headline-style leak reads badly after "hears that", so leaks take the intros that end a phrase.
  const pool = headline ? source.intros.filter((i) => /[:!]$/.test(i)) : source.intros;
  const intro = pool.length ? rc.rng.pick(pool) : `${source.name}:`;
  const opens = /[:!]$/.test(intro);
  const text = opens ? body.charAt(0).toUpperCase() + body.slice(1)
    : LOWER_OK.test(body) ? body.charAt(0).toLowerCase() + body.slice(1) : body;
  return `${intro} ${text}`;
}

function body(rc: RumorContext, key: string, vars: Record<string, string | number>): string {
  return freshHeadline(rc.ctx.db, rc.rng, key, vars, rc.used, '');
}

const openAbout = (g: GossipState, kind: RumorKind, subject: string) => g.rumors.some((r) => r.kind === kind && r.subject === subject && !r.settled);

type Draft = Omit<Rumor, 'id' | 'week' | 'sourceId' | 'text'> & { key: string; vars: Record<string, string | number>; claimTrue?: boolean };

/** Your own films in production: trouble the crew knows about (true), or trouble that isn't there (false). */
function setRumor(rc: RumorContext, g: GossipState, truth: boolean): Draft | undefined {
  const { ctx, play, now } = rc;
  const shooting = play.slate.filter((p) => !p.result && now >= p.schedule.shootStart && now < p.schedule.ready && !openAbout(g, 'set', p.id));
  // True: that kind of trouble has happened. False: it hasn't, and won't within the window, so a false
  // rumor can't come true by luck.
  const options = shooting.flatMap((p) => SET_KINDS.filter((k) => {
    const has = (p.incidents ?? []).some((i) => i.kind === k && i.week <= (truth ? now : now + SET_WINDOW));
    return has === truth;
  }).map((k) => ({ p, k })));
  if (!options.length) return undefined;
  const { p, k } = rc.rng.pick(options);
  const vars = setVars(ctx, play, p);
  return { kind: 'set', claim: k, subject: p.id, what: `${setWhat(ctx, k)} on ‘${vars.title}’`, settleBy: absWeek(p.release) + 26, key: `gossip_set_${k}`, vars };
}

function setVars(ctx: SimContext, play: PlaySave, p: Production) {
  return {
    title: p.pitch.script.title, studio: ctx.db.studios[play.studioId]?.name ?? 'the studio', director: personName(ctx, p.directorId),
    star: p.cast[0] ? personName(ctx, p.cast[0].personId) : 'the star',
    genre: (ctx.db.genres[p.pitch.script.genre]?.name ?? 'picture').toLowerCase(),
  };
}

/** A rival film opening in the next few weeks with clear reviews coming: in trouble, or a winner. */
function rivalRumor(rc: RumorContext, g: GossipState, truth: boolean, source: GossipSource): Draft | undefined {
  const { ctx, play, now } = rc;
  const c = cfgOf(ctx);
  const [a, b] = c.rivalLookaheadWeeks;
  const years = [...new Set([fromAbsWeek(now + a).year, fromAbsWeek(now + b).year])];
  const films = years.flatMap((y) => rivalSlate(ctx, play, y)).filter((f) => {
    const w = absWeek({ year: f.record.year, week: f.record.week });
    return w >= now + a && w <= now + b && (f.record.criticScore <= c.rivalBadMax || f.record.criticScore >= c.rivalGoodMin) && !openAbout(g, 'rival', f.record.id);
  });
  if (!films.length) return undefined;
  const f = rc.rng.pick(films).record;
  const real = f.criticScore <= c.rivalBadMax ? 'bad' : 'good';
  // A source's leaning talks its favourites up and its targets down, true or not.
  const lean = source.leanings[f.studioId] ?? 0;
  let told = truth;
  if (told && ((lean > 0 && real === 'bad') || (lean < 0 && real === 'good')) && rc.rng.chance(c.leanTilt)) told = false;
  const claim = told ? real : real === 'bad' ? 'good' : 'bad';
  const vars = { title: f.title, studio: ctx.db.studios[f.studioId]?.name ?? 'an independent', genre: (ctx.db.genres[f.genre]?.name ?? 'picture').toLowerCase() };
  const rel = absWeek({ year: f.year, week: f.week });
  return {
    kind: 'rival', claim, subject: f.id, about: String(rel), settleBy: rel + 2, claimTrue: told,
    what: claim === 'bad' ? `‘${f.title}’ was in trouble` : `‘${f.title}’ would be a winner`, key: `gossip_rival_${claim}`, vars,
  };
}

/** Who a rival picture is about to cast as its lead: the real pick, or a plausible wrong name. */
function castingRumor(rc: RumorContext, g: GossipState, truth: boolean): Draft | undefined {
  const { ctx, play, now } = rc;
  const [a, b] = cfgOf(ctx).castingLookaheadWeeks;
  const w = now + rc.rng.int(a, b);
  const leads = rc.predictCast(w).filter((x) => x.role === 'lead' && !openAbout(g, 'casting', x.personId));
  if (!leads.length) return undefined;
  const pick = rc.rng.pick(leads);
  const date = fromAbsWeek(now);
  const drawOf = (id: string) => {
    const p = ctx.db.actors[id];
    return p ? personStatsAt(ctx.cfg, p, date, ctx.statChanges).stats.draw ?? 40 : 40;
  };
  let personId = pick.personId;
  if (!truth) {
    const d = drawOf(pick.personId);
    const alternatives = Object.values(ctx.db.actors).filter((x) => x.id !== pick.personId && isWorking(ctx.cfg, x, date.year)
      && Math.abs(drawOf(x.id) - d) <= 12 && !play.bookings.some((bk) => bk.personId === x.id && bk.from <= w && bk.to > w));
    if (!alternatives.length) return undefined;
    personId = rc.rng.pick(alternatives).id;
  }
  const star = personName(ctx, personId);
  const vars = { star, title: pick.title, studio: ctx.db.studios[pick.studioId]?.name ?? 'an independent' };
  return { kind: 'casting', claim: 'cast', subject: personId, about: pick.filmId, settleBy: w + 1, what: `${star} for ‘${pick.title}’`, key: 'gossip_casting', vars };
}

/** What a behaviour claim says, and which true values make it so (or clearly not so, for false ones). */
export const BEHAVIOUR: Record<string, { stat: 'ego' | 'professionalism'; holds: (v: number) => boolean; opposite: (v: number) => boolean; key: string; what: string }> = {
  difficult: { stat: 'ego', holds: (v) => v >= 65, opposite: (v) => v <= 40, key: 'gossip_behaviour_difficult', what: 'was difficult to work with' },
  pro: { stat: 'professionalism', holds: (v) => v >= 70, opposite: (v) => v <= 45, key: 'gossip_behaviour_pro', what: 'was a pro on set' },
  unreliable: { stat: 'professionalism', holds: (v) => v <= 35, opposite: (v) => v >= 60, key: 'gossip_behaviour_unreliable', what: 'was unreliable' },
};

const hiddenOf = (ctx: SimContext, id: string, date: { year: number; week: number }): Record<string, number | undefined> | undefined => {
  const p = ctx.db.actors[id] ?? ctx.db.directors[id];
  return p ? (personStatsAt(ctx.cfg, p, date, ctx.statChanges).hidden as Record<string, number | undefined>) : undefined;
};

/**
 * How someone behaves: about people you are likely to work with (names in demand, the top directors,
 * your own cast). It settles the next time something shows that side of them.
 */
function behaviourRumor(rc: RumorContext, g: GossipState, truth: boolean): Draft | undefined {
  const { ctx, play, now } = rc;
  const date = fromAbsWeek(now);
  // Aimed where it can be settled: the directors and leads of your films not yet out (their
  // professionalism shows at release, their ego when a shoot goes wrong), then people you've worked
  // with and the names in demand you are likely to hire.
  const unreleased = play.slate.filter((p) => !p.result);
  const mine = new Set(unreleased.flatMap((p) => [p.directorId, ...p.cast.filter((c) => c.role === 'lead').map((c) => c.personId)]));
  const worked = new Set(play.slate.filter((p) => p.result).flatMap((p) => [p.directorId, ...p.cast.map((c) => c.personId)]));
  const likely = Object.values(ctx.db.actors).filter((a) => isWorking(ctx.cfg, a, date.year)
    && (worked.has(a.id) || (personStatsAt(ctx.cfg, a, date, ctx.statChanges).stats.draw ?? 0) >= 60)).map((a) => a.id);
  const likelyDirectors = Object.values(ctx.db.directors).filter((d) => isWorking(ctx.cfg, d, date.year, 0) && worked.has(d.id)).map((d) => d.id);
  const claim = rc.rng.weighted(Object.keys(BEHAVIOUR), (k) => (BEHAVIOUR[k]!.stat === 'professionalism' ? 2 : 1));
  const b = BEHAVIOUR[claim]!;
  const fits = (id: string) => {
    if (openAbout(g, 'behaviour', id)) return false;
    const v = hiddenOf(ctx, id, date)?.[b.stat];
    return v !== undefined && (truth ? b.holds(v) : b.opposite(v));
  };
  const own = [...mine].filter(fits);
  const wider = [...new Set([...likely, ...likelyDirectors])].filter((id) => !mine.has(id) && fits(id));
  if (!own.length && !wider.length) return undefined;
  const id = own.length && (!wider.length || rc.rng.chance(0.75)) ? rc.rng.pick(own) : rc.rng.pick(wider);
  const p = { id };
  const name = personName(ctx, p.id);
  const isDirector = !!ctx.db.directors[p.id];
  return {
    kind: 'behaviour', claim, subject: p.id, about: b.stat, settleBy: now + cfgOf(ctx).behaviourHorizonWeeks,
    what: `${name} ${phrase(ctx.db, `behaviour_${claim}`, b.what)}`, key: b.key, vars: { star: name, role: isDirector ? 'director' : 'actor', they: 'they' },
  };
}

/** Your own film running behind: the shoot or post will run long (true), or it won't (false). */
function dateRumor(rc: RumorContext, g: GossipState, truth: boolean): Draft | undefined {
  const { ctx, play, now } = rc;
  const pending = (p: Production) => (p.incidents ?? []).some((i) => (i.kind === 'overrun' || i.kind === 'postdelay') && i.week > now && !i.choice);
  const pool = play.slate.filter((p) => !p.result && now >= p.schedule.shootStart - 2 && now < p.schedule.ready - 1
    && !openAbout(g, 'date', p.id) && pending(p) === truth);
  if (!pool.length) return undefined;
  const p = rc.rng.pick(pool);
  const vars = setVars(ctx, play, p);
  return { kind: 'date', claim: 'slip', subject: p.id, about: String(now), settleBy: p.schedule.ready + 26, what: `‘${vars.title}’ was running behind`, key: 'gossip_date_slip', vars };
}

const MAKERS: Partial<Record<GossipSource['beats'][number], (rc: RumorContext, g: GossipState, truth: boolean, s: GossipSource) => Draft | undefined>> = {
  sets: setRumor,
  rivals: rivalRumor,
  casting: castingRumor,
  behaviour: behaviourRumor,
  dates: dateRumor,
};

/** This week's rumors. Each picks a source, decides from its reliability whether it's true, then finds a story. */
export function makeRumors(rc: RumorContext, g: GossipState): Rumor[] {
  const { ctx, now } = rc;
  const c = cfgOf(ctx);
  const sources = activeSources(ctx, fromAbsWeek(now).year);
  if (!sources.length) return [];
  const out: Rumor[] = [];
  const n = rc.rng.int(c.perWeekMin, c.perWeekMax);
  for (let i = 0; i < n; i++) {
    const source = rc.rng.pick(sources);
    const truth = rc.rng.chance(reliabilityOf(ctx, g, source.id) / 100);
    const beats = [...source.beats].sort(() => rc.rng.next() - 0.5);
    for (const beat of beats) {
      const make = MAKERS[beat];
      if (!make) continue;
      // Only a beat with both a true and a false story to tell, so the truth draw alone decides:
      // otherwise beats where true stories are scarce would tilt the source's record toward misses.
      const yes = make(rc, g, true, source);
      const no = make(rc, g, false, source);
      if (!yes || !no) continue;
      const d = truth ? yes : no;
      const r = { ...finish(rc, g, source, d), truth: d.claimTrue ?? truth };
      out.push(r);
      g.rumors.push(r);
      break;
    }
  }
  return out;
}

function finish(rc: RumorContext, g: GossipState, source: GossipSource, d: Draft): Rumor {
  const { key, vars, claimTrue: _claimTrue, ...rest } = d;
  return { ...rest, id: `r${g.next++}`, week: rc.now, sourceId: source.id, text: voice(rc, source, body(rc, key, vars)) };
}

/** A leak from your set becomes a column item, credited to a source who covers sets (likelier the more reliable). */
export function leakRumor(rc: RumorContext, g: GossipState, p: Production, inc: Incident, leakText: string): Rumor | undefined {
  const sources = activeSources(rc.ctx, fromAbsWeek(rc.now).year).filter((s) => s.beats.includes('sets'));
  if (!sources.length) return undefined;
  const source = rc.rng.weighted(sources, (s) => reliabilityOf(rc.ctx, g, s.id));
  const buzz = inc.kind === 'dailies';
  const claim = buzz ? 'buzz' : (SET_KINDS as readonly string[]).includes(inc.kind) ? inc.kind : 'trouble';
  const title = p.pitch.script.title;
  const r: Rumor = {
    id: `r${g.next++}`, week: rc.now, sourceId: source.id, kind: 'set', claim, subject: p.id, leak: true,
    what: `${setWhat(rc.ctx, claim)} on ‘${title}’`, settleBy: absWeek(p.release) + 26,
    text: voice(rc, source, leakText, true), truth: true,
  };
  g.rumors.push(r);
  return r;
}

// ─── Settling ───────────────────────────────────────────────────────────────

/** Settle what can be settled this week; returns the rumors settled. */
export function settleRumors(ctx: SimContext, play: PlaySave, g: GossipState, now: number, before?: DiscoveredStats): Rumor[] {
  const c = cfgOf(ctx);
  const done: Rumor[] = [];
  const void_ = new Set<string>();
  const year = fromAbsWeek(now).year;
  const settle = (r: Rumor, called: boolean) => {
    r.settled = called ? 'called' : 'missed';
    r.settledWeek = now;
    const rec = (g.record[r.sourceId] ??= []);
    let y = rec.find((x) => x.year === year);
    if (!y) { y = { year, called: 0, missed: 0 }; rec.push(y); }
    if (called) y.called++; else y.missed++;
    done.push(r);
  };
  for (const r of g.rumors) {
    if (r.settled) continue;
    if (r.kind === 'set') {
      const p = play.slate.find((x) => x.id === r.subject);
      if (!p?.result) continue;
      const incidents = p.incidents ?? [];
      const within = (i: Incident) => i.week <= r.week + SET_WINDOW;
      const happened = r.claim === 'buzz' ? incidents.some((i) => i.kind === 'dailies') || p.result.finalQuality >= 70
        : r.claim === 'trouble' ? incidents.some((i) => isTrouble(i) && within(i))
        : incidents.some((i) => i.kind === r.claim && within(i));
      settle(r, happened);
    } else if (r.kind === 'rival') {
      const rel = Number(r.about);
      if (now < rel) continue;
      const f = rivalSlate(ctx, play, fromAbsWeek(rel).year).find((x) => x.record.id === r.subject);
      if (!f) continue;
      settle(r, (r.claim === 'bad') === (f.record.criticScore < c.splitScore));
    } else if (r.kind === 'casting') {
      if (now < r.settleBy) continue;
      const signed = play.bookings.some((b) => b.personId === r.subject && b.filmId === r.about);
      // A real tip whose deal fell through (or whose person you hired first) can't be judged: dropped, not scored.
      if (!signed && (r.truth || play.slate.some((p) => absWeek(p.greenlit) >= r.week && (p.directorId === r.subject || p.cast.some((c) => c.personId === r.subject))))) {
        void_.add(r.id);
        continue;
      }
      settle(r, signed);
    } else if (r.kind === 'behaviour') {
      // Settles when something this week showed that side of them (a range narrowed).
      const stat = r.about;
      const b = BEHAVIOUR[r.claim];
      if (!b || !stat) continue;
      const v = hiddenOf(ctx, r.subject, fromAbsWeek(now))?.[stat];
      if (v === undefined) continue;
      const after = knownRange(ctx.cfg, play.discovered, play.saveSeed, r.subject, stat, v);
      const prev = before ? knownRange(ctx.cfg, before, play.saveSeed, r.subject, stat, v) : undefined;
      if (!prev || after.hi - after.lo >= prev.hi - prev.lo) continue;
      const called = b.holds(v);
      settle(r, called);
      // A confirmed tip sharpens the picture a little more (off until measured and approved).
      const c = cfgOf(ctx);
      if (called && c.confirmNarrowing) {
        const event = (prev.hi - prev.lo) - (after.hi - after.lo);
        const width = (after.hi - after.lo) - Math.floor(c.confirmNarrowShare * event);
        play.discovered = { ...play.discovered, [r.subject]: { ...play.discovered[r.subject] } };
        reveal(ctx.cfg, play.discovered, new Rng(`${play.saveSeed}:gossip-narrow:${r.id}`), play.saveSeed, r.subject, stat, v, width);
      }
    } else if (r.kind === 'date') {
      const p = play.slate.find((x) => x.id === r.subject);
      if (!p) continue;
      const since = Number(r.about);
      const slipped = (p.incidents ?? []).some((i) => (i.kind === 'overrun' || i.kind === 'postdelay') && i.week > since && !!i.choice);
      if (slipped) settle(r, true);
      else if (now >= p.schedule.ready || p.result) settle(r, false);
    }
  }
  if (void_.size) g.rumors = g.rumors.filter((r) => !void_.has(r.id));
  return done;
}

/** Awards talk while a race is open: who has it sewn up, right as often as the source usually is. Its own dice and ids, so no other rumor moves. */
export function awardRumor(rc: RumorContext, g: GossipState, race: { key: string; settleBy: number; winner: string; others: string[]; vars: (choice: string) => Record<string, string | number>; what: (choice: string) => string }): Rumor | undefined {
  const sources = activeSources(rc.ctx, fromAbsWeek(rc.now).year).filter((s) => s.beats.includes('rivals'));
  if (!sources.length || !race.others.length || openAbout(g, 'award', race.key)) return undefined;
  const source = rc.rng.pick(sources), truth = rc.rng.chance(reliabilityOf(rc.ctx, g, source.id) / 100);
  const claim = truth ? race.winner : rc.rng.pick(race.others);
  const r: Rumor = {
    id: `aw${rc.now}`, week: rc.now, sourceId: source.id, kind: 'award', claim, subject: race.key, settleBy: race.settleBy,
    what: race.what(claim), text: voice(rc, source, body(rc, 'gossip_award', race.vars(claim))), truth,
  };
  g.rumors.push(r);
  return r;
}

/** The envelope is open: every rumor about that race was called or missed. */
export function settleAwardRumors(g: GossipState, key: string, winner: string, now: number) {
  const year = fromAbsWeek(now).year;
  for (const r of g.rumors) {
    if (r.settled || r.kind !== 'award' || r.subject !== key) continue;
    r.settled = r.claim === winner ? 'called' : 'missed';
    r.settledWeek = now;
    const rec = (g.record[r.sourceId] ??= []);
    let y = rec.find((x) => x.year === year);
    if (!y) { y = { year, called: 0, missed: 0 }; rec.push(y); }
    y[r.settled]++;
  }
}

/** Keep the column small for long saves: settled rumors for keepSettledWeeks, unsettled ones until well past due. */
export function compactGossip(ctx: SimContext, g: GossipState, now: number) {
  const keep = cfgOf(ctx).keepSettledWeeks;
  g.rumors = g.rumors.filter((r) => (r.settled ? now - (r.settledWeek ?? now) < keep : now <= r.settleBy + 8));
}

// ─── Source cards ───────────────────────────────────────────────────────────

export interface SourceCard {
  source: GossipSource;
  /** Last 52 weeks, and every year on record. */
  recent: { called: number; settled: number };
  years: SourceYear[];
  /** Studios the source is soft on (+) or hard on (−), by name. */
  leanings: { studio: string; lean: number }[];
}

export function sourceCards(ctx: SimContext, play: PlaySave): SourceCard[] {
  const g = play.gossip;
  if (!g) return [];
  const now = absWeek(play.date);
  return activeSources(ctx, play.date.year).map((source) => {
    const t = trackRecord(g, source.id, now);
    const years = [...(g.record[source.id] ?? [])].sort((a, b) => b.year - a.year);
    const leanings = Object.entries(source.leanings).filter(([, v]) => v !== 0).map(([id, lean]) => ({ studio: ctx.db.studios[id]?.name ?? id, lean }));
    return { source, recent: { called: t.called, settled: t.called + t.missed }, years, leanings };
  });
}

// ─── The column ─────────────────────────────────────────────────────────────

export interface ColumnItem {
  text: string; sourceId: string; source: string; settled?: 'called' | 'missed';
  /** The source's last 52 weeks: rumors called and settled. */
  record: { called: number; settled: number };
}

/** What the column prints this week: the new rumors, then a note or two on rumors that settled. */
export function gossipColumn(ctx: SimContext, play: PlaySave): ColumnItem[] {
  const g = play.gossip;
  if (!g) return [];
  const now = absWeek(play.date);
  const name = (id: string) => ctx.db.gossip_sources[id]?.name ?? 'A source';
  const rec = (id: string) => {
    const t = trackRecord(g, id, now);
    return { called: t.called, settled: t.called + t.missed };
  };
  const fresh = g.rumors.filter((r) => r.week === now).map((r) => ({ text: r.text, sourceId: r.sourceId, source: name(r.sourceId), record: rec(r.sourceId) }));
  const rng = new Rng(`${play.saveSeed}:gossip-notes:${now}`);
  const notes = g.rumors.filter((r) => r.settledWeek === now && now - r.week >= 2).slice(0, 2).map((r) => ({
    text: freshHeadline(ctx.db, rng, r.settled === 'called' ? 'gossip_called' : 'gossip_missed', { source: name(r.sourceId), what: r.what }, new Set(), ''),
    sourceId: r.sourceId, source: name(r.sourceId), settled: r.settled, record: rec(r.sourceId),
  }));
  return [...fresh, ...notes].filter((x) => x.text);
}
