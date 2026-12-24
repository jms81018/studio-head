/** Announcing people's records: headlines when one falls or is close, and the notes on opening weekend. Information only. */
import type { PeopleRecord } from '../model/entities';
import type { FilmCredit, FilmRecord, GameDate } from '../model/world';
import { Rng } from '../rng/rng';
import type { SaveWorld } from '../save/save';
import { feeScaleOf, type PartRole } from '../sim/parts';
import type { SimContext } from '../sim/quality';
import { actorFee, directorFee } from '../sim/salary';
import { producersOf, peopleLedger, type PeopleLedger, type RecordGroup } from '../world/peopleRecords';
import { weekendGrosses } from './paper';
import { absWeek, fromAbsWeek } from '../ai/bots';
import type { Game } from './week';
import type { PlaySave } from './state';
import { anyName, YOU } from './player';
import { freshHeadline, moneyText } from './text';

/** What a rival paid its people: the going rate when they were booked, the same rates the player is quoted. */
export function withFees(ctx: SimContext, credits: FilmCredit[], booked: number): FilmCredit[] {
  const date = fromAbsWeek(booked);
  const roles = credits.filter((c) => c.role !== 'director').map((c) => c.role as PartRole);
  return credits.map((c) => {
    if (c.role === 'director') { const d = ctx.db.directors[c.personId]; return d ? { ...c, fee: directorFee(ctx, d, date) } : c; }
    const a = ctx.db.actors[c.personId];
    return a ? { ...c, fee: actorFee(ctx, a, c.role as PartRole, date, feeScaleOf(ctx, a, c.role as PartRole, roles, date)) } : c;
  });
}

const nameOf = (ctx: SimContext, id: string, play?: PlaySave): string => anyName(ctx.db, play?.player, id);

export const isMoneyRecord = (d: PeopleRecord) => d.measure !== 'films_year' && d.measure !== 'streak';
export const recordValueText = (d: PeopleRecord, v: number) => (isMoneyRecord(d) ? moneyText(v) : d.measure === 'streak' ? `${v} in a row` : `${v} film${v === 1 ? '' : 's'}`);

/** "women's career box office record", "directors' weekend record", "studio hit streak record". */
export function recordPhrase(d: PeopleRecord, group: RecordGroup): string {
  const who = d.holder === 'studio' ? 'studio' : d.holder === 'producer' ? "producers'" : group === 'all' ? `${d.holder}s'`
    : `${group === 'female' ? "women's" : "men's"}${d.holder === 'director' ? ' directing' : ''}`;
  return `${who} ${d.short}`;
}

/** Who a film counts for under one record. */
const countsFor = (ctx: SimContext, play: PlaySave, d: PeopleRecord, f: Pick<FilmRecord, 'id' | 'source' | 'studioId' | 'credits'>): string[] => d.holder === 'studio' ? [f.studioId]
  : d.holder === 'producer' ? producersOf(ctx.db, f, play.player?.personId ?? YOU)
  : [...new Set(f.credits.filter((c) => (d.holder === 'director' ? c.role === 'director' : c.role !== 'director' && d.roles.includes(c.role))).map((c) => c.personId))];

/** Everyone's combined weekend under each weekend record, from every film in theaters. */
function weekendSums(ctx: SimContext, game: Game, date: GameDate, defs: PeopleRecord[]) {
  const byId = new Map(game.world.films.slice(-400).map((f) => [f.id, f as FilmRecord]));
  const rows = weekendGrosses(ctx, game, date).flatMap((r) => { const film = byId.get(r.filmId); return film ? [{ ...r, film }] : []; });
  return defs.filter((d) => d.measure === 'weekend').map((def) => {
    const sums = new Map<string, { value: number; films: string[] }>();
    for (const r of rows) for (const id of countsFor(ctx, game.play, def, r.film)) {
      const s = sums.get(id) ?? sums.set(id, { value: 0, films: [] }).get(id)!;
      s.value += r.weekend; s.films.push(r.filmId);
    }
    return { def, sums };
  });
}

/** The week's headlines about people's records, two at most. Stores combined weekends that beat a record in `play`. */
export function peopleRecordNews(ctx: SimContext, game: Game, before: SaveWorld, used: Set<string>): { text: string; refs: string[] }[] {
  const { play, world } = game;
  const now = absWeek(play.date);
  const old = peopleLedger(ctx, before, play, fromAbsWeek(now - 1));
  if (!old.defs.length) return [];
  for (const { def, sums } of weekendSums(ctx, game, play.date, old.defs)) {
    for (const [id, s] of sums) {
      if (s.films.length < 2) continue; // One film's weekend is its opening, and the book has that.
      const sex = (ctx.db.actors[id] ?? ctx.db.directors[id])?.gender;
      const marks = [old.standing(def.id), ...(sex === 'female' || sex === 'male' ? [old.standing(def.id, sex)] : [])];
      if (marks.some((m) => m && s.value > m.value)) (play.bigWeekends = [...(play.bigWeekends ?? []), { record: def.id, id, week: now, value: s.value, films: s.films }]);
    }
  }
  const led = peopleLedger(ctx, world, play);
  const kinds = { taken: 0, raised: 1, near: 2 };
  const defOf = new Map(led.defs.map((d) => [d.id, d]));
  const events = led.events.filter((e) => e.week === now)
    .filter((e, _, all) => e.group === 'all' || !all.some((o) => o.group === 'all' && o.id === e.id && o.record === e.record))
    // Nobody outside the trade counts the men's list separately, and totals only make news when they change hands.
    .filter((e) => { const d = defOf.get(e.record)!; return e.group !== 'male' && (e.kind !== 'raised' || d.measure === 'weekend' || d.measure === 'fee'); })
    .sort((a, b) => kinds[a.kind] - kinds[b.kind] || Number(b.group === 'all') - Number(a.group === 'all') || defOf.get(a.record)!.order - defOf.get(b.record)!.order);
  const rng = new Rng(`${play.saveSeed}:records:${now}`);
  const films = new Map(world.films.slice(-400).map((f) => [f.id, f.title]));
  const seen = new Set<string>();
  const out: { text: string; refs: string[] }[] = [];
  for (const e of events) {
    if (out.length === 2) break;
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    const d = defOf.get(e.record)!;
    const key = e.kind === 'near' ? 'people_record_near' : e.kind === 'raised' ? 'people_record_raised' : d.measure === 'fee' || d.measure === 'fee_year' ? 'people_record_pay' : 'people_record';
    const years = e.old ? Math.floor((now - e.old.from) / 52) : 0;
    out.push({
      text: freshHeadline(ctx.db, rng, key, {
        who: nameOf(ctx, e.id, play), record: recordPhrase(d, e.group), value: recordValueText(d, e.value), old: e.old ? nameOf(ctx, e.old.id, play) : '',
        oldValue: e.old ? recordValueText(d, e.old.value) : '', years: years >= 2 ? years : '', gap: e.old ? moneyText(e.old.value - e.value) : '',
        film: (e.filmId && films.get(e.filmId)) || '',
      }, used),
      refs: [...(e.filmId ? [e.filmId] : []), e.id],
    });
  }
  return out;
}

