/**
 * Television, step T1 (docs/proposals/television.md): you make shows and sell them to networks. Off until the owner has seen it
 * measured (tv.enabled). It has its own dice, memos and lines in the books, so a studio that makes no shows plays as before.
 */
import { absWeek, fromAbsWeek } from '../ai/bots';
import type { Actor, Executive, Network } from '../model/entities';
import { list } from '../model/pack';
import type { FilmPlan } from '../model/production';
import type { GameDate, StatChange } from '../model/world';
import { Rng } from '../rng/rng';
import { isWorking, personStatsAt } from '../sim/aging';
import { convertMoney } from '../sim/economy';
import { castFit, type SimContext } from '../sim/quality';
import { clamp, keyframes } from '../sim/util';
import { marketFee } from './contracts';
import { roleClash } from './desk';
import { airMoments, keepPromises, premiereLift, showCharacters, type Moment } from './links';
import { ownShowIdeas, rivalTitles } from './tvRivals';
import type { SaveWorld } from '../save/save';
import type { CommissionScope, PlaySave } from './state';
import { orderCommission } from './scripts';
import { moneyText } from './text';
import { poolCharacter } from './characters';
import { useShowGrants } from './rightsDeals';

export interface ShowConcept { id: string; title: string; genre: string; minutes: 30 | 60; premise: string; /** One of our film scripts, to be made as a show. */ scriptId?: string; /** One of the studio's own planned shows (shows.json). */ planId?: string; /** What the readers think: 1–100, near the truth. */ read: number }
export interface Season {
  n: number;
  /** Episodes ordered, and the week the first one airs. */
  order: number; start: number;
  /** What we asked for, when the network ordered something else. */
  asked?: number;
  /** A new broadcast show gets 13 first: what the season comes to with the back nine. */
  full?: number;
  /** The network has said yes or no to the rest. */
  settled?: true;
  /** Quality this season has from its number of episodes. */
  extra?: number;
  /** How good it is (hidden while it runs). */
  quality: number;
  /** Viewers of each episode so far, as a share of what the network expects (1 = as hoped). */
  level: number[];
  /** Millions watching on average, once it has ended. */
  viewers?: number;
  cost: number; income: number;
  pulled?: true;
  /** Its big moments (play/links.ts). */
  moments?: Moment[];
  /** Which pool characters were in it, once it is over: the show may lose some. */
  who?: string[];
}
export interface Show {
  id: string; title: string; genre: string; minutes: 30 | 60; premise: string;
  /** The pack's show this is (shows.json). */
  planId?: string;
  networkId: string; runnerId?: string; regulars: string[];
  /** personId → the pool character they play. */
  characters?: Record<string, string>;
  /** Budget level: 1 = usual for the network. */
  scale: number;
  state: 'pilot' | 'passed' | 'ordered' | 'air' | 'waiting' | 'over';
  /** The week the network answers (pilot, waiting). */
  answer?: number;
  seasons: Season[];
  /** What the network pays of the usual fee: falls when you cut your price. */
  price: number;
  /** The coming or running season is the last, by your choice. */
  ending?: true;
  /** Turned down or cancelled and offered to someone else once. */
  moved?: true;
  /** Brought back from the dead once. */
  revived?: true;
  /** What a change of showrunner or a lost regular does to the next season (hidden). */
  shift?: number;
  /** The film ordered from it. */
  film?: true;
  why?: 'passed' | 'cancelled' | 'pulled' | 'ended';
  /** Episodes already sold for reruns. */
  sold: number;
  made: number;
  /** Episodes a season we ask for. Left out: whatever the network usually orders. */
  ask?: number;
  /** Another network is thinking about our number, and answers in this week. The order we have stands meanwhile. */
  trying?: { networkId: string; week: number };
  /** Cancelled, but its network would pay for a short last season, if we say so by this week. */
  farewell?: { order: number; week: number };
  /** The season after this one is ordered already. */
  sure?: true;
}
export interface TvState { shows: Show[]; next: number; flows: { week: number; amount: number; showId: string; /** The board counted it when it was sold. */ ahead?: true }[]; /** Showrunners whose worth you have seen. */ known: string[] }
export interface TvNote { showId: string; title: string; body: string; attention: boolean; headline?: { key: string; vars: Record<string, string> } }
export interface NewShow { concept: ShowConcept; networkId: string; runnerId?: string; regulars: string[]; characters?: Record<string, string>; scale: number; ask?: number }

export const tvOn = (ctx: SimContext) => ctx.cfg.tv.enabled && Object.keys(ctx.db.networks).length > 0;
export const networksOn = (ctx: SimContext, year: number): Network[] => Object.values(ctx.db.networks).filter((n) => n.from <= year && (n.to ?? 9999) >= year);
export const liveShows = (play: Pick<PlaySave, 'tv'>): Show[] => (play.tv?.shows ?? []).filter((s) => s.state !== 'over');
export const showCap = (ctx: SimContext, play: PlaySave): number => ctx.cfg.tv.maxShows[ctx.db.studios[play.studioId]?.tier ?? 'indie'] ?? 1;
const kindOf = (ctx: SimContext, n: Network) => ctx.cfg.tv.kinds[n.kind]!;
const network = (ctx: SimContext, s: Pick<Show, 'networkId'>) => ctx.db.networks[s.networkId]!;
export const seasonOf = (s: Show): Season | undefined => s.seasons.at(-1);
export const asksOn = (ctx: SimContext): boolean => ctx.cfg.tv.asks.enabled;
/** What a network says to our number: yes when it is near its own or it loves the show, halfway when it is keen, else its own. */
export function orderFor(ctx: SimContext, usual: number, ask: number | undefined, keen: number): number {
  const c = ctx.cfg.tv.asks;
  if (ask === undefined || !asksOn(ctx) || Math.abs(ask - usual) <= (keen >= 2 ? c.yesLoved : c.yes)) return asksOn(ctx) ? ask ?? usual : usual;
  return keen >= 1 ? Math.round((ask + usual) / 2) : usual;
}
/** A short season spreads its sets and crew over fewer episodes. A long one saves nothing: they are built and paid by the week. */
const orderCost = (ctx: SimContext, usual: number, order: number) => Math.max(1, Math.pow(usual / order, ctx.cfg.tv.asks.cost));
/** Quality points from the number of episodes: writers with fewer to fill do better, and stretching a story hurts more. */
export const orderPoints = (ctx: SimContext, usual: number, order: number): number => (asksOn(ctx) ? (order > usual ? ctx.cfg.tv.asks.stretch : ctx.cfg.tv.asks.quality) * Math.log2(usual / order) : 0);
export const usualOrder = (ctx: SimContext, networkId: string): number => kindOf(ctx, ctx.db.networks[networkId]!).order;
/** Episodes the season was planned for, the back nine included. */
export const fullOrder = (x: Season): number => x.full ?? x.order;
export const episodesMade = (s: Show): number => s.made;

