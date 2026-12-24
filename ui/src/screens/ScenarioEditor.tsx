import { personName } from '../game/format';
import { useId, useMemo, useState } from 'react';
import { applyScenarios, creditFor, decisionLine, filmOf, scenarioCheck, type Database, type EditMod, type Film, type PlannedFilm, type SimContext, type WhatIfChange } from '../../../engine';

/** The changes in a scenario, as rows of plain choices (docs/proposals/what-if.md, W9). */

type Change = WhatIfChange;
type Kind = 'cast' | 'crew' | 'cancel' | 'move' | 'studio' | 'make' | 'owner';
const KINDS: [Kind, string][] = [
  ['cast', 'Someone else plays the part'], ['crew', 'Someone else directs'], ['cancel', 'It is never made'], ['move', 'It opens at another time'],
  ['studio', 'Another studio makes it'], ['make', 'A film that was only an idea is made'], ['owner', 'Someone else owns the source material'],
];
const kindOf = (c: Change): Kind => (c.do === 'project' ? c.to : c.do);

/** Type to search a long list. Only a real record can be chosen. */
export function Pick({ value, options, onPick, label, placeholder }: { value: string | undefined; options: [string, string][]; onPick: (id: string) => void; label: string; placeholder?: string }) {
  const list = useId();
  const { byLabel, byId } = useMemo(() => {
    const byLabel = new Map<string, string>(), byId = new Map<string, string>();
    // Two records can share a name: the second carries its id, so each can still be picked.
    for (const [id, l] of options) { const text = byLabel.has(l) ? `${l} [${id}]` : l; byLabel.set(text, id); byId.set(id, text); }
    return { byLabel, byId };
  }, [options]);
  const shown = value ? byId.get(value) ?? value : '';
  const [text, setText] = useState<string | null>(null);
  return <>
    <input type="text" list={list} aria-label={label} placeholder={placeholder ?? 'type to search'} value={text ?? shown}
      onFocus={(e) => e.target.select()} onBlur={() => setText(null)}
      onChange={(e) => { const id = byLabel.get(e.target.value); if (id) { setText(null); onPick(id); } else setText(e.target.value); }} />
    <datalist id={list}>{[...byLabel.keys()].map((l) => <option key={l} value={l} />)}</datalist>
  </>;
}

const sorted = (x: [string, string][]) => x.sort((a, b) => a[1].localeCompare(b[1]));

