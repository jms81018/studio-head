/**
 * Everyone else's television, step T3 (docs/proposals/television.md): rivals' shows, the ratings chart and May.
 * Worked out from the save's seed whenever it is asked for, so nothing is stored. Information only: it books nobody, moves no
 * money and never touches a film or one of your shows.
 */
import { absWeek } from '../ai/bots';
import type { Actor, Network, Studio, TvShow } from '../model/entities';
import { list } from '../model/pack';
import { Rng } from '../rng/rng';
import { isWorking, personStatsAt } from '../sim/aging';
import type { SimContext } from '../sim/quality';
import { clamp } from '../sim/util';
import { startWeek } from '../world/universe';
import type { PlaySave } from './state';
import { networksOn, seasonOf, showCap, showTitle, tvOn, viewersOf, type Show, type TvState } from './tv';

export interface RivalSeason { n: number; /** Hidden. */ quality: number; start: number; /** Weeks in which an episode airs. */ weeks: number[]; levels: number[]; average: number; /** When its future is settled, and how. */ verdict: number; renewed: boolean; pulled?: true;
  /** What a full season would have been, when its network started it with fewer, and the episode after which it chose. */ full?: number; chose?: number;
  /** Two seasons ordered at once: the next is safe. */ two?: true; /** Cancelled, but coming back for a short last season. */ goodbye?: true; /** That last season. */ last?: true }
export interface RivalShow { id: string; title: string; genre: string; minutes: 30 | 60; networkId: string; /** '' for a company outside the studios list. */ studioId: string; leadId?: string; /** A lead who isn't in the people files. */ leadName?: string; /** The pack's show this is (shows.json), and its seasons before this book starts. */ planId?: string; past?: number; seasons: RivalSeason[] }
/** A rival's show as the town knows it this week. */
export interface RivalShowView { show: RivalShow; season: RivalSeason; onAir: boolean; episodes: number; /** Its fate, once settled. */ state: 'running' | 'renewed' | 'cancelled'; average: number }
export interface RatingRow { id: string; title: string; networkId: string; studioId: string; mine: boolean; viewers: number; /** Against last week, as a share; undefined for a premiere. */ change?: number; episode: number; season: number }

export const rivalTvOn = (ctx: SimContext) => tvOn(ctx) && ctx.cfg.tv.rivals.enabled;

/** Weeks before a show is due by which its maker must have started: anything due sooner than that after the game opens is already ordered. */
const NOTICE = 17;

const cache = new WeakMap<SimContext['db']['networks'], Map<string, RivalShow[]>>();
type Who = Pick<PlaySave, 'saveSeed' | 'studioId' | 'startYear' | 'player' | 'tv' | 'rivalRenewals'>;
/** Do rivals' shows live by the same renewal rules as yours in season year `y`? A game begun before that rule keeps the past it had. */
const sameRules = (ctx: SimContext, play: Who, y: number) => ctx.cfg.tv.rivals.renewals && play.rivalRenewals !== undefined && y >= play.rivalRenewals;

/** The season year a show starts in: networks that decide in May count from the autumn. */
const seasonYear = (ctx: SimContext, n: Network, s: TvShow) => (ctx.cfg.tv.kinds[n.kind]!.may && s.week < 26 ? s.year - 1 : s.year);
/** In a replacement universe nothing is invented before the game opens, nor while its own shows are still to come. */
const inventsFrom = (ctx: SimContext, play: Who): number => {
  const years = Object.values(ctx.db.shows).map((s) => s.year);
  return !ctx.universe || !years.length ? -Infinity : Math.max(play.startYear, ...years.map((y) => y + 1));
};