// ─── What you can make ──────────────────────────────────────────────────────

export function showTitle(ctx: SimContext, dice: Rng): string {
  const word = (k: string) => { const l = list(ctx.db, `titles.${k}`); return l.length ? dice.pick(l) : 'Untitled'; };
  return dice.pick(list(ctx.db, 'titles.tv_pattern').length ? list(ctx.db, 'titles.tv_pattern') : ['{place}']).replace('{place}', word('tv_place')).replace('{thing}', word('tv_thing')).replace('{name}', word('tv_name')).replace('{name}', word('tv_name'));
}
/** This quarter's ideas. */
export function showConcepts(ctx: SimContext, play: PlaySave): ShowConcept[] {
  const q = Math.floor((play.date.week - 1) / 13), key = `${play.date.year}.${q}`;
  const dice = new Rng(`${play.saveSeed}:tvdesk:${key}`);
  const used = new Set([...(play.tv?.shows ?? []).map((s) => s.title), ...rivalTitles(ctx, play)]);
  const genres = Object.keys(ctx.db.genres);
  const told = new Set<string>();
  const own = ownShowIdeas(ctx, play).map((s): ShowConcept => ({ id: `plan:${s.id}`, planId: s.id, title: s.title, genre: s.genre, minutes: s.minutes, premise: s.premise, read: Math.round(clamp(new Rng(`${play.saveSeed}:tvplan:${s.id}`).normal(55, 13), 20, 95)) }));
  return [...own, ...Array.from({ length: ctx.cfg.tv.concepts }, (_, i) => {
    const genre = dice.pick(genres), minutes: 30 | 60 = ctx.db.genres[genre]!.name === 'Comedy' || dice.chance(0.15) ? 30 : 60;
    const title = showTitle(ctx, dice);
    const premises = list(ctx.db, minutes === 30 ? 'loglines.tv_half' : 'loglines.tv_hour').filter((p) => !told.has(p));
    const premise = premises.length ? dice.pick(premises) : '';
    told.add(premise);
    return { id: `${key}.${i}`, title, genre, minutes, premise, read: Math.round(clamp(dice.normal(55, 13), 20, 95)) };
  }).filter((c) => !used.has(c.title))];
}
/** Film scripts we hold, which could be shows instead. */
export function scriptConcepts(play: PlaySave): ShowConcept[] {
  return play.development.map(({ pitch: { script } }) => ({ id: `script:${script.id}`, scriptId: script.id, title: script.title, genre: script.genre, minutes: 60 as const, premise: script.logline,
    read: Math.round(clamp(script.quality + new Rng(`${play.saveSeed}:tvread:${script.id}`).normal(0, 7), 20, 95)) }));
}
const conceptWorth = (play: PlaySave, c: Pick<ShowConcept, 'id' | 'read' | 'scriptId'>) => play.development.find((h) => c.scriptId && h.pitch.script.id === c.scriptId)?.pitch.script.quality ?? clamp(c.read + new Rng(`${play.saveSeed}:tvconcept:${c.id}`).normal(0, 7), 10, 98);

export function showrunners(ctx: SimContext, play: PlaySave): { person: Executive; busy: boolean; known?: number }[] {
  const y = play.date.year, busy = new Set(liveShows(play).map((s) => s.runnerId));
  return Object.values(ctx.db.executives).filter((e) => e.roles.includes('producer') && e.debutYear <= y && (e.retireYear ?? 9999) >= y && e.id !== play.player?.personId)
    .map((person) => ({ person, busy: busy.has(person.id), ...(play.tv?.known.includes(person.id) ? { known: runnerSkill(ctx, play, person.id) } : {}) }));
}
/** How good someone is at running a show: rolled in every save, never read from who they are. */
const runnerSkill = (ctx: SimContext, play: PlaySave, id: string | undefined): number =>
  Math.round(id ? clamp(new Rng(`${play.saveSeed}:runner:${id}`).normal(ctx.cfg.tv.runner.mean, ctx.cfg.tv.runner.sd), 20, 97) : ctx.cfg.tv.runner.none);

const drawOf = (ctx: SimContext, a: Actor, date: GameDate) => personStatsAt(ctx.cfg, a, date, ctx.statChanges).stats.draw ?? 0;
/** Film stars give up films for a season, and charge for it. */
const starExtra = (ctx: SimContext, id: string, date: GameDate) => 1 + Math.max(0, (ctx.db.actors[id] ? drawOf(ctx, ctx.db.actors[id]!, date) : 0) - ctx.cfg.tv.star.from) * ctx.cfg.tv.star.perPoint;
/** What a regular earns an episode, in season `n`. */
export const regularFee = (ctx: SimContext, personId: string, date: GameDate, n = 1): number =>
  Math.round(marketFee(ctx, personId, date) * ctx.cfg.tv.regularShare * starExtra(ctx, personId, date) * Math.pow(1 + ctx.cfg.tv.raise, n - 1));
/** Making one episode, the regulars apart. A season shorter than the network's usual spreads its sets and crew over fewer episodes. */
export const episodeCost = (ctx: SimContext, s: Pick<Show, 'networkId' | 'minutes' | 'scale'>, year: number, order?: number): number =>
  Math.round(convertMoney(ctx.cfg, ctx.cfg.tv.episode[s.minutes === 30 ? 'half' : 'hour'] * kindOf(ctx, network(ctx, s)).cost * s.scale, 1985, year, 'productionCost') * (order && asksOn(ctx) ? orderCost(ctx, kindOf(ctx, network(ctx, s)).order, order) : 1));
export const episodeFee = (ctx: SimContext, s: Pick<Show, 'networkId' | 'minutes' | 'price'>, year: number): number =>
  Math.round(episodeCost(ctx, { ...s, scale: 1 }, year) * kindOf(ctx, network(ctx, s)).pays * s.price);
export const regularsCost = (ctx: SimContext, s: Pick<Show, 'regulars' | 'seasons'>, date: GameDate): number =>
  s.regulars.reduce((t, id) => t + regularFee(ctx, id, date, Math.max(1, s.seasons.length)), 0);