export function ScenarioChanges({ ctx, db, mod, base, id, changes, year, onChange }: {
  ctx: SimContext; db: Database; mod: EditMod; base: Database; id: string; changes: Change[]; year: number; onChange: (next: Change[]) => void;
}) {
  const slate = !!ctx.cfg.boxOffice.plannedFilms?.enabled;
  const lists = useMemo(() => {
    const film = (f: Film | PlannedFilm): [string, string] => [f.id, `${f.title} (${f.year})`];
    const finished = sorted(Object.values(db.films).map(film)), planned = sorted(Object.values(db.planned_films).map(film)), ideas = sorted(Object.values(db.film_ideas).map(film));
    return {
      finished, planned, ideas, any: [...finished, ...planned, ...ideas],
      actors: sorted(Object.values(db.actors).map((a) => [a.id, `${personName(a)} (born ${a.birthYear})`])),
      directors: sorted(Object.values(db.directors).map((a) => [a.id, `${personName(a)} (born ${a.birthYear})`])),
      studios: sorted(Object.values(db.studios).map((s) => [s.id, s.name])),
      works: sorted(Object.values(db.properties).map((p) => [p.id, p.name])),
      owners: sorted([...Object.values(db.studios), ...Object.values(db.rights_holders)].map((s) => [s.id, s.name])),
    };
  }, [db]);
  const problems = scenarioCheck(mod, base, id);
  const said = useMemo(() => {
    if (!db.scenarios[id] || problems.some((p) => p.severity === 'error')) return [];
    try { return (applyScenarios({ ...ctx, db }, [id], year, 'preview')?.log ?? []).map(decisionLine); } catch { return []; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, id, year]);
  const put = (i: number, c: Change) => onChange(changes.map((x, k) => (k === i ? c : x)));

  /** A new change of this kind, about the same film where it can be. */
  const fresh = (k: Kind, was?: Change): Change => {
    if (k === 'owner') return { do: 'owner', property: lists.works[0]?.[0] ?? '', to: lists.owners[0]?.[0] ?? '' };
    const from = k === 'make' ? lists.ideas : k === 'move' || k === 'studio' ? lists.planned : lists.any;
    const had = was && was.do !== 'owner' ? was.film : undefined, film = had && from.some(([x]) => x === had) ? had : from[0]?.[0] ?? '';
    const f = filmOf(db, film);
    if (k === 'cast') return { do: 'cast', film, part: 'lead', person: lists.actors[0]?.[0] ?? '' };
    if (k === 'crew') return { do: 'crew', film, job: 'director', person: lists.directors[0]?.[0] ?? '' };
    return { do: 'project', film, to: k, ...(k === 'move' || k === 'make' ? { year: f?.year ?? year, week: (f as PlannedFilm | undefined)?.week ?? 26 } : {}), ...(k === 'studio' ? { studio: lists.studios[0]?.[0] ?? '' } : {}) };
  };
  const can = (k: Kind) => (k === 'make' ? lists.ideas.length > 0 : k === 'move' || k === 'studio' ? lists.planned.length > 0 : k === 'owner' ? lists.works.length > 0 : lists.any.length > 0);

  const detail = (c: Change, i: number) => {
    if (c.do === 'owner') return <>
      <Pick label="Source material" value={c.property} options={lists.works} onPick={(property) => put(i, { ...c, property })} />
      <span>now belongs to</span><Pick label="New owner" value={c.to} options={lists.owners} onPick={(to) => put(i, { ...c, to })} />
    </>;
    const film = filmOf(db, c.film), k = kindOf(c);
    const films = k === 'make' ? lists.ideas : k === 'move' || k === 'studio' ? lists.planned : lists.any;
    const onFilm = (x: string) => put(i, c.do === 'cast' ? { do: 'cast', film: x, part: 'lead', person: c.person } : { ...c, film: x });
    const picker = <Pick label="Film" value={c.film} options={films} onPick={onFilm} />;
    if (c.do === 'crew') return <>{picker}<span>is directed by</span><Pick label="New director" value={c.person} options={lists.directors} onPick={(person) => put(i, { ...c, person })} /></>;
    if (c.do === 'cast') {
      const parts = (film?.credits ?? []).filter((x) => x.role !== 'director') as { personId?: string; name?: string; role: string }[];
      const on = film ? creditFor(parts, c) : undefined;
      return <>{picker}
        <select aria-label="Whose part" value={on ? parts.indexOf(on) : ''} onChange={(e) => {
          const x = parts[Number(e.target.value)]!, first = parts.find((y) => y.role === 'lead') ?? parts.find((y) => y.role === 'voice');
          put(i, { do: 'cast', film: c.film, part: 'lead', person: c.person, ...(x === first ? {} : { replaces: x.personId ?? x.name ?? '' }) });
        }}>{!on && <option value="">pick a part</option>}{parts.map((x, n) => <option key={n} value={n}>{x.personId && db.actors[x.personId] ? personName(db.actors[x.personId]!) : x.name ?? x.personId}, {x.role.replace(/_/g, '-')}</option>)}</select>
        <span>is played by</span><Pick label="New actor" value={c.person} options={lists.actors} onPick={(person) => put(i, { ...c, person })} /></>;
    }
    return <>{picker}
      {(k === 'move' || k === 'make') && <><span>in</span><input type="number" aria-label="Year" value={c.year ?? ''} onChange={(e) => put(i, { ...c, year: Number(e.target.value) || undefined })} /><span>week</span><input type="number" aria-label="Week" min={1} max={52} value={c.week ?? ''} onChange={(e) => put(i, { ...c, week: Number(e.target.value) || undefined })} /></>}
      {(k === 'studio' || k === 'make') && <><span>by</span><Pick label="Studio" placeholder="the same studio" value={c.studio} options={lists.studios} onPick={(studio) => put(i, { ...c, studio })} /></>}</>;
  };

  return (
    <div className="sc-changes">
      <ol>
        {changes.map((c, i) => (
          <li key={i}>
            <select aria-label="What changes" value={kindOf(c)} onChange={(e) => put(i, fresh(e.target.value as Kind, c))}>{KINDS.filter(([k]) => can(k) || k === kindOf(c)).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            {detail(c, i)}
            <button type="button" className="ed-reset" onClick={() => onChange(changes.filter((_, k) => k !== i))}>remove</button>
            {problems.filter((p) => p.message.startsWith(`change ${i + 1}: `)).map((p) => <em key={p.message} className={p.severity === 'error' ? 'ed-err' : 'sub'}>{p.message.slice(p.message.indexOf(': ') + 2)}</em>)}
          </li>
        ))}
      </ol>
      <button type="button" className="ed-reset" onClick={() => onChange([...changes, fresh('cast')])}>+ add a change</button>
      {problems.filter((p) => !p.message.startsWith('change ')).map((p) => <em key={p.message} className="ed-err">{p.message}</em>)}
      {!slate && changes.some((c) => c.do !== 'owner' && !db.films[c.film]) && <p className="sub">Films still to come are switched off in this version of the game, so changes to them do nothing yet.</p>}
      <h4>What a player reads at New Game</h4>
      {said.length ? <p className="sc-said">{said.join(' ')}</p> : <p className="sub">Nothing yet: add a change that makes a difference.</p>}
    </div>
  );
}