/** Every show that isn't run by you, from some years before the game began through season year `to`. What came before never changes as `to` grows. */
function allShows(ctx: SimContext, play: Who, to: number): RivalShow[] {
  const yours = (play.tv?.shows ?? []).flatMap((s) => (s.planId ? [s.planId] : []));
  const key = `${play.saveSeed}|${play.studioId}|${play.startYear}|${to}|${play.rivalRenewals ?? ''}|${yours.join()}`;
  const by = cache.get(ctx.db.networks) ?? cache.set(ctx.db.networks, new Map()).get(ctx.db.networks)!;
  const hit = by.get(key);
  if (hit) return hit;
  if (by.size > 12) by.clear();
  const c = ctx.cfg.tv, r = c.rivals, invents = inventsFrom(ctx, play);
  const out: RivalShow[] = [], live = new Map<string, { show: RivalShow; quality: number; week: number }>(), used = new Map<string, number>(), ended: { show: RivalShow; year: number }[] = [];
  const plans = Object.values(ctx.db.shows).filter((s) => !yours.includes(s.id)).sort((a, b) => a.year - b.year || a.week - b.week || a.id.localeCompare(b.id));
  for (const s of plans) used.set(s.title, 9999);
  const air = (slot: string, n: Network, y: number, dice: Rng, week: number, first?: number) => {
    const x = live.get(slot)!, season = playSeason(ctx, n, x.show, x.quality, y, week, dice, first, sameRules(ctx, play, y) ? play.saveSeed : undefined);
    x.show.seasons.push(season);
    if (!season.renewed) { live.delete(slot); ended.push({ show: x.show, year: y }); }
  };
  for (let y = play.startYear - r.historyYears; y <= to; y++) for (const n of Object.values(ctx.db.networks).sort((a, b) => a.id.localeCompare(b.id))) {
    const mine = () => [...live].filter(([, x]) => x.show.networkId === n.id);
    if (n.from > y || (n.to ?? 9999) < y) { for (const [slot] of mine()) live.delete(slot); continue; }
    const again = (x: { show: RivalShow; quality: number }, dice: Rng) => { x.quality = clamp(x.quality + dice.normal(0, c.quality.seasonSd) - (x.show.seasons.length >= c.quality.tiresAfter ? c.quality.tires : 0), 5, 98); };
    // The pack's own shows: those already running join the year before the game opens, the others when they are due.
    for (const [slot, x] of mine()) if (x.show.planId) { const dice = new Rng(`${play.saveSeed}:rivaltv:${slot}:${y}`); again(x, dice); air(slot, n, y, dice, x.week); }
    for (const s of plans) {
      const began = seasonYear(ctx, n, s), due = absWeek({ year: s.year, week: s.week }) - absWeek({ year: play.startYear, week: startWeek(ctx) }), running = due <= 0;
      if (s.networkId !== n.id || y !== (running ? play.startYear - 1 : began)) continue;
      // Mine stays with me until it is due; if I don't make it by then, somebody else does.
      if (!running && mine().length >= Math.ceil((r.slots[n.kind] ?? 0) * r.room)) continue;
      const dice = new Rng(`${play.saveSeed}:rivaltv:${s.id}:${y}`), slot = s.id;
      const studio = !s.studioId ? '' : due <= NOTICE || s.studioId !== play.studioId ? s.studioId : maker(ctx, play, s.genre, y, dice)?.id;
      if (studio === undefined) continue;
      const lead = s.cast[0], past = running ? Math.max(0, s.seasons === undefined ? play.startYear - 1 - began : s.seasons - 1) : 0;
      const quality = s.viewers && running ? clamp(c.viewers.par + Math.log(s.viewers / Math.max(0.01, viewersOf(ctx, { networkId: n.id }, 1, play.startYear) ?? s.viewers)) / c.viewers.perPoint, 20, 97)
        : clamp(dice.normal(r.quality.mean + (running ? r.survivor : 0), r.quality.sd), 20, 97);
      const show: RivalShow = { id: `rtv:${s.id}`, planId: s.id, title: s.title, genre: s.genre, minutes: s.minutes, networkId: n.id, studioId: studio, ...(lead?.personId ? { leadId: lead.personId } : lead ? { leadName: lead.name } : {}), past, seasons: [] };
      live.set(slot, { show, quality, week: s.week });
      out.push(show);
      air(slot, n, y, dice, s.week, running ? undefined : absWeek({ year: s.year, week: s.week }));
    }
    for (let i = 0; i < (r.slots[n.kind] ?? 0); i++) {
      const slot = `${n.id}:${i}`, dice = new Rng(`${play.saveSeed}:rivaltv:${slot}:${y}`);
      const x = live.get(slot);
      if (!x) {
        if (y < invents || mine().length >= (r.slots[n.kind] ?? 0)) continue;
        const show = newShow(ctx, play, n, y, `rtv:${slot}:${y}`, dice, used, [...[...live.values()].map((l) => l.show), ...ended.filter((e) => e.year >= y - 1).map((e) => e.show)]);
        if (!show) continue;
        live.set(slot, { show, quality: clamp(dice.normal(r.quality.mean, r.quality.sd), 20, 97), week: 0 });
        out.push(show);
      } else again(x, dice);
      air(slot, n, y, dice, new Rng(`${play.saveSeed}:rivaltv:${slot}`).int(2, 50));
    }
  }
  by.set(key, out);
  return out;
}