export const pilotCost = (ctx: SimContext, n: Pick<NewShow, 'networkId' | 'scale' | 'regulars'> & { minutes: 30 | 60 }, date: GameDate): number =>
  Math.round(episodeCost(ctx, n, date.year) * ctx.cfg.tv.pilot.cost + regularsCost(ctx, { regulars: n.regulars, seasons: [] }, date));

/** Actors who could be regulars: working and free for the pilot. */
export function regularOptions(ctx: SimContext, play: PlaySave, genre: string): { actor: Actor; fit: number; draw: number; fee: number }[] {
  const now = absWeek(play.date);
  return Object.values(ctx.db.actors).filter((a) => !a.attachedTo && isWorking(ctx.cfg, a, play.date.year) && !roleClash(ctx, play, a.id, now, now + ctx.cfg.tv.pilot.weeks, 'lead'))
    .map((actor) => ({ actor, fit: fitOf(ctx, actor, genre, play.date), draw: Math.round(drawOf(ctx, actor, play.date)), fee: regularFee(ctx, actor.id, play.date) }))
    .sort((a, b) => b.fit - a.fit || a.actor.id.localeCompare(b.actor.id));
}
function fitOf(ctx: SimContext, a: Actor, genre: string, date: GameDate): number {
  const plan = { script: { id: '', title: '', genre, logline: '', quality: 50, scope: 1 } as FilmPlan['script'], studioId: '', directorId: '', cast: [], budget: 0, shootDate: date };
  return ctx.db.genres[genre] ? Math.round(castFit(ctx, a, ctx.db.genres[genre]!, plan)) : 50;
}

export function showProblems(ctx: SimContext, play: PlaySave, n: NewShow): string[] {
  if (!tvOn(ctx)) return ['Television is switched off.'];
  const out: string[] = [], net = ctx.db.networks[n.networkId];
  if (liveShows(play).length >= showCap(ctx, play)) out.push(`The studio already runs ${showCap(ctx, play)} show${showCap(ctx, play) === 1 ? '' : 's'}, its limit.`);
  if (!net || !networksOn(ctx, play.date.year).includes(net)) out.push('Pick a network.');
  if (new Set(n.regulars).size !== ctx.cfg.tv.regulars) out.push(`Cast ${ctx.cfg.tv.regulars} different regulars.`);
  const free = new Set(regularOptions(ctx, play, n.concept.genre).map((o) => o.actor.id));
  if (n.concept.scriptId && !play.development.some((h) => h.pitch.script.id === n.concept.scriptId)) out.push('We no longer have that script.');
  if (n.regulars.some((id) => !free.has(id))) out.push('Someone in the cast isn’t free for the pilot.');
  const chosen = Object.values(n.characters ?? {}), may = chosen.length ? new Set(showCharacters(ctx, play).map((c) => c.id)) : undefined;
  if (may && (chosen.some((id) => !may.has(id)) || new Set(chosen).size < chosen.length)) out.push('One of those characters can’t be in this show.');
  if (n.runnerId && !showrunners(ctx, play).some((r) => r.person.id === n.runnerId && !r.busy)) out.push('That showrunner is busy.');
  if (net && pilotCost(ctx, { ...n, minutes: n.concept.minutes }, play.date) > play.cash) out.push('Not enough cash for the pilot.');
  return out;
}

const copy = (play: PlaySave): PlaySave => ({ ...play, ledger: play.ledger.map((l) => ({ ...l })), tv: { next: play.tv?.next ?? 1, flows: [...(play.tv?.flows ?? [])], known: [...(play.tv?.known ?? [])], shows: (play.tv?.shows ?? []).map((s) => ({ ...s, seasons: s.seasons.map((x) => ({ ...x, level: [...x.level], ...(x.moments ? { moments: x.moments.map((m) => ({ ...m })) } : {}) })) })) } });
function booksOf(play: PlaySave) {
  let l = play.ledger.find((x) => x.year === play.date.year);
  if (!l) { l = { year: play.date.year, spent: 0, marketing: 0, overhead: 0, theatrical: 0, ancillary: 0 }; play.ledger = [...play.ledger, l]; }
  return l;
}
/** Rerun money the board counts apart from when it is paid (board.rerunsWhenSold). Moves no cash. */
const countAhead = (play: PlaySave, amount: number) => { const l = booksOf(play); l.rerunsAhead = (l.rerunsAhead ?? 0) + amount; };
function money(play: PlaySave, amount: number) {
  const l = booksOf(play);
  if (amount >= 0) l.tvIn = (l.tvIn ?? 0) + amount; else l.tvOut = (l.tvOut ?? 0) - amount;
  play.cash += amount;
}
const book = (play: PlaySave, s: Show, from: number, to: number) => s.regulars.forEach((personId, i) => play.bookings.push({ personId, from, to, filmId: s.id, title: s.title, studioId: play.studioId, role: i ? 'supporting' : 'lead' }));

/** When this network answers a pilot that is ready in week `ready`. */
function answerWeek(ctx: SimContext, n: Network, ready: number): number {
  if (!kindOf(ctx, n).may) return ready + 4;
  const d = fromAbsWeek(ready);
  return absWeek({ year: d.week <= ctx.cfg.tv.may ? d.year : d.year + 1, week: ctx.cfg.tv.may });
}

/** Shoot a pilot for a network. */
export function makePilot(ctx: SimContext, src: PlaySave, n: NewShow): PlaySave {
  const problems = showProblems(ctx, src, n);
  if (problems.length) throw new Error(problems.join(' '));
  const play = copy(src), now = absWeek(play.date), tv = play.tv!;
  play.bookings = [...play.bookings];
  const show: Show = { id: `tv${tv.next++}`, ...(n.concept.planId ? { planId: n.concept.planId } : {}), title: n.concept.title, genre: n.concept.genre, minutes: n.concept.minutes, premise: n.concept.premise, networkId: n.networkId, ...(n.runnerId ? { runnerId: n.runnerId } : {}),
    regulars: n.regulars, ...(n.characters && Object.keys(n.characters).length ? { characters: Object.fromEntries(Object.entries(n.characters).filter(([p]) => n.regulars.includes(p))) } : {}), scale: n.scale, ...(n.ask && asksOn(ctx) ? { ask: n.ask } : {}), state: 'pilot', answer: answerWeek(ctx, ctx.db.networks[n.networkId]!, now + ctx.cfg.tv.pilot.weeks), seasons: [], price: 1, sold: 0, made: 0 };
  money(play, -pilotCost(ctx, { ...n, minutes: n.concept.minutes }, play.date));
  // The first season's quality is settled when the pilot is shot; the concept's worth goes with it.
  show.seasons = [{ n: 1, order: 0, start: 0, quality: quality(ctx, play, show, conceptWorth(play, n.concept), 1), level: [], cost: 0, income: 0 }];
  tv.shows.push(show);
  useShowGrants(ctx, play, show.id, Object.values(show.characters ?? {}));
  // A film script made as a show is no longer a film.
  const script = play.development.find((h) => n.concept.scriptId && h.pitch.script.id === n.concept.scriptId)?.pitch.script;
  if (script) {
    play.development = play.development.filter((h) => h.pitch.script !== script);
    if (script.planId) play.decisions = [...(play.decisions ?? []), { week: now, by: 'you', do: 'show', filmId: script.planId, title: script.title, now: ctx.db.networks[n.networkId]!.name }];
  }
  book(play, show, now, now + ctx.cfg.tv.pilot.weeks);
  return play;
}

