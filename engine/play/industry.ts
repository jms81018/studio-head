/**
 * The other studios as the trades see them, for the Industry page. Pure reads of the history book, this year's
 * releases and who is booked where. A film still in theaters counts only what it has taken so far, and rivals'
 * costs and cash stay out of it: those are their secrets until rival studios run themselves (version 2).
 */
import type { FilmRecord } from '../model/world';
import type { Studio } from '../model/entities';
import { absWeek, fromAbsWeek } from '../ai/bots';
import { weeklyRun } from '../sim/boxoffice';
import type { SimContext } from '../sim/quality';
import { historyFilms } from '../world/records';
import { rivalSlate } from './desk';
import type { Booking } from './state';
import type { Game } from './week';

const curves = new WeakMap<FilmRecord, number[]>();

export interface FilmToDate { film: FilmRecord; domestic: number; worldwide: number; running: boolean }

/** What a film has taken by now; its international money comes in step with its domestic run. */
export function filmToDate(ctx: SimContext, game: Game, film: FilmRecord): FilmToDate {
  const total = film.domestic + film.international;
  const weeks = absWeek(game.play.date) - absWeek({ year: film.year, week: film.week }) + 1;
  if (weeks > 60) return { film, domestic: film.domestic, worldwide: total, running: false };
  let run = game.play.slate.find((p) => p.result?.record.id === film.id)?.result?.boxOffice.weekly ?? curves.get(film);
  if (!run) curves.set(film, (run = weeklyRun(ctx, film.opening, film.domestic)));
  if (weeks >= run.length) return { film, domestic: film.domestic, worldwide: total, running: false };
  const domestic = Math.min(film.domestic, run.slice(0, Math.max(0, weeks)).reduce((t, w) => t + w, 0));
  return { film, domestic: Math.round(domestic), worldwide: Math.round(film.domestic > 0 ? total * domestic / film.domestic : 0), running: true };
}

export interface IndustryRow {
  studio: Studio;
  releases: number;
  /** Domestic money so far from the year's films. */
  gross: number;
  /** Share of all studios' domestic money that year, 0 to 1. */
  share: number;
  rank: number;
  /** Place the year before (null if they released nothing). */
  lastRank: number | null;
  critics: number | null;
  best?: FilmToDate;
}

const isOut = (game: Game, f: FilmRecord) => absWeek({ year: f.year, week: f.week }) <= absWeek(game.play.date);

function yearTable(ctx: SimContext, game: Game, year: number) {
  const by = new Map<string, FilmToDate[]>();
  let total = 0;
  for (const f of historyFilms(ctx.db, game.world, game.play.startYear)) {
    if (f.year !== year || !isOut(game, f)) continue;
    const t = filmToDate(ctx, game, f);
    total += t.domestic;
    by.set(f.studioId, [...(by.get(f.studioId) ?? []), t]);
  }
  const rows = Object.values(ctx.db.studios).map((studio) => {
    const films = by.get(studio.id) ?? [];
    return { studio, films, gross: films.reduce((s, f) => s + f.domestic, 0) };
  }).sort((a, b) => b.gross - a.gross || a.studio.name.localeCompare(b.studio.name));
  return { rows, total };
}

/** Every studio's year, biggest domestic gross first. */
export function industryYear(ctx: SimContext, game: Game, year: number): IndustryRow[] {
  const before = yearTable(ctx, game, year - 1).rows;
  const { rows, total } = yearTable(ctx, game, year);
  return rows.map(({ studio, films, gross }, i) => {
    const j = before.findIndex((r) => r.studio.id === studio.id);
    const best = films.reduce<FilmToDate | undefined>((a, b) => (!a || b.domestic > a.domestic ? b : a), undefined);
    return {
      studio, releases: films.length, gross, share: total > 0 ? gross / total : 0, rank: i + 1,
      lastRank: j >= 0 && before[j]!.films.length ? j + 1 : null,
      critics: films.length ? films.reduce((s, f) => s + f.film.criticScore, 0) / films.length : null,
      ...(best ? { best } : {}),
    };
  });
}

/** One studio's films already out, newest first. */
export function studioFilms(ctx: SimContext, game: Game, studioId: string): FilmToDate[] {
  return historyFilms(ctx.db, game.world, game.play.startYear)
    .filter((f) => f.studioId === studioId && isOut(game, f))
    .sort((a, b) => b.year - a.year || b.week - a.week)
    .map((f) => filmToDate(ctx, game, f));
}

export interface ComingFilm { id: string; title: string; genre: string; week: number; people: Booking[] }

/** A studio's dated films for the next `weeks` weeks, with whoever is known to be signed. */
export function comingFrom(ctx: SimContext, game: Game, studioId: string, weeks = 26): ComingFilm[] {
  const { play } = game;
  const now = absWeek(play.date);
  if (studioId === play.studioId) {
    return play.slate.filter((p) => !p.result && absWeek(p.release) > now && absWeek(p.release) <= now + weeks)
      .map((p) => ({ id: p.id, title: p.pitch.script.title, genre: p.pitch.script.genre, week: absWeek(p.release), people: play.bookings.filter((b) => b.filmId === p.id) }))
      .sort((a, b) => a.week - b.week);
  }
  const out: ComingFilm[] = [];
  for (const y of new Set([play.date.year, fromAbsWeek(now + weeks).year])) {
    for (const { record: f } of rivalSlate(ctx, play, y)) {
      const week = absWeek({ year: y, week: f.week });
      if (f.studioId === studioId && week > now && week <= now + weeks) out.push({ id: f.id, title: f.title, genre: f.genre, week, people: play.bookings.filter((b) => b.filmId === f.id) });
    }
  }
  return out.sort((a, b) => a.week - b.week);
}