/** Whoever makes a new show: bigger studios more often, and in the genres they know. */
function maker(ctx: SimContext, play: Who, genre: string, y: number, dice: Rng): Studio | undefined {
  const studios = Object.values(ctx.db.studios).filter((s) => s.id !== play.studioId && s.founded <= y).sort((a, b) => a.id.localeCompare(b.id));
  return studios.length ? dice.weighted(studios, (s) => (ctx.cfg.tv.maxShows[s.tier] ?? 1) * Math.exp((s.genreSpecialties[genre] ?? 0) / 12)) : undefined;
}

function newShow(ctx: SimContext, play: Who, n: Network, y: number, id: string, dice: Rng, used: Map<string, number>, running: RivalShow[]): RivalShow | undefined {
  const genre = dice.weighted(Object.keys(ctx.db.genres).sort(), (g) => Math.exp((n.tastes[g] ?? 0) / 8));
  const studio = maker(ctx, play, genre, y, dice);
  if (!studio) return undefined;
  let title = showTitle(ctx, dice);
  // A title rests for some years before anyone uses it again.
  const words = ['tv_place', 'tv_thing', 'tv_name'].flatMap((k) => list(ctx.db, `titles.${k}`)).filter((w) => running.some((s) => s.networkId === n.id && s.title.includes(w)));
  // Nor, if it can be helped, one that sounds like another show on the same network.
  for (let i = 0; i < 60 && (y - (used.get(title) ?? -999) < 15 || (i < 30 && words.some((w) => title.includes(w)))); i++) title = showTitle(ctx, dice);
  used.set(title, y);
  const lead = leadFor(ctx, play, y, dice, new Set(running.map((s) => s.leadId)));
  return { id, title, genre, minutes: ctx.db.genres[genre]!.name === 'Comedy' || dice.chance(0.15) ? 30 : 60, networkId: n.id, studioId: studio.id, ...(lead ? { leadId: lead } : {}), seasons: [] };
}
/** A working face, not a film star. Nobody who arrives later can change who it was. */
function leadFor(ctx: SimContext, play: Who, y: number, dice: Rng, taken: Set<string | undefined>): string | undefined {
  const pool = Object.values(ctx.db.actors).filter((a: Actor) => !a.attachedTo && a.id !== play.player?.personId && a.debutYear <= y - 2 && !taken.has(a.id) && isWorking(ctx.cfg, a, y)).sort((a, b) => (a.id < b.id ? -1 : 1));
  for (let i = 0; i < 15 && pool.length; i++) { const a = dice.pick(pool); if ((personStatsAt(ctx.cfg, a, { year: y, week: 1 }, []).stats.draw ?? 40) <= ctx.cfg.tv.rivals.leadDraw) return a.id; }
  return undefined;
}