function quality(ctx: SimContext, play: PlaySave, s: Show, concept: number, n: number): number {
  const c = ctx.cfg.tv.quality, cast = s.regulars.reduce((t, id, i) => t + (ctx.db.actors[id] ? fitOf(ctx, ctx.db.actors[id]!, s.genre, play.date) : 45) * (i ? 0.25 : 0.5), 0);
  return clamp(c.concept * concept + c.runner * runnerSkill(ctx, play, s.runnerId) + c.cast * cast + c.budget * Math.log2(s.scale) + new Rng(`${play.saveSeed}:tvq:${s.id}:${n}`).normal(0, c.sd), 5, 98);
}
/** The next season: near the last one, tiring with age. */
function nextQuality(ctx: SimContext, play: PlaySave, s: Show): number {
  const c = ctx.cfg.tv.quality, last = seasonOf(s)!, n = last.n + 1;
  return clamp(last.quality - (last.extra ?? 0) + new Rng(`${play.saveSeed}:tvq:${s.id}:${n}`).normal(n === 2 ? 1 : 0, c.seasonSd) - (n > c.tiresAfter ? c.tires : 0) + (s.shift ?? 0), 5, 98);
}

function startSeason(ctx: SimContext, play: PlaySave, s: Show, q: number, keen = 0, set?: number) {
  const now = absWeek(play.date), k = kindOf(ctx, network(ctx, s)), n = s.state === 'pilot' || s.state === 'passed' ? 1 : seasonOf(s)!.n + 1;
  const start = k.may ? absWeek({ year: play.date.year, week: ctx.cfg.tv.fall }) : now + k.wait;
  const agreed = set ?? orderFor(ctx, k.order, s.ask, keen), nine = ctx.cfg.tv.backNine, half = nine.enabled && n === 1 && k.may && agreed > nine.first;
  const order = half ? nine.first : agreed, extra = set ? 0 : orderPoints(ctx, k.order, agreed);
  const season: Season = { n, order, start, quality: extra ? clamp(q + extra, 5, 98) : q, level: [], cost: 0, income: 0, ...(extra ? { extra } : {}), ...(asksOn(ctx) && s.ask !== undefined && s.ask !== agreed && !set ? { asked: s.ask } : {}), ...(half ? { full: agreed } : {}) };
  s.seasons = n === 1 ? [season] : [...s.seasons, season];
  s.state = 'ordered'; delete s.answer; delete s.shift;
  book(play, s, start - ctx.cfg.tv.shootAhead, start + agreed + 2);
}

/** Viewers of an episode in millions, from its level. Undefined where the network keeps the figures. */
/** What reruns pay for one episode of a show watched at this level (1 = what the network hoped for). */
const rerunPerEpisode = (ctx: SimContext, s: Pick<Show, 'minutes'> & { ending?: boolean | undefined }, year: number, level: number) => {
  const r = ctx.cfg.tv.reruns;
  return convertMoney(ctx.cfg, r.perEpisode * (s.minutes === 30 ? 0.7 : 1), 1985, year, 'productionCost') * clamp(level, 0.2, 2.5) * (s.ending ? 1 + r.finale : 1);
};

/** The rerun money to expect at today's ratings. Undefined on a network that keeps every right to itself (streaming). */
export interface RerunOutlook {
  /** For each episode, once there are enough. */
  perEpisode: number;
  /** Episodes that make a rerun package, and how many are still to make. */
  from: number; toGo: number;
  /** The first package's worth, or the next one's for a show already in reruns. */
  worth: number;
  /** Already sold and still to be paid. */
  owed: number;
}
export function rerunOutlook(ctx: SimContext, play: Pick<PlaySave, 'tv'>, s: Pick<Show, 'networkId' | 'minutes' | 'seasons'> & Partial<Pick<Show, 'id' | 'made' | 'sold' | 'ending'>>, year: number): RerunOutlook | undefined {
  const n = ctx.db.networks[s.networkId];
  if (!n || ctx.cfg.tv.kinds[n.kind]!.secret) return undefined;
  const seen = s.seasons.filter((x) => x.level.length), from = ctx.cfg.tv.reruns.from, made = s.made ?? 0, sold = s.sold ?? 0;
  const level = seen.length ? seen.reduce((t, x) => t + x.level.reduce((a, b) => a + b, 0) / x.level.length, 0) / seen.length : 1;
  const perEpisode = Math.round(rerunPerEpisode(ctx, s, year, level));
  return { perEpisode, from, toGo: Math.max(0, from - made), worth: Math.round(perEpisode * (Math.max(from, made) - sold)), owed: (play.tv?.flows ?? []).filter((f) => s.id !== undefined && f.showId === s.id).reduce((t, f) => t + f.amount, 0) };
}

export function viewersOf(ctx: SimContext, s: Pick<Show, 'networkId'>, level: number, year: number): number | undefined {
  const n = network(ctx, s), k = kindOf(ctx, n);
  return k.secret ? undefined : Math.round(keyframes(ctx.cfg.tv.homes, year) * (keyframes(k.par, year) / 100) * (n.reach / 70) * level * 10) / 10;
}
/** The network's mood, in words. */
export function showMood(ctx: SimContext, s: Show): string {
  const w = s.state === 'pilot' ? 'waiting for an answer' : s.state === 'passed' ? 'turned down' : s.state === 'over' ? { passed: 'never picked up', cancelled: 'cancelled', pulled: 'pulled from the air', ended: 'ended on our terms' }[s.why ?? 'ended'] : '';
  if (w) return w;
  const l = seasonOf(s)?.level ?? [];
  if (l.length < 3) return s.state === 'ordered' ? 'ordered' : 'too early to say';
  const a = l.slice(-6).reduce((x, y) => x + y, 0) / Math.min(6, l.length), need = needOf(ctx, s);
  return a > need + 0.35 ? 'delighted' : a > need + 0.1 ? 'happy' : a > need - 0.1 ? 'on the bubble' : 'thinking of cancelling';
}
const needOf = (ctx: SimContext, s: Show) => ctx.cfg.tv.renew.need - network(ctx, s).patience * ctx.cfg.tv.renew.patience - (1 - s.price) * ctx.cfg.tv.renew.perCut;

