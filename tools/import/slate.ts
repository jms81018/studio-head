import type { CreditRole, PlannedFilm, Rating } from '../../engine';
import { mainGenre, type G } from './genres';
import type { SourceFilm, SourcePerson } from './sources';
import type { StudioPick } from './studios';

const RATINGS = ['G', 'PG', 'PG-13', 'R', 'NC-17'];
/** Concert films, documentaries and stage recordings: nobody writes, casts or votes on them like a feature. */
export const isNonfiction = (f: Pick<SourceFilm, 'genres'>): boolean => f.genres.some((g) => /documentary|concert|stand-up|filmed (theat|stage)/i.test(g) && !/mockumentary|pseudo-documentary/i.test(g));
/** Billed names kept per film. */
const CAST = 6;

export const weekOf = (f: SourceFilm) => Math.min(52, Math.max(1, Math.ceil(((f.month - 1) * 30.4 + f.day) / 7.02)));

export const genderOf = (label: string | undefined) => (/female|woman/.test(label ?? '') ? 'female' as const : /^(male|man|cisgender man|trans man)/.test(label ?? '') ? 'male' as const : 'nonbinary' as const);

/** Everyone a planned film may name: looked up for their name and age. */
export const slatePeople = (films: readonly SourceFilm[]): string[] => [...new Set(films.flatMap((f) => [...f.cast.slice(0, CAST + 3), ...f.directors.slice(0, 2)]))];

/**
 * The studios' real releases after the start, as plans: title, studio, date, genre, budget, director and cast. How a film
 * really did (grosses, reviews, awards) is left out on purpose, so the game can't lean on it.
 * People who aren't in the mod are named on their film only. Cast members under 18 the year before release, or of
 * unknown age, are left out.
 */
export function plannedFilms(films: readonly SourceFilm[], o: {
  studioOf: (f: SourceFilm) => StudioPick | undefined;
  partnersOf: (f: SourceFilm) => StudioPick[];
  studioId: (key: string) => string;
  filmId: (f: SourceFilm) => string;
  genreId: (g: G) => string;
  people: ReadonlyMap<string, SourcePerson>;
  /** The mod's id for a person, if they are in it. */
  known: (kind: 'actor' | 'director', id: string) => string | undefined;
}): PlannedFilm[] {
  const out: PlannedFilm[] = [];
  // Films with no reported budget are mostly small ones: the cheaper quarter of the genre's known budgets stands in, flagged.
  const quarter = (l: number[]) => l.sort((a, b) => a - b)[Math.floor(l.length / 4)];
  const known = films.filter((f) => f.budget && o.studioOf(f));
  const guess = (g: G) => quarter(known.filter((f) => mainGenre(f) === g).map((f) => f.budget!)) ?? quarter(known.map((f) => f.budget!));
  for (const f of films) {
    const studio = o.studioOf(f);
    if (!studio) continue;
    const credit = (id: string, role: CreditRole) => {
      const p = o.people.get(id);
      if (!p) return [];
      const personId = o.known(role === 'director' ? 'director' : 'actor', id);
      // Someone outside the mod is named on this film only: their age and gender help the game picture them.
      const year = Number(p.born?.slice(0, 4));
      const born = year > 1900 && year < f.year ? year : undefined;
      const more = personId ? { personId } : { ...(p.gender ? { gender: genderOf(p.gender) } : {}), ...(born ? { birthYear: born } : {}) };
      return [{ ...more, name: p.name.replace(/\s*\(.*\)$/, ''), role }];
    };
    const adult = (id: string) => { const born = Number(o.people.get(id)?.born?.slice(0, 4)); return born > 0 && f.year - 1 - born >= 18; };
    const genre = mainGenre(f);
    const budget = f.budget ?? guess(genre);
    const cast = f.cast.filter(adult).slice(0, CAST).flatMap((id, i) => credit(id, genre === 'animation' ? 'voice' : i === 0 && f.billed ? 'lead' : 'supporting'));
    out.push({
      id: o.filmId(f), title: f.title, studioId: o.studioId(studio.key), year: f.year, week: weekOf(f), genre: o.genreId(genre),
      ...(RATINGS.includes(f.mpa ?? '') ? { rating: f.mpa as Rating } : {}),
      ...(budget ? { budget: Math.round(budget / 1000) * 1000 } : {}),
      ...(f.minutes ? { minutes: f.minutes } : {}),
      ...(f.series ? { series: f.series } : {}),
      partners: o.partnersOf(f).filter((p) => p !== studio).map((p) => o.studioId(p.key)),
      credits: [...cast, ...f.directors.slice(0, 2).flatMap((id) => credit(id, 'director'))], ext: budget && !f.budget ? { estimated: ['budget'] } : {},
    });
  }
  return out.sort((a, b) => a.year - b.year || a.week - b.week || a.id.localeCompare(b.id));
}
