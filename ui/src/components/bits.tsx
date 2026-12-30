import { useCallback, useMemo, useState, type ReactNode } from 'react';
import type { Genre, GenreSkill, KnownRange } from '../../../engine';
import { statClass } from '../game/format';

/**
 * A long list a step at a time: more arrives as you scroll to the end, or with the button, until everything is there.
 * `key` starts it from the top again (a new search or filter).
 */
export function useSteps<T>(list: readonly T[], key: string = '', step = 100): [T[], ReactNode] {
  const [at, setAt] = useState({ key, n: step });
  const n = at.key === key ? at.n : step;
  const more = useCallback(() => setAt({ key, n: n + step }), [key, n, step]);
  const left = list.length - n;
  // Watched from the moment the button exists: a list can appear long after its screen does.
  const end = useCallback((el: HTMLButtonElement | null) => {
    if (!el) return undefined;
    const o = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) more(); }, { rootMargin: '200px' });
    o.observe(el);
    return () => o.disconnect();
  }, [more]);
  const shown = useMemo(() => list.slice(0, n), [list, n]);
  return [shown, left > 0 ? <button type="button" ref={end} className="morerows" onClick={more}>Show more ({left} left)</button> : null];
}

/** The same, as a part of its own: for screens that can't call a hook where their list is made. */
export function Steps<T>({ list, from, step, children }: { list: readonly T[]; from: string; step?: number; children: (item: T) => ReactNode }) {
  const [shown, more] = useSteps(list, from, step);
  return <>{shown.map(children)}{more && <li key="more">{more}</li>}</>;
}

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
/** What a column means, for its tooltip. */
const HEAD_NOTE: Record<string, string> = {
  suit: 'Is this someone you would picture in the part: right age, right kind of person', fit: 'How well they would play this kind of film, 0 to 100',
  draw: 'Fame. How many tickets their name sells', charisma: 'Screen presence', range: 'How many kinds of part they can play',
  vision: 'Vision: their ideas and style', craft: 'Craft: how well they run a film', actorDirection: 'What they get out of the cast', commercial: 'Feel for what big crowds like',
  handling: 'How well they would make this script, 0 to 100',
};
const KNOWN_NOTE = {
  actor: 'what we have learned about them so far. Pro is how professional they are on set; Leaks is how likely they are to give away the plot. A short bar means we are sure.',
  director: 'what we have learned about them so far. Steady is how alike their films turn out; Ego is how much trouble they can be. A short bar means we are sure.',
} as const;
export function SkillKey({ kind }: { kind: 'actor' | 'director' }) {
  return <p className="skillkey"><span><b>{kind === 'actor' ? 'Acting skills' : 'Directing skills'}:</b> {SKILL_NOTE[kind]}</span> <span><b>Genre fit:</b> {GENRE_NOTE[kind]}</span> <span><b>Known:</b> {KNOWN_NOTE[kind]}</span></p>;
}

/** Column headings for GenreCells; click one to sort by it. */
export function GenreHeads({ genres, sort, onSort, current }: { genres: Genre[]; sort: string; onSort: (id: string) => void; current?: string }) {
  return <>{genres.map((g) => <SortHead key={g.id} id={g.id} label={shortName(g.name)} title={`${g.name}: click to sort`} sort={sort} onSort={onSort} className={`gcell ${g.id === current ? 'cur' : ''}`} />)}</>;
}

export function SortHead({ id, label, title, sort, onSort, className }: { id: string; label: string; title?: string; sort: string; onSort: (id: string) => void; className?: string }) {
  return <th className={className} aria-sort={sort === id ? 'descending' : 'none'}><button type="button" className="sorthead" title={title ?? HEAD_NOTE[id] ?? `Sort by ${label.toLowerCase()}`} onClick={() => onSort(id)}>{label}{sort === id ? ' ↓' : ''}</button></th>;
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