/** Offer to take less for the next season, which makes a renewal likelier. */
export function cutPrice(src: PlaySave, id: string, by: number): PlaySave {
  const play = copy(src), s = play.tv!.shows.find((x) => x.id === id);
  if (!s || s.state === 'over' || s.price < 1) throw new Error('The price can only be cut once.');
  s.price = 1 - by;
  return play;
}
/** Make the coming or running season the last, or change your mind. */
export function endShow(src: PlaySave, id: string, ending: boolean): PlaySave {
  const play = copy(src), s = play.tv!.shows.find((x) => x.id === id);
  if (!s || s.state === 'over') throw new Error('That show is over.');
  if (ending) s.ending = true; else delete s.ending;
  if (ending && (s.state === 'passed' || s.state === 'pilot')) { s.state = 'over'; s.why = 'passed'; }
  return play;
}
/** Take a show its network turned down or cancelled to another one. Once only. */
export function shopShow(ctx: SimContext, src: PlaySave, id: string, networkId: string): PlaySave {
  const play = copy(src), s = play.tv!.shows.find((x) => x.id === id);
  if (!s || s.state !== 'passed' || s.moved) throw new Error('That show has nowhere left to go.');
  if (networkId === s.networkId || !networksOn(ctx, play.date.year).some((n) => n.id === networkId)) throw new Error('Pick another network.');
  delete s.farewell;
  s.networkId = networkId; s.moved = true; s.state = s.made ? 'waiting' : 'pilot'; s.answer = absWeek(play.date) + 4;
  return play;
}

// ─── How many episodes (docs/proposals/lengths.md, L2) ──────────────────────

/** Ask for this many episodes from the next order on. Nothing: whatever the network usually orders. */
export function askEpisodes(ctx: SimContext, src: PlaySave, id: string, n: number | undefined): PlaySave {
  const play = copy(src), s = play.tv!.shows.find((x) => x.id === id), c = ctx.cfg.tv.asks;
  if (!s || s.state === 'over' || !asksOn(ctx)) throw new Error('There is nothing to ask for.');
  if (n !== undefined && (!Number.isInteger(n) || n < c.min || n > c.max)) throw new Error(`Ask for ${c.min} to ${c.max} episodes.`);
  if (n === undefined) delete s.ask; else s.ask = n;
  return play;
}
/** What a number of ours would do, in words. */
export function askNote(ctx: SimContext, networkId: string, n: number): string {
  const usual = usualOrder(ctx, networkId), c = ctx.cfg.tv.asks;
  if (n === usual) return 'What they usually order.';
  const cost = Math.round((orderCost(ctx, usual, n) - 1) * 100), q = orderPoints(ctx, usual, n), far = Math.abs(n - usual);
  return [far <= c.yes ? 'They will say yes' : far <= c.yesLoved ? 'They say yes if they love it' : 'They have to be keen to meet us halfway', cost ? `an episode costs ${cost > 0 ? '+' : '−'}${Math.abs(cost)}%` : '',
    Math.abs(q) >= 0.5 ? `quality about ${q > 0 ? '+' : '−'}${Math.abs(q).toFixed(0)}` : '', n < usual ? 'the cast is free sooner, and reruns are further off' : 'reruns come sooner'].filter(Boolean).join(' · ') + '.';
}
/** Take the short last season its network offered with the cancellation. It ends on our terms. */
export function takeFarewell(ctx: SimContext, src: PlaySave, id: string): PlaySave {
  const play = copy(src), s = play.tv!.shows.find((x) => x.id === id);
  if (!s?.farewell || s.state !== 'passed' || absWeek(play.date) > s.farewell.week) throw new Error('That offer is gone.');
  const { order } = s.farewell;
  delete s.farewell;
  s.state = 'waiting'; s.ending = true; play.bookings = [...play.bookings];
  startSeason(ctx, play, s, nextQuality(ctx, play, s), 0, order);
  return play;
}
/** Why another network can't be asked for our number now, or nothing if it can. */
export function tryProblem(ctx: SimContext, play: PlaySave, s: Show, networkId?: string): string | undefined {
  const x = seasonOf(s), now = absWeek(play.date), c = ctx.cfg.tv;
  if (!asksOn(ctx) || s.state !== 'ordered' || x?.asked === undefined) return 'Its network said yes to our number.';
  if (s.trying) return 'Another network is thinking it over.';
  if (now + c.asks.weeks > x.start - c.shootAhead) return 'It is too late: the season is about to shoot.';
  if (networkId === undefined) return undefined;
  const n = networksOn(ctx, play.date.year).find((o) => o.id === networkId);
  if (!n || n.id === s.networkId) return 'Pick another network.';
  if (kindOf(ctx, n).may && now + c.asks.weeks > absWeek({ year: play.date.year, week: c.fall }) - c.shootAhead) return 'Its autumn is already set.';
  return undefined;
}
/** Take our number to another network. The order we have stands until it answers, and after it if it says no. */
export function tryNetwork(ctx: SimContext, src: PlaySave, id: string, networkId: string): PlaySave {
  const play = copy(src), s = play.tv!.shows.find((x) => x.id === id);
  const problem = s ? tryProblem(ctx, play, s, networkId) : 'No such show.';
  if (problem) throw new Error(problem);
  s!.trying = { networkId, week: absWeek(play.date) + ctx.cfg.tv.asks.weeks };
  return play;
}

// ─── Changing our minds (docs/proposals/what-if.md, W6) ─────────────────────

