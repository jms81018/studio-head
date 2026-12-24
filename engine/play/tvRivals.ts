/**
 * Everyone else's television, step T3 (docs/proposals/television.md): rivals' shows, the ratings chart and May.
 * Worked out from the save's seed whenever it is asked for, so nothing is stored. Information only: it books nobody, moves no
 * money and never touches a film or one of your shows.
 */
import { absWeek } from '../ai/bots';
import type { Actor, Network, Studio } from '../model/entities';
import { list } from '../model/pack';
import { Rng } from '../rng/rng';
import { isWorking, personStatsAt } from '../sim/aging';
import type { SimContext } from '../sim/quality';
import { clamp } from '../sim/util';
import type { PlaySave } from './state';
import { networksOn, seasonOf, showTitle, tvOn, viewersOf, type Show } from './tv';

export interface RivalSeason { n: number; start: number; /** Weeks in which an episode airs. */ weeks: number[]; levels: number[]; average: number; /** When its future is settled, and how. */ verdict: number; renewed: boolean; pulled?: true }
export interface RivalShow { id: string; title: string; genre: string; minutes: 30 | 60; networkId: string; studioId: string; leadId?: string; seasons: RivalSeason[] }
/** A rival's show as the town knows it this week. */
export interface RivalShowView { show: RivalShow; season: RivalSeason; onAir: boolean; episodes: number; /** Its fate, once settled. */ state: 'running' | 'renewed' | 'cancelled'; average: number }
export interface RatingRow { id: string; title: string; networkId: string; studioId: string; mine: boolean; viewers: number; /** Against last week, as a share; undefined for a premiere. */ change?: number; episode: number; season: number }

export const rivalTvOn = (ctx: SimContext) => tvOn(ctx) && ctx.cfg.tv.rivals.enabled;

const cache = new WeakMap<SimContext['db']['networks'], Map<string, RivalShow[]>>();
type Who = Pick<PlaySave, 'saveSeed' | 'studioId' | 'startYear' | 'player'>;

/** Every rival show from some years before the game began through season year `to`. What came before never changes as `to` grows. */
function allShows(ctx: SimContext, play: Who, to: number): RivalShow[] {
  const key = `${play.saveSeed}|${play.studioId}|${play.startYear}|${to}`;
  const by = cache.get(ctx.db.networks) ?? cache.set(ctx.db.networks, new Map()).get(ctx.db.networks)!;
  const hit = by.get(key);
  if (hit) return hit;
  if (by.size > 12) by.clear();
  const c = ctx.cfg.tv, r = c.rivals, out: RivalShow[] = [], live = new Map<string, { show: RivalShow; quality: number }>(), used = new Map<string, number>(), ended: { show: RivalShow; year: number }[] = [];
  for (let y = play.startYear - r.historyYears; y <= to; y++) for (const n of Object.values(ctx.db.networks).sort((a, b) => a.id.localeCompare(b.id))) {
    for (let i = 0; i < (r.slots[n.kind] ?? 0); i++) {
      const slot = `${n.id}:${i}`;
      if (n.from > y || (n.to ?? 9999) < y) { live.delete(slot); continue; }
      const dice = new Rng(`${play.saveSeed}:rivaltv:${slot}:${y}`);
      let x = live.get(slot);
      if (!x) {
        const show = newShow(ctx, play, n, y, `rtv:${slot}:${y}`, dice, used, [...[...live.values()].map((l) => l.show), ...ended.filter((e) => e.year >= y - 1).map((e) => e.show)]);
        if (!show) continue;
        live.set(slot, x = { show, quality: clamp(dice.normal(r.quality.mean, r.quality.sd), 20, 97) });
        out.push(show);
      } else x.quality = clamp(x.quality + dice.normal(0, c.quality.seasonSd) - (x.show.seasons.length >= c.quality.tiresAfter ? c.quality.tires : 0), 5, 98);
      const season = playSeason(ctx, n, x.show, x.quality, y, new Rng(`${play.saveSeed}:rivaltv:${slot}`).int(2, 50), dice);
      x.show.seasons.push(season);
      if (!season.renewed) { live.delete(slot); ended.push({ show: x.show, year: y }); }
    }
  }
  by.set(key, out);
  return out;
}

