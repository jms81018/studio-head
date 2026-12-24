/**
 * Opening weekend told in four stages: Friday's estimate and the exit polls, the reviews, the weekend against the
 * rival, and the fallout. Pure reads of a result that already exists; nothing here changes the game.
 */
import { peopleNotes, type PeopleNote } from './peopleNews';
import type { FilmRecord } from '../model/world';
import { absWeek } from '../ai/bots';
import { personStatsAt } from '../sim/aging';
import { goalMet, typicalOpenings } from '../sim/board';
import type { SimContext } from '../sim/quality';
import { clamp } from '../sim/util';
import { Rng } from '../rng/rng';
import { actorFee } from '../sim/salary';
import type { StoryReport } from './storyplay';
import { openingOutlook, type Outlook } from './outlook';
import { historyFilms, recordValue, type RecordKind } from '../world/records';
import { playContext } from './desk';
import { crowdReaction, feudRecord, rivalFor, trackingFor, weekendChart, type Feud, type MainEvent, type Tracking } from './paper';
import type { PlaySave } from './state';
import { freshHeadline, moneyText } from './text';
import type { Game } from './week';

export interface FridayNight {
  /** Friday's take, and the weekend it points to. */
  friday: number;
  projected: number;
}

export interface RecordNote {
  /** 'broken' = a record fell; 'near' = the best mark it fell short of. */
  scope: 'all time' | 'genre' | 'studio';
  kind: RecordKind;
  value: number;
  old: { title: string; year: number; value: number; studioId: string };
}

/** What the film did for its director: these reviews beside the films they made before. */
export interface DirectorNote { personId: string; critic: number; films: number; average: number; place: number }

/** How the chairman takes the projected return (cost back = 1). */
const moodOf = (roi: number) => (roi >= 2.5 ? 'smash' : roi >= 1.5 ? 'hit' : roi >= 1 ? 'fine' : roi >= 0.75 ? 'loss' : 'disaster');

export interface BoardNote { goal: string; text: string; tone: 'good' | 'bad' | 'plain' }

export interface OpeningStory {
  tracking: Tracking;
  rival?: MainEvent['rival'];
  feud?: Feud;
  /** 0 to 100: the opening against tracking. */
  crowd: number;
  ours: FridayNight;
  theirs?: FridayNight;
  /** Exit-poll grade, A+ to F, and what people said in the lobby. */
  exitGrade: string;
  exitLine: string;
  /** Place on the weekend chart (null if off it). */
  rank: number | null;
  stars: { personId: string; stat: string; from: number; to: number; reason: string; /** An actor's asking price for a lead, before and after. */ fee?: { from: number; to: number } }[];
  /** The money as it looks on opening night, and what the chairman makes of it. */
  outlook?: Outlook;
  chairman: string;
  /** How the story went down. */
  told?: StoryReport;
  director?: DirectorNote;
  records: RecordNote[];
  /** Records this film gave its people and the studio that week, and the ones they are now close to. */
  people: PeopleNote[];
  /** This year's goals this film speaks to. Empty when the goals have moved on (a replay years later). */
  board: BoardNote[];
  confidence?: number;
  /** Rumors about this weekend's films that the opening settled. */
  gossip: { what: string; sourceId: string; called: boolean }[];
  /** What the trades printed about it that week. */
  headlines: string[];
}

const GRADES: [number, string][] = [[88, 'A+'], [82, 'A'], [76, 'A-'], [70, 'B+'], [64, 'B'], [58, 'B-'], [52, 'C+'], [46, 'C'], [40, 'C-'], [30, 'D']];
export const exitGrade = (audience: number) => GRADES.find(([at]) => audience >= at)?.[1] ?? 'F';

/** Friday is a share of the weekend, give or take: the projection is what the usual share would make of it. */
function fridayNight(ctx: SimContext, opening: number, seed: string): FridayNight {
  const { fridayShare, fridayFog } = ctx.cfg.pipeline;
  const share = clamp(fridayShare * Math.exp(new Rng(seed).normal(0, fridayFog)), 0.05, 0.9);
  const friday = Math.round(opening * share);
  return { friday, projected: Math.round(friday / fridayShare) };
}