const showIn = (play: PlaySave, id: string) => { const s = play.tv!.shows.find((x) => x.id === id); if (!s) throw new Error('No such show.'); return s; };
export const runnerPrice = (ctx: SimContext, s: Show, year: number) => Math.round(episodeCost(ctx, s, year) * ctx.cfg.tv.change.runner);
/** Put someone else in charge (or nobody). They start with the next season. */
export function changeRunner(ctx: SimContext, src: PlaySave, id: string, runnerId: string | undefined): PlaySave {
  const play = copy(src), s = showIn(play, id), price = runnerPrice(ctx, s, play.date.year);
  if (s.state === 'over' || s.state === 'pilot' || !s.made) throw new Error('Showrunners change between seasons, once a show is on the air.');
  if (s.runnerId === runnerId) throw new Error('They already run it.');
  if (runnerId && !showrunners(ctx, play).some((r) => r.person.id === runnerId && !r.busy)) throw new Error('That showrunner is busy.');
  if (price > play.cash) throw new Error('Not enough cash to settle with the old one.');
  s.shift = (s.shift ?? 0) + ctx.cfg.tv.quality.runner * (runnerSkill(ctx, play, runnerId) - runnerSkill(ctx, play, s.runnerId));
  if (runnerId) s.runnerId = runnerId; else delete s.runnerId;
  money(play, -price);
  return play;
}

/** What bringing a dead show back would take. */
export function reviveQuote(ctx: SimContext, play: PlaySave, s: Show): { cost: number; missing: string[]; problem?: string } {
  const now = absWeek(play.date), last = seasonOf(s), c = ctx.cfg.tv.change;
  const missing = s.regulars.filter((id) => { const a = ctx.db.actors[id]; return !a || !isWorking(ctx.cfg, a, play.date.year) || !!roleClash(ctx, play, id, now, now + ctx.cfg.tv.pilot.weeks, 'lead'); });
  const cost = Math.round(episodeCost(ctx, s, play.date.year) * c.revive);
  const others = new Set(liveShows(play).flatMap((x) => Object.values(x.characters ?? {})));
  const problem = s.state !== 'over' || !s.made ? 'Only a show that has been on the air can come back.' : s.revived ? 'It has been brought back once already.'
    : last && now - (last.start + last.level.length) > c.years * 52 ? 'It has been gone too long.' : liveShows(play).length >= showCap(ctx, play) ? 'The studio already runs all the shows it can.'
      : missing.length === s.regulars.length ? 'Nobody from the cast is free.' : Object.values(s.characters ?? {}).some((x) => others.has(x)) ? 'One of its characters is in another show now.' : cost > play.cash ? 'Not enough cash.' : undefined;
  return { cost, missing, ...(problem ? { problem } : {}) };
}
/** Offer a dead show to a network. They decide on how it did, and on whether it suits them. */
export function reviveShow(ctx: SimContext, src: PlaySave, id: string, networkId: string): PlaySave {
  const play = copy(src), s = showIn(play, id), q = reviveQuote(ctx, play, s);
  if (q.problem) throw new Error(q.problem);
  if (!networksOn(ctx, play.date.year).some((n) => n.id === networkId)) throw new Error('Pick a network.');
  s.shift = (s.shift ?? 0) - q.missing.length * ctx.cfg.tv.change.perMissing;
  s.regulars = s.regulars.filter((x) => !q.missing.includes(x));
  if (s.characters) s.characters = Object.fromEntries(Object.entries(s.characters).filter(([p]) => s.regulars.includes(p)));
  Object.assign(s, { networkId, state: 'waiting', answer: absWeek(play.date) + 4, revived: true, moved: true });
  delete s.farewell; delete s.sure; delete s.why; delete s.ending;
  money(play, -q.cost);
  return play;
}

/** The film of a show: a script written to order, under its name. */
export function filmOfShow(ctx: SimContext, src: PlaySave, id: string, scope: CommissionScope): PlaySave {
  const s = src.tv?.shows.find((x) => x.id === id);
  if (!s?.made || s.film) throw new Error(s?.film ? 'That film has been ordered already.' : 'It has to have been on the air first.');
  const play = copy(orderCommission(ctx, src, { genre: s.genre, scope }, `${s.title}: The Movie`));
  showIn(play, id).film = true;
  return play;
}

/** What a network makes of a pilot: over `pick.need` it orders the show. */
function pilotRead(ctx: SimContext, play: PlaySave, s: Show, q: number, n: Network, dice: Rng): number {
  const c = ctx.cfg.tv, lead = ctx.db.actors[s.regulars[0]!];
  return q + dice.normal(0, c.pick.sd) + (n.tastes[s.genre] ?? 0) * c.pick.taste + ((lead ? drawOf(ctx, lead, play.date) : 40) - 50) * c.pick.draw;
}
/** 0: it will do. 1: keen. 2: loves it. */
const keenOn = (over: number, [keen, loved]: [number, number]) => (over >= loved ? 2 : over >= keen ? 1 : 0);
const orderText = (s: Show) => { const x = seasonOf(s)!; return x.full ? `${x.order} episodes, and ${x.full - x.order} more if it catches on` : `${x.order} episodes`; };
const haggle = (s: Show) => (seasonOf(s)!.asked === undefined ? '' : ` We asked for ${seasonOf(s)!.asked}. Do nothing to take their number, or try another network on the Shows page: this order stands meanwhile.`);

// ─── The week ────────────────────────────────────────────────────────────────