export interface PeopleNote { tone: 'good' | 'plain'; who: string; id: string; text: string }

/** For the fallout: records this film's opening gave its people and studio, then the ones within reach. */
export function peopleNotes(ctx: SimContext, game: Game, film: FilmRecord): PeopleNote[] {
  const { play, world } = game;
  const at = absWeek({ year: film.year, week: film.week });
  const led = peopleLedger(ctx, world, play);
  const out: PeopleNote[] = [];
  const mine = new Set([film.studioId, ...producersOf(ctx.db, film, play.player?.personId ?? YOU), ...film.credits.map((c) => c.personId)]);
  const defOf = new Map(led.defs.map((d) => [d.id, d]));
  const done = new Set<string>();
  for (const e of led.events) {
    if (e.week !== at || e.kind === 'near' || !mine.has(e.id) || (e.group !== 'all' && done.has(`${e.record}|${e.id}`))) continue;
    const d = defOf.get(e.record)!;
    if (d.measure === 'career' || d.measure === 'year' || d.measure === 'streak') continue; // Those come from films whose runs just ended.
    done.add(`${e.record}|${e.id}`);
    out.push({ tone: 'good', id: e.id, who: nameOf(ctx, e.id, play), text: `${e.kind === 'taken' ? 'takes' : 'raises their own'} ${e.kind === 'taken' ? 'the ' : ''}${recordPhrase(d, e.group)}: ${recordValueText(d, e.value)}${e.kind === 'taken' && e.old ? `, past ${nameOf(ctx, e.old.id, play)} (${recordValueText(d, e.old.value)})` : ''}` });
  }
  if (absWeek(play.date) === at) out.push(...nearMisses(ctx, game, led, film));
  return out;
}

function nearMisses(ctx: SimContext, game: Game, led: PeopleLedger, film: FilmRecord): PeopleNote[] {
  const totals = new Map(weekendGrosses(ctx, game, game.play.date).map((r) => [r.filmId, r]));
  const showing = game.world.films.slice(-400).filter((f) => totals.has(f.id)) as FilmRecord[];
  const sums = new Map(weekendSums(ctx, game, game.play.date, led.defs).map((x) => [x.def.id, x.sums]));
  const out: (PeopleNote & { share: number })[] = [];
  for (const d of led.defs) {
    if (d.measure === 'fee' || d.measure === 'fee_year') continue;
    for (const id of countsFor(ctx, game.play, d, film)) {
      const soFar = () => showing.filter((f) => countsFor(ctx, game.play, d, f).includes(id)).reduce((s, f) => s + totals.get(f.id)!.total, 0);
      const value = d.measure === 'weekend' ? sums.get(d.id)?.get(id)?.value ?? 0 : d.measure === 'career' ? led.mark(d.id, id) + soFar()
        : d.measure === 'year' ? led.current(d.id, id, film.year) + soFar() : d.measure === 'streak' ? led.current(d.id, id) : led.current(d.id, id, film.year);
      const sex = (ctx.db.actors[id] ?? ctx.db.directors[id])?.gender;
      for (const group of ['all', ...(sex === 'female' ? ['female'] : [])] as RecordGroup[]) {
        const top = led.standing(d.id, group);
        if (!top || top.id === id || value >= top.value) continue;
        if (isMoneyRecord(d) ? value < top.value * d.nearShare : top.value < 4 || value < top.value - 1) continue;
        const gap = isMoneyRecord(d) ? moneyText(top.value - value) : d.measure === 'streak' ? 'one hit' : 'one film';
        out.push({ tone: 'plain', id, who: nameOf(ctx, id, game.play), text: `${gap} short of the ${recordPhrase(d, group)} (${nameOf(ctx, top.id, game.play)}, ${recordValueText(d, top.value)})`, share: value / top.value });
        break;
      }
    }
  }
  return out.sort((a, b) => b.share - a.share).slice(0, 3).map(({ share: _, ...n }) => n);
}

/** Who is closing in on a career record, for the gossip column. */
export const recordWatch = (ctx: SimContext, world: SaveWorld, play: PlaySave, limit = 3) =>
  peopleLedger(ctx, world, play).watch(limit).map((w) => ({
    id: w.id, holderId: w.holder.id, text: `needs ${moneyText(w.holder.value - w.value)} more to take the ${recordPhrase(w.def, 'all')} from`,
  }));