/** `seed`: play by the renewal rules your shows have (back nine, two seasons, goodbyes), on dice of their own. */
function playSeason(ctx: SimContext, n: Network, show: RivalShow, quality: number, y: number, week: number, dice: Rng, from?: number, seed?: string): RivalSeason {
  const c = ctx.cfg.tv, k = c.kinds[n.kind]!, first = from ?? absWeek({ year: y, week: k.may ? c.fall : week }), last = show.seasons.at(-1);
  const want = Math.exp((quality - c.viewers.par) * c.viewers.perPoint) * (1 + (n.tastes[show.genre] ?? 0) * c.viewers.taste) * Math.exp(dice.normal(0, c.viewers.slotSd));
  // A show that starts in midseason has until May.
  const number = (show.past ?? 0) + show.seasons.length + 1, closing = !!last?.goodbye, safe = !!last?.two;
  const usual = k.may ? clamp(absWeek({ year: y + 1, week: c.may }) - 1 - first, 4, k.order) : k.order;
  const own = seed === undefined ? undefined : new Rng(`${seed}:rivalrenew:${show.id}:${number}`), nine = c.backNine;
  const half = !!own && nine.enabled && k.may && number === 1 && usual > nine.first;
  let order = closing ? Math.min(usual, clamp(Math.round(k.order * c.farewell.share), c.farewell.min, c.farewell.max)) : half ? nine.first : usual;
  const need = c.renew.need - n.patience * c.renew.patience, taste = (n.tastes[show.genre] ?? 0) * 0.005;
  const wanted = (average: number, easier = 0) => 1 / (1 + Math.exp(-(average - need + easier + taste) * c.renew.steep));
  const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
  const weeks: number[] = [], levels: number[] = [];
  let level = last?.levels.at(-1) ?? (show.past ? want : 1), pulled = false;
  for (let w = first; levels.length < order; w++) {
    // Broadcast rests over the holidays, as yours does.
    if (k.may && w >= absWeek({ year: y, week: 51 }) && w < absWeek({ year: y + 1, week: 1 })) continue;
    level = clamp((level + (want - level) * c.viewers.settle) * Math.exp(dice.normal(0, c.viewers.weekSd)), 0.05, 5);
    weeks.push(w); levels.push(Math.round(level * 1000) / 1000);
    if (k.may && !closing && !safe && levels.length === c.pull.after && level < c.pull.below - n.patience * c.renew.patience && dice.chance(c.pull.chance)) { pulled = true; break; }
    if (half && levels.length === nine.after && own!.chance(wanted(mean(levels), nine.easier))) order = usual;
  }
  const average = mean(levels), end = weeks.at(-1)!, left = c.rivals.mostSeasons - show.seasons.length - 1;
  const liked = !pulled && (dice.chance(wanted(average)) || safe) && !closing && left > 0;
  const two = liked && !!own && c.twoSeasons.enabled && left > 1 && number >= c.twoSeasons.from && average - need >= c.twoSeasons.over && own.chance(c.twoSeasons.chance);
  // The makers always say yes to a last season. It comes on top of the most a show can run.
  const goodbye = !liked && !pulled && !closing && !!own && c.farewell.enabled && number >= c.farewell.seasons && own.chance(c.farewell.chance), renewed = liked || goodbye;
  return { n: number, quality, start: first, weeks, levels, average, verdict: pulled ? end : k.may ? absWeek({ year: y + 1, week: c.may }) : end + 8, renewed, ...(pulled ? { pulled: true as const } : {}),
    ...(half ? { full: usual, chose: nine.after } : {}), ...(two ? { two: true as const } : {}), ...(goodbye ? { goodbye: true as const } : {}), ...(closing ? { last: true as const } : {}) };
}