/** Money, episodes and answers. Changes `play` (its own copies of what it touches) and returns what to tell the player. */
export function tvWeek(ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>): TvNote[] {
  if (!play.tv?.shows.length) return [];
  const next = copy(play);
  play.ledger = next.ledger; play.tv = next.tv!; play.bookings = [...play.bookings];
  const c = ctx.cfg.tv, now = absWeek(play.date), y = play.date.year, notes: TvNote[] = [];
  const due = play.tv.flows.filter((f) => f.week <= now);
  const seen = due.reduce((t, f) => t + (f.ahead ? f.amount : 0), 0);
  if (seen) countAhead(play, -seen);
  if (due.length) { money(play, due.reduce((t, f) => t + f.amount, 0)); play.tv.flows = play.tv.flows.filter((f) => f.week > now); }
  for (const s of play.tv.shows) {
    if (s.state === 'over') continue;
    const n = network(ctx, s), k = kindOf(ctx, n), dice = new Rng(`${play.saveSeed}:tv:${s.id}:${now}`), season = seasonOf(s)!;
    const say = (title: string, body: string, attention = true, headline?: string) => notes.push({ showId: s.id, title, body, attention, ...(headline ? { headline: { key: headline, vars: { show: s.title, network: n.shortName ?? n.name } } } : {}) });
    const over = (why: NonNullable<Show['why']>) => { s.state = 'over'; s.why = why; delete s.answer; play.bookings = play.bookings.flatMap((b) => (b.filmId !== s.id || b.to <= now ? [b] : b.from < now ? [{ ...b, to: now }] : [])); };
    if (n.to && n.to < y) { over('cancelled'); say(`${n.shortName ?? n.name} has closed`, `‘${s.title}’ goes with it.`); continue; }
    if ((s.state === 'pilot' || s.state === 'waiting') && now >= (s.answer ?? now)) {
      if (s.state === 'pilot') {
        const read = pilotRead(ctx, play, s, season.quality, n, dice);
        if (read >= c.pick.need) { startSeason(ctx, play, s, season.quality, keenOn(read - c.pick.need, c.asks.pilot)); say(`${n.shortName ?? n.name} orders ‘${s.title}’`, `${orderText(s)}, first one in ${fromAbsWeek(seasonOf(s)!.start).year === y ? 'the autumn' : 'the new year'}. They pay ${moneyText(episodeFee(ctx, s, y))} an episode; it costs us ${moneyText(episodeCost(ctx, s, y, fullOrder(seasonOf(s)!)) + regularsCost(ctx, s, play.date))}.${haggle(s)}`, true, 'tv_ordered'); }
        else if (s.moved) { over('passed'); say(`‘${s.title}’ is dead`, `${n.shortName ?? n.name} passed too. The pilot money is gone.`); }
        else { s.state = 'passed'; delete s.answer; say(`${n.shortName ?? n.name} passes on ‘${s.title}’`, 'You can offer the pilot to one other network, or let it go.'); }
        continue;
      }
      const avg = season.level.reduce((a, b) => a + b, 0) / Math.max(1, season.level.length);
      const p = 1 / (1 + Math.exp(-(avg - needOf(ctx, s) + (n.tastes[s.genre] ?? 0) * 0.005) * c.renew.steep));
      const yes = dice.chance(p) || s.sure === true, rare = new Rng(`${play.saveSeed}:tvorder:${s.id}:${season.n}`), two = c.twoSeasons;
      delete s.sure;
      if (yes) { const both = two.enabled && !s.ending && season.n >= two.from && avg - needOf(ctx, s) >= two.over && rare.chance(two.chance); startSeason(ctx, play, s, nextQuality(ctx, play, s), keenOn(avg - needOf(ctx, s), c.asks.renewal)); if (both) s.sure = true; say(both ? `‘${s.title}’ gets two more seasons` : `‘${s.title}’ is renewed`, `${n.shortName ?? n.name} wants season ${seasonOf(s)!.n}${both ? ` and season ${seasonOf(s)!.n + 1}, whatever the ratings do` : ''}${s.ask === undefined ? '' : `, ${orderText(s)}`}. The regulars get their raises.${haggle(s)}`, true, 'tv_renewed'); }
      else if (s.moved) { over('cancelled'); say(`‘${s.title}’ is finished`, `${n.shortName ?? n.name} says no. That was the last door.`, true, 'tv_cancelled'); }
      else if (c.farewell.enabled && season.n >= c.farewell.seasons && rare.chance(c.farewell.chance)) {
        s.state = 'passed'; delete s.answer;
        s.farewell = { order: clamp(Math.round(k.order * c.farewell.share), c.farewell.min, c.farewell.max), week: now + c.farewell.weeks };
        say(`${n.shortName ?? n.name} cancels ‘${s.title}’, but offers a goodbye`, `After ${season.n} seasons and ${s.made} episodes, they would pay for ${s.farewell.order} more to finish the story. Say yes on the Shows page within ${c.farewell.weeks} weeks, offer it to one other network, or let it go.`, true, 'tv_cancelled');
      }
      else { s.state = 'passed'; delete s.answer; say(`${n.shortName ?? n.name} cancels ‘${s.title}’`, `After ${season.n} season${season.n === 1 ? '' : 's'} and ${s.made} episodes. You can offer it to one other network, or let it go.`, true, 'tv_cancelled'); }
      continue;
    }
    if (s.trying && now >= s.trying.week) {
      const o = ctx.db.networks[s.trying.networkId]!, ask = season.asked ?? season.order, q = season.quality - (season.extra ?? 0), before = s.seasons.at(-2);
      delete s.trying;
      // Judged as its own network would: a pilot on what they see, a running show on how it did.
      const avg = before ? before.level.reduce((a, b) => a + b, 0) / Math.max(1, before.level.length) : 0;
      const over = before ? avg - needOf(ctx, { ...s, networkId: o.id }) + (o.tastes[s.genre] ?? 0) * 0.005 : pilotRead(ctx, play, s, q, o, dice) - c.pick.need;
      const theirs = orderFor(ctx, kindOf(ctx, o).order, ask, keenOn(over, before ? c.asks.renewal : c.asks.pilot));
      if (o.to && o.to < y) say(`${o.name} is gone`, `‘${s.title}’ stays at ${n.shortName ?? n.name}, ${season.order} episodes.`);
      else if (over < 0) say(`${o.name} says no to ‘${s.title}’`, `It stays at ${n.shortName ?? n.name}, which wants ${season.order} episodes.`);
      else if (Math.abs(theirs - ask) >= Math.abs(fullOrder(season) - ask)) say(`${o.name} can’t do better for ‘${s.title}’`, `They would order ${theirs}. It stays at ${n.shortName ?? n.name}, which wants ${season.order}.`);
      else {
        play.bookings = play.bookings.filter((b) => b.filmId !== s.id || b.from <= now);
        s.networkId = o.id;
        if (before) { s.seasons = s.seasons.slice(0, -1); s.state = 'waiting'; } else s.state = 'pilot';
        startSeason(ctx, play, s, q, keenOn(over, before ? c.asks.renewal : c.asks.pilot));
        say(`‘${s.title}’ moves to ${o.name}`, `They ordered ${orderText(s)}, and pay ${moneyText(episodeFee(ctx, s, y))} an episode.`, true, 'tv_ordered');
      }
      continue;
    }
    if (s.state === 'ordered' && now >= season.start) { s.state = 'air'; for (const x of keepPromises(play, s)) say(`‘${s.title}’ picks up where ‘${x.title}’ left off`, `Audiences were promised more: “${x.text}.” Now they have it.`, false, 'tv_kept'); }
    if (s.state !== 'air' || (k.may && play.date.week >= 51)) continue;
    // One episode.
    const want = Math.exp((season.quality - c.viewers.par) * c.viewers.perPoint) * (1 + (n.tastes[s.genre] ?? 0) * c.viewers.taste);
    const slot = Math.exp(new Rng(`${play.saveSeed}:tvslot:${s.id}:${season.n}`).normal(0, c.viewers.slotSd));
    const lead = ctx.db.actors[s.regulars[0]!];
    const before = season.level.at(-1) ?? (season.n > 1 ? s.seasons.at(-2)!.level.at(-1) ?? 1 : 1 + ((lead ? drawOf(ctx, lead, play.date) : 40) - 45) * c.viewers.draw);
    const level = clamp((before * (season.level.length ? 1 : premiereLift(ctx, play, world, s)) + (want * slot - before) * c.viewers.settle) * Math.exp(dice.normal(0, c.viewers.weekSd)), 0.05, 5);
    const big = airMoments(ctx, play, s);
    season.level.push(Math.round(level * big.lift * 1000) / 1000);
    for (const m of big.aired) if (m.kind === 'death' || m.kind === 'crossover') notes.push({ showId: s.id, title: '', body: '', attention: false, headline: { key: `tv_${m.kind}`, vars: { show: s.title, network: n.shortName ?? n.name, character: (m.who && poolCharacter(ctx, play, m.who)?.name) || '', other: play.tv.shows.find((x) => x.id === m.with)?.title ?? '' } } });
    const cost = episodeCost(ctx, s, y, fullOrder(season)) + regularsCost(ctx, s, play.date) + big.cost, fee = episodeFee(ctx, s, y);
    money(play, -cost); money(play, fee);
    season.cost += cost; season.income += fee; s.made++;
    const pulled = k.may && season.level.length === c.pull.after && !s.ending && !s.sure && level < c.pull.below - n.patience * c.renew.patience && dice.chance(c.pull.chance);
    if (!pulled && season.full && !season.settled && season.level.length >= c.backNine.after) {
      const so = season.level.reduce((a, b) => a + b, 0) / season.level.length, more = season.full - season.order;
      season.settled = true;
      if (new Rng(`${play.saveSeed}:tvnine:${s.id}`).chance(1 / (1 + Math.exp(-(so - needOf(ctx, s) + c.backNine.easier + (n.tastes[s.genre] ?? 0) * 0.005) * c.renew.steep)))) {
        // A last episode planned as the finale moves with the finale.
        for (const m of season.moments ?? []) if (!m.done && m.ep === season.order) m.ep = season.full;
        season.order = season.full;
        say(`${n.shortName ?? n.name} orders the rest of ‘${s.title}’`, `${more} more episodes, ${season.order} in all.`, true, 'tv_ordered');
      } else {
        play.bookings = play.bookings.map((b) => (b.filmId === s.id && b.to > now ? { ...b, to: Math.min(b.to, now + season.order - season.level.length + 2) } : b));
        say(`${n.shortName ?? n.name} leaves ‘${s.title}’ at ${season.order}`, 'No back nine. It finishes what it has, and the network decides on another season in May.');
      }
    }
    if (!pulled && season.level.length < season.order) continue;
    // The season is over.
    const avg = season.level.reduce((a, b) => a + b, 0) / season.level.length;
    const watching = viewersOf(ctx, s, avg, y);
    if (watching !== undefined) season.viewers = watching;
    if (s.runnerId && !play.tv.known.includes(s.runnerId)) play.tv.known.push(s.runnerId);
    const abroad = Math.round(season.cost * c.abroad * clamp(avg, 0, 2.5));
    if (abroad && !k.secret) { play.tv.flows.push({ week: now + 26, amount: abroad, showId: s.id }); season.income += abroad; }
    const fame: StatChange[] = [];
    for (const id of s.regulars) {
      const a = ctx.db.actors[id];
      const d = a ? Math.round(clamp((avg - 0.8) * c.fame.perLevel * (1 - drawOf(ctx, a, play.date) / 100), -2, c.fame.max)) : 0;
      if (d) fame.push({ personId: id, date: play.date, stat: 'draw', delta: d, kind: 'fame', reason: `Season ${season.n} of ‘${s.title}’`, sourceId: s.id });
    }
    if (fame.length) play.statChanges = [...play.statChanges, ...fame];
    // Whoever died leaves when the season is done.
    const inIt = Object.values(s.characters ?? {});
    if (inIt.length) season.who = inIt;
    const gone = new Set((season.moments ?? []).flatMap((m) => (m.kind === 'death' && m.done && m.personId ? [m.personId] : [])));
    if (gone.size) { s.regulars = s.regulars.filter((id) => !gone.has(id)); s.characters = Object.fromEntries(Object.entries(s.characters ?? {}).filter(([id]) => !gone.has(id))); }
    // Old seasons keep their average only, so long games stay small.
    for (const old of s.seasons.slice(0, -1)) if (old.level.length > 1) old.level = [Math.round((old.level.reduce((a, b) => a + b, 0) / old.level.length) * 1000) / 1000];
    if (!k.secret && s.made >= c.reruns.from && s.made > s.sold) {
      const all = s.seasons.reduce((t, x) => t + x.level.reduce((a, b) => a + b, 0) / Math.max(1, x.level.length), 0) / s.seasons.length;
      const worth = (s.made - s.sold) * rerunPerEpisode(ctx, s, y, all), each = Math.round(worth / c.reruns.quarters), ahead = ctx.cfg.board.rerunsWhenSold;
      for (let q = 1; q <= c.reruns.quarters; q++) play.tv.flows.push({ week: now + q * 13, amount: each, showId: s.id, ...(ahead ? { ahead } : {}) });
      if (ahead) countAhead(play, each * c.reruns.quarters);
      say(s.sold ? `More reruns of ‘${s.title}’ sold` : `‘${s.title}’ goes into reruns`, `${s.made} episodes are enough to run every day somewhere. ${moneyText(worth)} comes in over the next ${Math.round(c.reruns.quarters / 4)} years.`, !s.sold, s.sold ? undefined : 'tv_reruns');
      s.sold = s.made;
    }
    if (pulled) { season.pulled = true; over('pulled'); say(`${n.shortName ?? n.name} pulls ‘${s.title}’`, `Off the air after ${season.level.length} episodes. Almost nobody was watching.`, true, 'tv_cancelled'); }
    else if (s.ending) { over('ended'); say(`‘${s.title}’ takes its bow`, `${s.made} episodes over ${season.n} season${season.n === 1 ? '' : 's'}, ended the way we wanted.`, true, 'tv_finale'); }
    else { s.state = 'waiting'; s.answer = answerWeek(ctx, n, now); }
  }
  return notes;
}
