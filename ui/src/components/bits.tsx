import type { Genre, GenreSkill, KnownRange } from '../../../engine';
import { statClass } from '../game/format';

export function Stat({ v }: { v: number }) {
  return <span className={`stat ${statClass(v)}`}>{Math.round(v)}</span>;
}

const shortName = (name: string) => name.slice(0, 3);
const MARK = { strength: '▲', weakness: '▼' } as const;
const markTitle = (k: GenreSkill) => `${k.name} ${k.value}${k.mark ? ` (a ${k.mark} for them)` : ''}`;

/** Table cells: one genre each, with a person's strengths ▲ and weaknesses ▼ marked. */
export function GenreCells({ skills, current }: { skills: GenreSkill[]; current?: string }) {
  return <>{skills.map((k) => (
    <td key={k.genreId} className={`gcell ${k.genreId === current ? 'cur' : ''}`} title={markTitle(k)}>
      <Stat v={k.value} />{k.mark && <i className={`gmark ${k.mark}`}>{MARK[k.mark]}</i>}
    </td>
  ))}</>;
}

/** What the two groups of numbers mean; the same words wherever they appear. */
export const SKILL_NOTE = {
  actor: 'What they can do in any film: how well they play action, comedy or drama scenes.',
  director: 'What they bring to any film, whatever the genre.',
} as const;
export const GENRE_NOTE = {
  actor: 'How well they suit a whole film of that genre: the skills it calls for, plus their feel for it.',
  director: 'How well they would handle a whole film of that genre: their skills plus their feel for it.',
} as const;
export function SkillKey({ kind }: { kind: 'actor' | 'director' }) {
  return <p className="skillkey"><span><b>{kind === 'actor' ? 'Acting skills' : 'Directing skills'}:</b> {SKILL_NOTE[kind]}</span> <span><b>Genre fit:</b> {GENRE_NOTE[kind]}</span></p>;
}

/** Column headings for GenreCells; click one to sort by it. */
export function GenreHeads({ genres, sort, onSort, current }: { genres: Genre[]; sort: string; onSort: (id: string) => void; current?: string }) {
  return <>{genres.map((g) => <SortHead key={g.id} id={g.id} label={shortName(g.name)} title={`${g.name}: click to sort`} sort={sort} onSort={onSort} className={`gcell ${g.id === current ? 'cur' : ''}`} />)}</>;
}

export function SortHead({ id, label, title, sort, onSort, className }: { id: string; label: string; title?: string; sort: string; onSort: (id: string) => void; className?: string }) {
  return <th className={className} aria-sort={sort === id ? 'descending' : 'none'}><button type="button" className="sorthead" title={title ?? `Sort by ${label.toLowerCase()}`} onClick={() => onSort(id)}>{label}{sort === id ? ' ↓' : ''}</button></th>;
}

/** A profile's full genre list, best first. */
export function GenreList({ skills }: { skills: GenreSkill[] }) {
  return (
    <div className="genrelist">
      {[...skills].sort((a, b) => b.value - a.value).map((k) => (
        <div key={k.genreId} title={markTitle(k)}>
          <span>{k.name}</span><Stat v={k.value} /><i className={`gmark ${k.mark ?? ''}`}>{k.mark ? `${MARK[k.mark]} ${k.mark}` : ''}</i>
        </div>
      ))}
    </div>
  );
}

/** A hidden stat the player only knows as a range. */
export function RangeBar({ label, r, bad }: { label: string; r: KnownRange; bad?: boolean }) {
  return (
    <div className="rangebar" title={`${label}: somewhere between ${r.lo} and ${r.hi}`}>
      <span className="rb-label">{label}</span>
      <span className="rb-track">
        <span className={`rb-fill ${bad ? 'bad' : ''}`} style={{ left: `${r.lo}%`, width: `${Math.max(2, r.hi - r.lo)}%` }} />
      </span>
      <span className="rb-num">{r.lo === r.hi ? r.lo : `${r.lo}–${r.hi}`}</span>
    </div>
  );
}

/** A poster built from the genre's colors and font. */
export function Poster({ title, genre, names, studio, tagline, size = 1 }: {
  title: string; genre: Genre; names: string[]; studio: string; tagline?: string; size?: number;
}) {
  const w = 150 * size;
  return (
    <div className="poster" style={{
      width: w, height: w * 1.48,
      background: `linear-gradient(160deg, ${genre.color} 0%, #0d0d10 78%)`,
      fontFamily: `${genre.posterFont}, Georgia, serif`,
      fontSize: 10 * size,
    }}>
      <div className="poster-names">{names.slice(0, 2).join('   ')}</div>
      <div className="poster-title" style={{ fontSize: Math.max(14, 30 - title.length * 0.6) * size }}>{title}</div>
      {tagline && <div className="poster-tag">{tagline}</div>}
      <div className="poster-foot">{studio}</div>
    </div>
  );
}

/** A meter that animates to its value. */
export function Meter({ value, max, color, label }: { value: number; max: number; color?: string; label?: string }) {
  return (
    <div className="meter">
      <div className="meter-fill" style={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%`, background: color }} />
      {label && <span className="meter-label">{label}</span>}
    </div>
  );
}