/** Rivals' shows people know about: whatever has premiered, and how it stands. Shows gone for some months are left out. */
export function rivalShows(ctx: SimContext, play: PlaySave): RivalShowView[] {
  if (!rivalTvOn(ctx)) return [];
  const now = absWeek(play.date);
  return allShows(ctx, play, play.date.year).flatMap((show): RivalShowView[] => {
    const season = show.seasons.filter((s) => s.start <= now).at(-1);
    if (!season) return [];
    const episodes = season.weeks.filter((w) => w <= now).length, settled = season.verdict <= now;
    const state = !settled ? 'running' : season.renewed ? 'renewed' : 'cancelled';
    if (state === 'cancelled' && now - season.verdict > 20) return [];
    const seen = season.levels.slice(0, episodes);
    return [{ show, season, onAir: episodes < season.levels.length || season.weeks.at(-1) === now, episodes, state, average: seen.reduce((a, b) => a + b, 0) / Math.max(1, seen.length) }];
  });
}

/** This week's most watched shows, yours among them. Networks that keep their figures aren't in it. */
export function ratingsChart(ctx: SimContext, play: PlaySave, most = 10): RatingRow[] {
  if (!rivalTvOn(ctx)) return [];
  const now = absWeek(play.date), y = play.date.year;
  const row = (r: Omit<RatingRow, 'viewers'>, level: number): RatingRow[] => { const viewers = viewersOf(ctx, r, level, y); return viewers === undefined ? [] : [{ ...r, viewers }]; };
  const theirs = rivalShows(ctx, play).flatMap(({ show, season }) => {
    const i = season.weeks.indexOf(now);
    return i < 0 ? [] : row({ id: show.id, title: show.title, networkId: show.networkId, studioId: show.studioId, mine: false, episode: i + 1, season: season.n, ...(i ? { change: season.levels[i]! / season.levels[i - 1]! - 1 } : {}) }, season.levels[i]!);
  });
  const mine = (play.tv?.shows ?? []).flatMap((s) => {
    const x = seasonOf(s), l = x?.level ?? [];
    return s.state !== 'air' || !l.length || (ctx.cfg.tv.kinds[ctx.db.networks[s.networkId]?.kind ?? '']?.may && play.date.week >= 51) ? []
      : row({ id: s.id, title: s.title, networkId: s.networkId, studioId: play.studioId, mine: true, episode: l.length, season: x!.n, ...(l.length > 1 ? { change: l.at(-1)! / l.at(-2)! - 1 } : {}) }, l.at(-1)!);
  });
  return [...theirs, ...mine].sort((a, b) => b.viewers - a.viewers || a.id.localeCompare(b.id)).slice(0, most);
}

/** The season's most watched shows by average, for the weeks when little is new: this season's, or the one just ended. */
export function seasonChart(ctx: SimContext, play: PlaySave, most = 10): RatingRow[] {
  if (!rivalTvOn(ctx)) return [];
  const now = absWeek(play.date), y = play.date.year, from = absWeek({ year: play.date.week >= ctx.cfg.tv.fall ? y : y - 1, week: ctx.cfg.tv.fall });
  const row = (r: Omit<RatingRow, 'viewers'>, level: number): RatingRow[] => { const viewers = viewersOf(ctx, r, level, y); return viewers === undefined ? [] : [{ ...r, viewers }]; };
  const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
  return [
    ...allShows(ctx, play, y).flatMap((s) => { const x = s.seasons.filter((q) => q.start <= now).at(-1), l = x ? x.levels.slice(0, x.weeks.filter((w) => w <= now).length) : []; return x && l.length && x.weeks[l.length - 1]! >= from ? row({ id: s.id, title: s.title, networkId: s.networkId, studioId: s.studioId, mine: false, episode: l.length, season: x.n }, mean(l)) : []; }),
    ...(play.tv?.shows ?? []).flatMap((s) => { const x = s.seasons.filter((q) => q.level.length).at(-1); return x && x.start >= from - 26 && x.start <= now ? row({ id: s.id, title: s.title, networkId: s.networkId, studioId: play.studioId, mine: true, episode: x.level.length, season: x.n }, mean(x.level)) : []; }),
  ].sort((a, b) => b.viewers - a.viewers || a.id.localeCompare(b.id)).slice(0, most);
}

