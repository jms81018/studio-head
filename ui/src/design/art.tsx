import { billedAs } from '../../../engine';
import { useEffect, useMemo, useRef, useState } from 'react';
import { logoAt, posterFor, type Actor, type Database, type Director, type Executive, type FilmRecord, type MadeFilm, type Studio } from '../../../engine';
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

const nameOf = (p: Person) => billedAs(p.name);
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

/** What the generator needs to know. Every size of a film's poster goes through here, so it is the same picture everywhere. */
const drawPoster = (p: PosterProps, small = false) => PosterGen.svg({
  title: p.title, tagline: p.tagline ?? '', genre: genreSlug(p.genreId), year: p.year, studio: { name: p.studio },
  cast: p.cast.length ? p.cast.map(portraitPerson) : [{ id: `${p.title}:lead`, name: '', gender: 'male', birthYear: p.year - 35, unknown: true }],
  director: p.director ? nameOf(p.director) : '', rating: p.rating ?? 'NR', quote: p.quote?.text, quoteBy: p.quote?.by,
}, { small });

/** The film's own poster, or one from the genre and era templates. */
export function FilmPoster({ title, genreId, year, studio, cast, director, rating = 'NR', tagline = '', quote, width, poster }: PosterProps) {
  const url = assetUrl(poster);
  const [wide, setWide] = useState(false);
  const svg = useMemo(() => (url ? '' : drawPoster({ title, genreId, year, studio, cast, rating, tagline, ...(director ? { director } : {}), ...(quote ? { quote } : {}) })),
    [title, genreId, year, studio, cast, director, rating, tagline, quote, url]);
  // Some countries' posters are wider than tall: those are shown whole.
  if (url) return <div className={`h-poster${wide ? ' wide' : ''}`} style={width ? { width } : undefined}><img src={url} alt={`Poster for ${title}`} onLoad={(e) => setWide(e.currentTarget.naturalWidth > e.currentTarget.naturalHeight)} /></div>;
  return <div className="h-poster" style={width ? { width } : undefined} role="img" aria-label={`Poster for ${title}`} dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** A poster for any film in the history book (rival films included), from its record and credits. */
export function RecordPoster({ film, db, studio, width }: {
  film: FilmRecord; db: Database; studio: string; width?: number;
}) {
  const drawn = useMemo(() => faces(db, drawnRecord(film)), [film, db]);
  return <FilmPoster title={film.title} genreId={film.genre} year={film.year} studio={studio} {...drawn} rating={film.rating} width={width} poster={posterOfRecord(db, film)} />;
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

/** A film as its drawn poster needs it: whoever leads it is on the poster, and whoever directed it signs it. */
export interface DrawnFilm { title: string; genre: string; year: number; studioId?: string; people: readonly { personId: string; role: string }[] }

export const drawnRecord = (f: FilmRecord): DrawnFilm => ({ title: f.title, genre: f.genre, year: f.year, studioId: f.studioId, people: f.credits });
export const drawnScript = (script: { title: string; genre: string }, year: number, studioId: string, cast: readonly { personId: string; role: string }[] = [], directorId?: string): DrawnFilm =>
  ({ title: script.title, genre: script.genre, year, studioId, people: directorId ? [...cast, { personId: directorId, role: 'director' }] : cast });
export const drawnMade = (f: MadeFilm, studioId: string): DrawnFilm => drawnScript(f, f.release.year, studioId, f.leadIds.map((personId) => ({ personId, role: 'lead' })), f.directorId);

function faces(db: Database, f: DrawnFilm): { cast: Actor[]; director?: Director } {
  const leads = leadIds(f.people), ids = leads.length ? leads : f.people.filter((p) => p.role !== 'director').map((p) => p.personId);
  const director = db.directors[f.people.find((p) => p.role === 'director')?.personId ?? ''];
  return { cast: ids.map((id) => db.actors[id]).filter((a): a is Actor => !!a), ...(director ? { director } : {}) };
}

/** A film's poster at list size, before its title: its own, or the drawn one it has everywhere else. */
export function PosterThumb({ db, poster, film }: { db: Database; poster: string | undefined; film: DrawnFilm }) {
  if (!hasPosters(db)) return null;
  const url = assetUrl(poster);
  return url ? <img className="pthumb" src={url} alt="" loading="lazy" /> : <DrawnThumb db={db} film={film} />;
}

/** Drawn only once it is about to be seen: a long career has hundreds of them. */
function DrawnThumb({ db, film }: { db: Database; film: DrawnFilm }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (seen || !ref.current) return undefined;
    const watch = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setSeen(true); }, { rootMargin: '200px' });
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, [seen]);
  const key = [film.title, film.genre, film.year, film.studioId, ...film.people.map((p) => p.personId + p.role)].join('|');
  const svg = useMemo(() => (seen ? drawPoster({ title: film.title, genreId: film.genre, year: film.year, studio: db.studios[film.studioId ?? '']?.name ?? '', ...faces(db, film) }, true) : ''), [seen, key, db]);
  return <span ref={ref} className="pthumb" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />;
}

export const logoUrl = (studio: Studio, date?: { year: number; week: number }) => assetUrl(date ? logoAt(studio, date) : studio.logo ?? studio.logos?.at(-1)?.image);

/** A studio's logo at a date on a light plate, or its name in its colours. */
export function StudioPlate({ studio, short, className, date }: { studio: Studio; short?: boolean; className: string; date?: { year: number; week: number } | undefined }) {
  const url = logoUrl(studio, date);
  if (url) return <span className={`${className} haslogo`}><img src={url} alt={studio.name} /></span>;
  return <span className={className} style={{ background: studio.colors.primary, color: textOn(studio.colors.primary, studio.colors.secondary) }}>{short ? studio.shortName : studio.name}</span>;
}
