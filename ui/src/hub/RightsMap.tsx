import { useMemo, useState } from 'react';
import { goingPublic, publicYear, rightsMap, type RightsRow } from '../../../engine';
import { ctxOf, useGame } from '../game/store';
import { StudioLink } from './Industry';

const KIND: Record<string, string> = { owned: 'owned', license: 'license', option: 'option', shared: 'shared deal', distribution: 'releases only' };
const FILTERS = { all: 'Everything', mine: 'Ours', rivals: 'Held by rivals', open: 'Nobody has the film rights', ending: 'Ending within two years', free: 'Public domain' } as const;
const WHAT: Record<string, string> = { comic_series: 'Comic', novel: 'Novel', novel_series: 'Novels', game: 'Game', true_story: 'True story', play: 'Play', film: 'Film', tv_series: 'TV series', toy_line: 'Toys', original: 'Original' };

/** Who holds what, when it ends, and what is about to belong to everyone. */
export function RightsMap() {
  const g = useGame();
  const ctx = ctxOf(g)!, save = g.save!;
  const [filter, setFilter] = useState<keyof typeof FILTERS>('all');
  const [q, setQ] = useState('');
  const year = save.date.year;
  const rows = useMemo(() => rightsMap(ctx, save, g.world.films), [ctx, save, g.world]);
  const soon = useMemo(() => goingPublic(ctx, save), [ctx, save]);
  const film = (r: RightsRow) => r.grants.filter((x) => x.grant.media.includes('film') && x.grant.kind !== 'distribution');
  const ending = (r: RightsRow) => film(r).some((x) => x.end && x.end.year - year < 2);
  const test: Record<keyof typeof FILTERS, (r: RightsRow) => boolean> = {
    all: () => true, mine: (r) => r.mine, rivals: (r) => !r.mine && (r.holderIsStudio || film(r).length > 0), open: (r) => !r.free && !r.holderIsStudio && !film(r).length, ending, free: (r) => r.free,
  };
  const shown = rows.filter((r) => test[filter](r) && (!q || `${r.property.name} ${r.holder} ${r.property.characters.map((c) => ctx.db.characters[c]?.name).join(' ')}`.toLowerCase().includes(q.toLowerCase())));
  const off = save.settings?.characterRights === 'off';
  return (
    <div className="rightsmap">
      {off && <p className="sub">Character rights are off in this game: anyone may use anyone. This is who would own them.</p>}
      <div className="h-filters row">
        <input className="search" placeholder="Find a work, owner or character" aria-label="Find a work, owner or character" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={filter} aria-label="Show" onChange={(e) => setFilter(e.target.value as keyof typeof FILTERS)}>{Object.entries(FILTERS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <span className="sub">{shown.length} of {rows.length}</span>
      </div>
      <div className="rightscols">
        <section className="pn"><h3 className="bar">Who holds what</h3><div className="well"><table className="h-table num">
          <thead><tr><th>Work</th><th>Owner</th><th>Film rights</th><th>Ends</th><th>Other rights</th><th className="r">Films</th><th>Public domain</th></tr></thead>
          <tbody>{shown.map((r) => (
            <tr key={r.property.id} className={r.mine ? 'you' : ''}>
              <td><b>{r.property.name}</b><div className="sub">{WHAT[r.property.kind]}, {r.property.firstYear}{r.property.characters.map((c) => ctx.db.characters[c]).filter((c) => c && c.name !== r.property.name).slice(0, 3).map((c) => <span key={c!.id}>, <button type="button" className="namelink" onClick={() => g.setView({ kind: 'characters', characterId: c!.id })}>{c!.name}</button></span>)}</div></td>
              <td>{r.holderIsStudio ? <StudioLink id={r.property.holderId} short /> : r.holder}</td>
              <td>{film(r).length ? film(r).map((x) => <div key={x.grant.key}><StudioLink id={x.grant.studioId} short />{x.grant.kind !== 'license' && ` (${KIND[x.grant.kind]})`}{x.grant.unclear && <b title={x.grant.source ?? 'The sources disagree'}> ?</b>}</div>) : r.free ? 'Anyone' : r.holderIsStudio ? 'The owner' : 'Nobody'}</td>
              <td className={ending(r) ? 'bad' : ''}>{film(r).map((x) => <div key={x.grant.key}>{x.end ? `End of ${x.end.year}` : 'Open'}{x.end?.why === 'unused' && <div className="sub">unless a film shoots</div>}</div>)}</td>
              <td>{r.grants.filter((x) => !film(r).includes(x)).map((x) => <div key={x.grant.key}><StudioLink id={x.grant.studioId} short /> <span className="sub">{x.grant.kind === 'distribution' ? KIND.distribution : x.grant.media.join(', ')}{x.end ? `, to ${x.end.year}` : ''}</span></div>)}</td>
              <td className="r">{r.films || '—'}</td>
              <td>{r.free ? <b className="good">Free</b> : save.settings?.publicDomain === 'freeze' ? 'Frozen' : r.freeFrom && r.freeFrom - year <= 60 ? r.freeFrom : 'Far off'}</td>
            </tr>))}</tbody>
        </table>{!shown.length && <p className="story">Nothing here.</p>}</div></section>
        <section className="pn"><h3 className="bar">Going public<small>next ten years</small></h3><div className="well">
          {soon.map((x) => <div key={x.property.id} className="story"><b>{x.year}: {x.property.name}</b><div className="sub">The {x.property.firstYear} original becomes free to everyone.{x.stillOwned.length > 0 && ` Still owned: ${x.stillOwned.map((t) => `${t.trait}${t.freeFrom ? ` (until ${t.freeFrom})` : ''}`).join('; ')}.`}</div></div>)}
          {!soon.length && <p className="story">{save.settings?.publicDomain === 'freeze' ? `Frozen: nothing new has become free since ${publicYear(save)}.` : 'Nothing in the next ten years.'}</p>}
        </div></section>
      </div>
    </div>
  );
}
