import { useMemo } from 'react';
import { logoAt, posterFor, type Actor, type Database, type Director, type Executive, type FilmRecord, type Studio } from '../../../engine';
import * as PortraitGen from '../art/portrait.js';
import * as PosterGen from '../art/poster.js';
import { assetUrl } from '../platform/globPackSource';
import { textOn } from '../game/format';

/**
 * Placeholder art from the layered generators (ui/src/art). A pack image, when given, wins.
 * Packs can pin any part of a generated face with ext.look on the person, e.g.
 *   "ext": { "look": { "style": "mullet", "beard": "stubble", "hair": "#4a2f1d" } }
 */

type Person = Pick<Actor | Director | Executive, 'id' | 'name' | 'gender' | 'birthYear' | 'portrait' | 'ext'>;

const nameOf = (p: Person) => p.name.billing ?? `${p.name.first} ${p.name.last}`;
const lookOf = (p: Person) => (p.ext?.look && typeof p.ext.look === 'object' ? (p.ext.look as Record<string, unknown>) : undefined);
export const portraitPerson = (p: Person) => ({ id: p.id, name: nameOf(p), gender: p.gender, birthYear: p.birthYear, look: lookOf(p), photo: assetUrl(p.portrait) });

/** A person's photo filling its frame: their picture, or the generated face for the year. */
export function Photo({ person, year }: { person?: Person; year: number }) {
  const url = person ? assetUrl(person.portrait) : undefined;
  const svg = useMemo(() => (url || !person ? '' : PortraitGen.svg(portraitPerson(person), { year }).replace('<svg ', '<svg preserveAspectRatio="xMidYMin slice" ')), [person, year, url]);
  if (!person) return <span className="photo none">No photo</span>;
  if (url) return <img className="photo" src={url} alt={nameOf(person)} />;
  return <span className="photo" role="img" aria-label={nameOf(person)} dangerouslySetInnerHTML={{ __html: svg }} />;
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
  /** The film's own poster, when a pack has one: an asset key. */
  poster?: string | undefined;
}

/** The film's own poster, or one from the genre and era templates. */
export function FilmPoster({ title, genreId, year, studio, cast, director, rating = 'NR', tagline = '', quote, width, poster }: PosterProps) {
  const url = assetUrl(poster);
  const svg = useMemo(() => {
    if (url) return '';
    const billed = cast.length ? cast.map(portraitPerson) : [{ id: `${title}:lead`, name: '', gender: title.length % 2 ? 'male' : 'female', birthYear: year - 35 }];
    return PosterGen.svg({
      title, tagline, genre: genreSlug(genreId), year, studio: { name: studio }, cast: billed,
      director: director ? nameOf(director) : '', rating, quote: quote?.text, quoteBy: quote?.by,
    });
  }, [title, genreId, year, studio, cast, director, rating, tagline, quote, url]);
  if (url) return <div className="h-poster" style={width ? { width } : undefined}><img src={url} alt={`Poster for ${title}`} /></div>;
  return <div className="h-poster" style={width ? { width } : undefined} role="img" aria-label={`Poster for ${title}`} dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** A poster for any film in the history book (rival films included), from its record and credits. */
export function RecordPoster({ film, db, studio, width }: {
  film: FilmRecord; db: Database; studio: string; width?: number;
}) {
  const cast = useMemo(() => film.credits.filter((c) => c.role !== 'director').map((c) => db.actors[c.personId]).filter((a): a is Actor => !!a), [film, db]);
  const director = film.credits.find((c) => c.role === 'director');
  return <FilmPoster title={film.title} genreId={film.genre} year={film.year} studio={studio} cast={cast} director={director ? db.directors[director.personId] : undefined} rating={film.rating} width={width} poster={posterOfRecord(db, film)} />;
}

export const leadIds = (cast: readonly { personId: string; role: string }[]) => cast.filter((c) => c.role === 'lead' || c.role === 'voice').map((c) => c.personId);

/** The poster of a script or a film in the making, while it is still the film the poster was made for. */
export const posterOfScript = (db: Database, script: { title: string; planId?: string | undefined }, leadIds?: readonly string[]) => posterFor(db, { planId: script.planId, title: script.title, leadIds });

export const posterOfRecord = (db: Database, f: FilmRecord) =>
  posterFor(db, { id: f.id, title: f.title, leadIds: leadIds(f.credits) });

const withPosters = new WeakMap<object, boolean>();
/** Does any film here have a poster of its own? Without any, lists stay plain text. */
const hasPosters = (db: Database) => {
  if (!withPosters.has(db)) withPosters.set(db, [db.films, db.planned_films].some((t) => Object.values(t).some((f) => f.poster)));
  return withPosters.get(db)!;
};

/** A film's poster at list size, before its title. A film without one gets a plain blank, so titles stay in line. */
export function PosterThumb({ db, poster }: { db: Database; poster: string | undefined }) {
  if (!hasPosters(db)) return null;
  const url = assetUrl(poster);
  return url ? <img className="pthumb" src={url} alt="" loading="lazy" /> : <span className="pthumb" />;
}

export const logoUrl = (studio: Studio, date?: { year: number; week: number }) => assetUrl(date ? logoAt(studio, date) : studio.logo ?? studio.logos?.at(-1)?.image);

/** A studio's logo at a date on a light plate, or its name in its colours. */
export function StudioPlate({ studio, short, className, date }: { studio: Studio; short?: boolean; className: string; date?: { year: number; week: number } | undefined }) {
  const url = logoUrl(studio, date);
  if (url) return <span className={`${className} haslogo`}><img src={url} alt={studio.name} /></span>;
  return <span className={className} style={{ background: studio.colors.primary, color: textOn(studio.colors.primary, studio.colors.secondary) }}>{short ? studio.shortName : studio.name}</span>;
}
