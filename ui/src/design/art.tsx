import { useMemo } from 'react';
import type { Actor, Director, FilmRecord } from '../../../engine';
import * as PortraitGen from '../art/portrait.js';
import * as PosterGen from '../art/poster.js';
import { assetUrl } from '../platform/globPackSource';

/**
 * Placeholder art from the layered generators (ui/src/art). A pack image, when given, wins.
 * Packs can pin any part of a generated face with ext.look on the person, e.g.
 *   "ext": { "look": { "style": "mullet", "beard": "stubble", "hair": "#4a2f1d" } }
 */

type Person = Actor | Director;

const nameOf = (p: Person) => p.name.billing ?? `${p.name.first} ${p.name.last}`;
const lookOf = (p: Person) => (p.ext?.look && typeof p.ext.look === 'object' ? (p.ext.look as Record<string, unknown>) : undefined);
export const portraitPerson = (p: Person) => ({ id: p.id, name: nameOf(p), gender: p.gender, birthYear: p.birthYear, look: lookOf(p), photo: assetUrl(p.portrait) });

/** A headshot as it would look in a given year (age and the era's photography). */
export function Face({ person, year, size, round }: { person: Person; year: number; size: number; round?: boolean }) {
  const url = assetUrl(person.portrait);
  const svg = useMemo(() => (url ? '' : PortraitGen.svg(portraitPerson(person), { year })), [person, year, url]);
  const style = { width: size, height: size * 1.25, borderRadius: round ? '50%' : 2 };
  if (url) return <img className="h-face" src={url} style={{ ...style, objectFit: 'cover' }} alt={nameOf(person)} />;
  return <span className="h-face" style={style} role="img" aria-label={nameOf(person)} dangerouslySetInnerHTML={{ __html: svg }} />;
}

const genreSlug = (id: string) => id.slice(id.indexOf('.') + 1);

export interface PosterProps {
  title: string;
  genreId: string;
  year: number;
  studio: string;
  cast: Person[];
  director?: Person;
  rating?: string;
  tagline?: string;
  quote?: { text: string; by: string };
  width?: number;
}

/** A poster from the genre and era templates. */
export function FilmPoster({ title, genreId, year, studio, cast, director, rating = 'NR', tagline = '', quote, width }: PosterProps) {
  const svg = useMemo(() => {
    const billed = cast.length ? cast.map(portraitPerson) : [{ id: `${title}:lead`, name: '', gender: title.length % 2 ? 'male' : 'female', birthYear: year - 35 }];
    return PosterGen.svg({
      title, tagline, genre: genreSlug(genreId), year, studio: { name: studio }, cast: billed,
      director: director ? nameOf(director) : 'a studio picture', rating, quote: quote?.text, quoteBy: quote?.by,
    });
  }, [title, genreId, year, studio, cast, director, rating, tagline, quote]);
  return <div className="h-poster" style={width ? { width } : undefined} role="img" aria-label={`Poster for ${title}`} dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** A poster for any film in the history book (rival films included), from its record and credits. */
export function RecordPoster({ film, db, studio, width }: {
  film: FilmRecord; db: { actors: Record<string, Actor>; directors: Record<string, Director> }; studio: string; width?: number;
}) {
  const cast = useMemo(() => film.credits.filter((c) => c.role !== 'director').map((c) => db.actors[c.personId]).filter((a): a is Actor => !!a), [film, db]);
  const director = film.credits.find((c) => c.role === 'director');
  return <FilmPoster title={film.title} genreId={film.genre} year={film.year} studio={studio} cast={cast} director={director ? db.directors[director.personId] : undefined} rating={film.rating} width={width} />;
}