export interface MayShow { title: string; studioId: string; mine: boolean; seasons: number; /** Coming back for a last short season, back for two, or ending as planned. */ note?: 'last' | 'two' | 'ended' }
export interface MayNetwork { network: Network; renewed: MayShow[]; cancelled: MayShow[]; fresh: MayShow[] }
/** What the broadcast networks decided in May of `year`. Empty until they have. */
export function mayDecisions(ctx: SimContext, play: PlaySave, year = play.date.year): MayNetwork[] {
  const may = absWeek({ year, week: ctx.cfg.tv.may }), fall = absWeek({ year, week: ctx.cfg.tv.fall });
  if (!rivalTvOn(ctx) || absWeek(play.date) < may) return [];
  const shows = allShows(ctx, play, year);
  return networksOn(ctx, year).filter((n) => ctx.cfg.tv.kinds[n.kind]?.may).map((network) => {
    const out: MayNetwork = { network, renewed: [], cancelled: [], fresh: [] };
    for (const s of shows) {
      if (s.networkId !== network.id) continue;
      const x = s.seasons.find((q) => q.verdict === may && !q.pulled), line = { title: s.title, studioId: s.studioId, mine: false };
      if (x) (x.renewed ? out.renewed : out.cancelled).push({ ...line, seasons: x.n, ...(x.goodbye ? { note: 'last' as const } : x.two ? { note: 'two' as const } : x.last ? { note: 'ended' as const } : {}) });
      else if (s.seasons[0]!.start >= fall - 5 && s.seasons[0]!.start <= fall + 14) out.fresh.push({ ...line, seasons: 0 });
    }
    for (const s of play.tv?.shows ?? []) {
      if (s.networkId !== network.id) continue;
      const x = mineIn(s, may, fall);
      if (x) out[x.to].unshift({ title: s.title, studioId: play.studioId, mine: true, seasons: x.seasons });
    }
    return out;
  });
}
function mineIn(s: Show, may: number, fall: number): { to: 'renewed' | 'cancelled' | 'fresh'; seasons: number } | undefined {
  const next = s.seasons.find((x) => x.start === fall && x.order > 0);
  if (next) return next.n === 1 ? { to: 'fresh', seasons: 0 } : { to: 'renewed', seasons: next.n - 1 };
  const last = seasonOf(s);
  return last && s.made > 0 && last.start < may && last.start > may - 52 && !last.pulled && (s.state === 'passed' || (s.state === 'over' && s.why === 'cancelled')) ? { to: 'cancelled', seasons: last.n } : undefined;
}

/** The week's television news about other people's shows. */
export function rivalTvNews(ctx: SimContext, play: PlaySave): { key: string; vars: Record<string, string> }[] {
  if (!rivalTvOn(ctx) || play.date.week !== ctx.cfg.tv.may) return [];
  const years = allShows(ctx, play, play.date.year), may = absWeek(play.date), name = (id: string) => ctx.db.networks[id]?.shortName ?? ctx.db.networks[id]?.name ?? '';
  const season = years.flatMap((s) => { const x = s.seasons.find((q) => q.verdict === may); const v = x && viewersOf(ctx, s, x.average, play.date.year); return x && v !== undefined ? [{ s, x, v }] : []; });
  const line = (key: string, q: (typeof season)[number] | undefined) => (q ? [{ key, vars: { show: q.s.title, network: name(q.s.networkId), studio: ctx.db.studios[q.s.studioId]?.name ?? name(q.s.networkId), seasons: String(q.x.n) } }] : []);
  const top = [...season].sort((a, b) => b.v - a.v)[0], gone = season.filter((q) => (!q.x.renewed || q.x.goodbye) && !q.x.pulled && !q.x.last && q.x.n > 1).sort((a, b) => b.x.n - a.x.n)[0];
  return [...line('tv_top', top), ...line('tv_gone', gone === top ? undefined : gone)];
}
/** Titles in use, so your own ideas don't share one. */
export const rivalTitles = (ctx: SimContext, play: PlaySave): Set<string> => new Set(rivalTvOn(ctx) ? allShows(ctx, play, play.date.year).filter((s) => s.seasons.at(-1)!.start > absWeek(play.date) - 520).map((s) => s.title) : []);