function newShow(ctx: SimContext, play: Who, n: Network, y: number, id: string, dice: Rng, used: Map<string, number>, running: RivalShow[]): RivalShow | undefined {
  const studios = Object.values(ctx.db.studios).filter((s) => s.id !== play.studioId && s.founded <= y).sort((a, b) => a.id.localeCompare(b.id));
  if (!studios.length) return undefined;
  const genre = dice.weighted(Object.keys(ctx.db.genres).sort(), (g) => Math.exp((n.tastes[g] ?? 0) / 8));
  const studio = dice.weighted(studios, (s: Studio) => (ctx.cfg.tv.maxShows[s.tier] ?? 1) * Math.exp((s.genreSpecialties[genre] ?? 0) / 12));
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

function playSeason(ctx: SimContext, n: Network, show: RivalShow, quality: number, y: number, week: number, dice: Rng): RivalSeason {
  const c = ctx.cfg.tv, k = c.kinds[n.kind]!, first = absWeek({ year: y, week: k.may ? c.fall : week }), last = show.seasons.at(-1);
  const want = Math.exp((quality - c.viewers.par) * c.viewers.perPoint) * (1 + (n.tastes[show.genre] ?? 0) * c.viewers.taste) * Math.exp(dice.normal(0, c.viewers.slotSd));
  const weeks: number[] = [], levels: number[] = [];
  let level = last?.levels.at(-1) ?? 1, pulled = false;
  for (let w = first; levels.length < k.order; w++) {
    // Broadcast rests over the holidays, as yours does.
    if (k.may && w >= absWeek({ year: y, week: 51 }) && w < absWeek({ year: y + 1, week: 1 })) continue;
    level = clamp((level + (want - level) * c.viewers.settle) * Math.exp(dice.normal(0, c.viewers.weekSd)), 0.05, 5);
    weeks.push(w); levels.push(Math.round(level * 1000) / 1000);
    if (k.may && levels.length === c.pull.after && level < c.pull.below - n.patience * c.renew.patience && dice.chance(c.pull.chance)) { pulled = true; break; }
  }
  const average = levels.reduce((a, b) => a + b, 0) / levels.length, end = weeks.at(-1)!;
  const p = 1 / (1 + Math.exp(-(average - (c.renew.need - n.patience * c.renew.patience) + (n.tastes[show.genre] ?? 0) * 0.005) * c.renew.steep));
  const renewed = !pulled && dice.chance(p) && show.seasons.length + 1 < c.rivals.mostSeasons;
  return { n: show.seasons.length + 1, start: first, weeks, levels, average, verdict: pulled ? end : k.may ? absWeek({ year: y + 1, week: c.may }) : end + 8, renewed, ...(pulled ? { pulled: true as const } : {}) };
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

export interface MayShow { title: string; studioId: string; mine: boolean; seasons: number }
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
      if (x) (x.renewed ? out.renewed : out.cancelled).push({ ...line, seasons: x.n });
      else if (s.seasons[0]!.start === fall) out.fresh.push({ ...line, seasons: 0 });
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
  const line = (key: string, q: (typeof season)[number] | undefined) => (q ? [{ key, vars: { show: q.s.title, network: name(q.s.networkId), studio: ctx.db.studios[q.s.studioId]?.name ?? '', seasons: String(q.x.n) } }] : []);
  const top = [...season].sort((a, b) => b.v - a.v)[0], gone = season.filter((q) => !q.x.renewed && !q.x.pulled && q.x.n > 1).sort((a, b) => b.x.n - a.x.n)[0];
  return [...line('tv_top', top), ...line('tv_gone', gone === top ? undefined : gone)];
}
/** Titles in use, so your own ideas don't share one. */
export const rivalTitles = (ctx: SimContext, play: PlaySave): Set<string> => new Set(rivalTvOn(ctx) ? allShows(ctx, play, play.date.year).filter((s) => s.seasons.at(-1)!.start > absWeek(play.date) - 520).map((s) => s.title) : []);