/** Marks this film beat that week: all time first, then its genre, then the studio's own. One note per kind. */
export function recordsBroken(films: readonly FilmRecord[], film: FilmRecord): RecordNote[] {
  const at = absWeek({ year: film.year, week: film.week });
  const before = films.filter((f) => f.id !== film.id && absWeek({ year: f.year, week: f.week }) < at);
  const out: RecordNote[] = [];
  for (const kind of ['opening', 'critic', 'audience'] as const) {
    const value = recordValue(film, kind);
    for (const [scope, fits] of [
      ['all time', () => true], ['genre', (f: FilmRecord) => f.genre === film.genre], ['studio', (f: FilmRecord) => f.studioId === film.studioId],
    ] as const) {
      let old: FilmRecord | undefined;
      for (const f of before) if (fits(f) && (!old || recordValue(f, kind) > recordValue(old, kind))) old = f;
      if (!old || recordValue(old, kind) <= 0 || value <= recordValue(old, kind)) continue;
      out.push({ scope, kind, value, old: { title: old.title, year: old.year, value: recordValue(old, kind), studioId: old.studioId } });
      break;
    }
  }
  return out;
}

export function openingStory(base: SimContext, game: Game, productionId: string): OpeningStory | undefined {
  const { play, world } = game;
  const p = play.slate.find((x) => x.id === productionId);
  const r = p?.result;
  if (!p || !r) return undefined;
  const ctx = playContext(base, play);
  // Tracking and draw as they stood before release: leave out the changes this film itself caused.
  const own = new Set(r.statChanges.map((c) => JSON.stringify(c)));
  const beforePlay: PlaySave = { ...play, statChanges: play.statChanges.filter((c) => !own.has(JSON.stringify(c))) };
  const before = playContext(base, beforePlay);
  const tracking = trackingFor(before, beforePlay, p);
  const opening = r.boxOffice.openingWeekend;
  const rival = rivalFor(ctx, play, p);
  const now = absWeek(p.release);

  const stars = new Map<string, OpeningStory['stars'][number]>();
  for (const c of r.statChanges) {
    const person = ctx.db.actors[c.personId] ?? ctx.db.directors[c.personId];
    if (!person) continue;
    const key = `${c.personId}|${c.stat}`;
    const from = stars.get(key)?.from ?? Math.round((personStatsAt(ctx.cfg, person, p.release, before.statChanges).stats as Record<string, number>)[c.stat] ?? 0);
    stars.set(key, { personId: c.personId, stat: c.stat, from, to: Math.round(clamp((stars.get(key)?.to ?? from) + c.delta, 1, 100)), reason: c.reason });
  }
  for (const s of stars.values()) {
    const a = s.stat === 'draw' && s.from !== s.to ? ctx.db.actors[s.personId] : undefined;
    if (a) s.fee = { from: actorFee(before, a, 'lead', p.release), to: actorFee(ctx, a, 'lead', p.release) };
  }
  const outlook = openingOutlook(before, beforePlay, p);
  const helm = ctx.db.directors[p.directorId];
  const history = historyFilms(ctx.db, world, play.startYear);
  const earlier = history.filter((f) => f.id !== r.record.id && absWeek({ year: f.year, week: f.week }) < now && f.credits.some((c) => c.role === 'director' && c.personId === p.directorId));

  const board: BoardNote[] = [];
  const b = play.board;
  if (b && b.year === p.release.year) {
    const typical = typicalOpenings(world.films.filter((f) => f.year === b.year && absWeek({ year: f.year, week: f.week }) <= now), play.studioId);
    const nth = play.slate.filter((x) => x.result && x.release.year === b.year && absWeek(x.release) <= now && !play.films.some((f) => f.id === x.id)).length
      + play.films.filter((f) => f.release.year === b.year && absWeek(f.release) <= now).length;
    const outcome = { profit: 0, releases: nth, cashLow: 0, rivalBest: typical, films: [{ genre: r.record.genre, profit: 0, domestic: 0, opening, critic: r.criticScore }] };
    for (const g of b.goals.length ? b.goals : b.proposed) {
      const met = goalMet(g, outcome);
      const note = (text: string, tone: BoardNote['tone']) => board.push({ goal: g.text, text, tone });
      if (g.kind === 'rival') {
        const them = typical[g.rival ?? ''];
        if (them) note(`${moneyText(opening)} against their typical ${moneyText(them)}`, met ? 'good' : 'bad');
      } else if (g.kind === 'slate') note(`Release ${nth} of ${g.target}`, met ? 'good' : 'plain');
      else if (g.kind === 'prestige') note(`Reviews of ${r.criticScore}, ${g.target} wanted`, met ? 'good' : 'bad');
      else if (g.kind === 'hit' || (g.kind === 'genre_hit' && g.genres.includes(r.record.genre))) {
        note(`This opening is ${Math.round((100 * opening) / Math.max(1, g.target))}% of the ${moneyText(g.target)} wanted`, 'plain');
      }
    }
  }

  const ids = new Set([p.id, r.record.id, ...(rival ? [rival.film.id] : [])]);
  const mood = r.audienceScore >= 70 ? 'good' : r.audienceScore >= 50 ? 'mixed' : 'bad';
  const lead = ctx.db.actors[p.cast[0]?.personId ?? ''];
  return {
    tracking, ...(rival ? { rival } : {}), crowd: crowdReaction(ctx, opening, tracking.opening),
    ...(rival && rival.film.studioId !== play.studioId ? { feud: feudRecord(ctx, game, play.studioId, rival.film.studioId) } : {}),
    ours: fridayNight(ctx, opening, `${play.saveSeed}:friday:${p.id}`),
    ...(rival ? { theirs: fridayNight(ctx, rival.film.opening, `${play.saveSeed}:friday:${rival.film.id}`) } : {}),
    exitGrade: exitGrade(r.audienceScore),
    exitLine: freshHeadline(ctx.db, new Rng(`${play.saveSeed}:exit:${p.id}`), `exit_poll_${mood}`, {
      title: r.title, star: lead ? lead.name.billing ?? `${lead.name.first} ${lead.name.last}` : 'the lead',
    }, new Set()),
    ...(outlook ? { outlook } : {}), ...(p.told ? { told: p.told } : {}),
    chairman: freshHeadline(ctx.db, new Rng(`${play.saveSeed}:chairman:${p.id}`), `chairman_${moodOf(1 + (outlook?.profit.mid ?? 0) / Math.max(1, outlook?.cost ?? 1))}`, {
      title: r.title, amount: moneyText(Math.abs(outlook?.profit.mid ?? 0)), cost: moneyText(outlook?.cost ?? 0), director: helm ? helm.name.billing ?? `${helm.name.first} ${helm.name.last}` : 'the director',
      star: lead ? lead.name.billing ?? `${lead.name.first} ${lead.name.last}` : 'the lead',
    }, new Set()),
    ...(helm ? { director: { personId: helm.id, critic: r.criticScore, films: earlier.length, average: earlier.length ? Math.round(earlier.reduce((t, f) => t + f.criticScore, 0) / earlier.length) : 0, place: 1 + earlier.filter((f) => f.criticScore > r.criticScore).length } } : {}),
    rank: weekendChart(ctx, game, p.release).find((x) => x.productionId === p.id)?.rank ?? null,
    stars: [...stars.values()].filter((s) => s.to !== s.from).sort((x, y) => Math.abs(y.to - y.from) - Math.abs(x.to - x.from)),
    records: recordsBroken(history, r.record),
    people: peopleNotes(ctx, game, r.record),
    board, ...(b && board.length ? { confidence: b.confidence } : {}),
    gossip: (play.gossip?.rumors ?? []).filter((x) => x.settled && x.settledWeek === now && ids.has(x.subject))
      .map((x) => ({ what: x.what, sourceId: x.sourceId, called: x.settled === 'called' })),
    headlines: world.chronicle.weekly.filter((e) => e.kind === 'headline' && absWeek(e.date) === now && e.refs?.some((id) => id === p.id || id === r.record.id)).map((e) => e.text),
  };
}