// ─── The pack's own shows (shows.json) ───────────────────────────────────────

/** Shows your studio is due to start: yours to make from ten months to four months before, then somebody else picks them up. */
export function ownShowIdeas(ctx: SimContext, play: PlaySave): TvShow[] {
  if (!tvOn(ctx)) return [];
  const now = absWeek(play.date), made = new Set((play.tv?.shows ?? []).map((s) => s.planId));
  return Object.values(ctx.db.shows).filter((s) => { const due = absWeek({ year: s.year, week: s.week }) - now; return s.studioId === play.studioId && !made.has(s.id) && due > NOTICE && due <= 44; })
    .sort((a, b) => a.year - b.year || a.week - b.week || a.id.localeCompare(b.id));
}

/** The shows your studio has on the air or on order when the game opens, the most watched first. Whatever is over your limit runs without you. */
export function inheritShows(ctx: SimContext, play: PlaySave): TvState | undefined {
  if (!rivalTvOn(ctx) || !Object.values(ctx.db.shows).some((s) => s.studioId === play.studioId)) return undefined;
  const now = absWeek(play.date), kind = (id: string) => ctx.cfg.tv.kinds[ctx.db.networks[id]!.kind]!;
  const worth = (s: RivalShow) => (viewersOf(ctx, s, 1, play.startYear) ?? 1) * s.seasons[0]!.average;
  const running = allShows(ctx, { ...play, tv: undefined } as Who, play.startYear).filter((s) => s.planId && s.studioId === play.studioId && s.seasons[0]!.start <= now + NOTICE && (s.seasons[0]!.verdict > now || s.seasons[0]!.renewed))
    .sort((a, b) => worth(b) - worth(a) || a.id.localeCompare(b.id)).slice(0, showCap(ctx, play));
  const taken = new Set(play.bookings.filter((b) => b.to > now).map((b) => b.personId));
  const shows = running.map((s, i): Show => {
    const x = s.seasons[0]!, level = x.levels.slice(0, x.weeks.filter((w) => w < now).length), order = kind(s.networkId).order, over = level.length >= x.levels.length, made = (s.past ?? 0) * order + level.length;
    const regulars = ctx.db.shows[s.planId!]!.cast.flatMap((c) => (c.personId && ctx.db.actors[c.personId] && !taken.has(c.personId) && isWorking(ctx.cfg, ctx.db.actors[c.personId]!, play.date.year) ? [c.personId] : [])).slice(0, ctx.cfg.tv.regulars);
    for (const id of regulars) taken.add(id);
    // Started with thirteen: if its network hasn't chosen yet, that is still to come.
    const open = x.full !== undefined && level.length < x.chose!;
    const runs = over ? ('waiting' as const) : level.length ? ('air' as const) : ('ordered' as const);
    return {
      id: `tv${i + 1}`, planId: s.planId!, title: s.title, genre: s.genre, minutes: s.minutes, premise: ctx.db.shows[s.planId!]!.premise, networkId: s.networkId, regulars, scale: 1, state: runs,
      ...(over ? { answer: Math.max(now + 4, x.verdict) } : {}),
      // What came before the game was paid for, sold and banked before the game.
      seasons: [{ n: x.n, order: open ? ctx.cfg.tv.backNine.first : x.pulled ? order : x.levels.length, ...(x.full === undefined ? {} : { full: x.full, ...(open ? {} : { settled: true as const }) }), start: x.start, quality: x.quality, level, cost: 0, income: 0 }], price: 1, sold: made, made,
    };
  });
  return shows.length ? { shows, next: shows.length + 1, flows: [], known: [] } : undefined;
}
