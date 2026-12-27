import { useMemo, useState } from 'react';
import { characterLock, settleFate, ARCHETYPE_NAMES, characterPool, characterProfile, fromAbsWeek, bondsOf, canonOf, promisePeople, rightsNote, traitRights, worldwide, timeline, tvOn } from '../../../engine';
import { dateLabel, money, personName } from '../game/format';
import { ctxOf, useGame } from '../game/store';
import { Portrait } from '../components/Portrait';
import { CharacterForm } from '../play/CharacterPicker';
import { FanArgument } from '../play/FanStrip';
import { fanRecord } from '../../../engine';

const BOND: Record<string, string> = { ally: 'On the side of', enemy: 'Enemy of', romance: 'In love with', family: 'Family of', mentor: 'Mentor or pupil of', rival: 'Rival of', parted: 'Parted from' };

/** Everyone who can be put in a film: a list, and a profile for each. */
export function CharactersPage({ characterId }: { characterId?: string }) {
  const g = useGame();
  const ctx = ctxOf(g)!, save = g.save!;
  const [q, setQ] = useState('');
  const [making, setMaking] = useState(false);
  const all = useMemo(() => characterPool(ctx, save).map((c) => characterProfile(ctx, save, g.world, c.id)!).sort((a, b) => b.popularity.at(-1)!.value - a.popularity.at(-1)!.value), [ctx, save, g.world]);
  const rows = all.filter((p) => !q || `${p.character.name} ${p.character.source?.name ?? ''}`.toLowerCase().includes(q.toLowerCase()));
  const p = all.find((x) => x.character.id === characterId) ?? rows[0] ?? all[0];
  const go = (id: string) => g.setView({ kind: 'characters', characterId: id });
  const person = (id: string, name?: string) => { const a = ctx.db.actors[id]; return a ? <button type="button" className="namelink" onClick={() => g.setView({ kind: 'person', personId: id })}>{personName(a)}</button> : <>{name ?? 'Unknown'}</>; };
  const rec = ctx.db.characters[p?.character.id ?? ''];
  const traits = rec ? traitRights(ctx, save, rec) : [];
  const bonds = p ? bondsOf(ctx, save, p.character.id) : [];
  const promises = [...canonOf(save).promises].reverse();
  const best = p?.players[0];
  const seasons = p && tvOn(ctx) ? timeline(ctx, save, g.world).filter((e) => e.kind === 'season' && e.characters.includes(p.character.id)) : [];
  const died = p?.status.event;
  const canSettle = p && (p.status.status === 'dead' || p.status.status === 'alive') && !characterLock(ctx, save, p.character.id);
  const calls = [...(save.fanCalls ?? [])].reverse().filter((c) => c.characterId === p?.character.id), record = fanRecord(save);
  return (
    <div className="personpage charpage">
      <div className="side charlist"><section className="pn">
        <h3 className="bar">Characters<small>{all.length}</small></h3>
        <div className="sec row"><input className="search" placeholder="Find a character" aria-label="Find a character" value={q} onChange={(e) => setQ(e.target.value)} /><button type="button" onClick={() => setMaking(!making)}>{making ? 'Close' : 'Create'}</button></div>
        <div className="well scrolltable"><table className="h-table num"><thead><tr><th>Name</th><th>From</th><th className="r">Pop.</th></tr></thead><tbody>
          {rows.map((x) => <tr key={x.character.id} className={x === p ? 'sel' : ''}><td><button type="button" className="namelink" onClick={() => go(x.character.id)}>{x.character.name}</button></td><td>{x.character.source?.name ?? 'Ours'}</td><td className="r">{x.popularity.at(-1)!.value}</td></tr>)}
        </tbody></table></div>
      </section></div>
      <div className="mid">
        {making && <section className="pn"><h3 className="bar">Create a character<small>Your studio owns them</small></h3><div className="sec"><CharacterForm onMade={(id) => { setMaking(false); go(id); }} /></div></section>}
        {!p && !making && <section className="pn"><h3 className="bar">Nobody here yet</h3><div className="sec">
          <p>This is where the heroes and villains people know are kept, with every film they were in and who played them.</p>
          <p>Two ways to start: press Create to make one, or make a film. The characters in a film that lands well can come back in sequels and crossovers.</p></div></section>}
        {p && <section className="pn">
          <h1 className="bar">{p.character.name}<small>{ARCHETYPE_NAMES[p.character.archetype]}{p.character.source && `, ${p.character.source.name}`}</small></h1>
          <div className="sec">
            {p.character.description && <p>{p.character.description}</p>}
            <table className="kv"><tbody>
              <tr><td>Status</td><td>{p.status.status}{died && ` since ${died.filmId ? `‘${died.title}’` : died.title} (${dateLabel(fromAbsWeek(died.week))})`}</td></tr>
              {canSettle && <tr><td>Off screen</td><td><button type="button" className="namelink" title="No film or show tells it. Audiences feel cheated." onClick={() => g.canon((c, s) => settleFate(c, s, p.character.id, p.status.status === 'dead' ? 'alive' : 'dead'))}>{p.status.status === 'dead' ? 'Announce they are alive after all' : 'Announce their death'}</button></td></tr>}
              <tr><td>Rights</td><td>{rightsNote(ctx, save, p.character.id)}</td></tr>
              <tr><td>Playing age</td><td>{p.character.playingAge.min}–{p.character.playingAge.max}</td></tr>
              {p.character.traits.length > 0 && <tr><td>Traits</td><td>{p.character.traits.join(', ').replaceAll('_', ' ')}</td></tr>}
              {(traits.length > 0) && <tr><td>First seen</td><td>{traits.map((t) => <div key={t.name}>{t.name}, {t.year} <span className={t.free ? 'good' : 'sub'}>{t.free ? 'free to all' : t.freeFrom ? `owned until ${t.freeFrom}` : 'owned'}</span></div>)}</td></tr>}
              {bonds.length > 0 && <tr><td>With others</td><td>{bonds.map((b) => <div key={b.with}>{BOND[b.kind] ?? b.kind} <button type="button" className="namelink" onClick={() => go(b.with)}>{b.name}</button>{b.title && <span className="sub"> since ‘{b.title}’</span>}</div>)}</td></tr>}
              {best && <tr><td>Best received</td><td>{person(best.personId, best.name)}, audiences {best.audience}</td></tr>}
            </tbody></table>
          </div>
        </section>}
        {p && <section className="pn"><h3 className="bar">Films<small>{p.films.length}</small></h3>
          <div className="well scrolltable">{p.films.length ? <table className="h-table num"><thead><tr><th>Year</th><th>Film</th><th>Played by</th><th>Part</th><th className="r">Worldwide</th><th className="r">Critics</th><th className="r">Audience</th></tr></thead><tbody>
            {p.films.map((x) => <tr key={`${x.film.id}${x.personId}`}><td>{x.film.year}</td><td><b>{x.film.title}</b></td><td>{person(x.personId, x.name)}</td><td>{x.role.replace('_', '-')}</td><td className="r">{money(worldwide(x.film))}</td><td className="r">{x.film.criticScore}</td><td className="r">{x.film.audienceScore}</td></tr>)}
          </tbody></table> : <p className="story">Never on screen. Put them in a film from the casting step.</p>}</div></section>}
        {seasons.length > 0 && <section className="pn"><h3 className="bar">Television<small>{seasons.length}</small></h3><div className="well">{seasons.map((e) => <div key={e.id} className="story"><b>{e.title}</b> <span className="sub">{dateLabel(fromAbsWeek(e.week))}</span></div>)}</div></section>}
      </div>
      {p && <div className="side">
        <section className="pn"><h3 className="bar">Played by</h3><div className="sec">{p.players.length ? p.players.map((x) => { const a = ctx.db.actors[x.personId]; return <div key={x.personId || x.name} className="row charwho">{a && <Portrait person={a} size={40} />}<span>{person(x.personId, x.name)}<em className="sub"> {x.films} film{x.films === 1 ? '' : 's'}, audiences {x.audience}{((v) => v && <> · {v.value >= 40 ? 'fans love them in it' : v.value >= 0 ? 'fans accept them' : v.value > -40 ? 'fans aren\'t convinced' : 'fans want someone else'}</>)((save.verdicts ?? []).filter((v) => v.characterId === p.character.id && v.personId === x.personId).at(-1))}</em></span></div>; }) : <p className="sub">Nobody yet.</p>}</div></section>
        {promises.length > 0 && <section className="pn"><h3 className="bar">Promises to audiences<small>{promises.filter((x) => x.state === 'open').length} open</small></h3><div className="well">{promises.map((x) => (
          <div key={x.id} className="story"><b>‘{x.title}’</b> <span className={x.state === 'kept' ? 'good' : x.state === 'broken' ? 'bad' : ''}>{x.state === 'kept' ? `kept by ‘${x.by}’` : x.state === 'broken' ? 'let go' : `until ${dateLabel(fromAbsWeek(x.due))}`}</span>
            <div className="sub">{x.text}.{x.state === 'open' && !promisePeople(save, x).length && ' Keep a character from its results page to continue it.'}</div></div>))}</div></section>}
        {calls.length > 0 && <section className="pn"><h3 className="bar">Fans and our castings<small>{record.settled > 0 && `right ${record.right} of ${record.settled} times`}</small></h3><div className="well">{calls.map((c) => <div key={c.filmId} className="story"><b>‘{c.title}’</b><div className="sub"><FanArgument fan={c} right={c.right} character={p.character.name} /></div></div>)}</div></section>}
        <section className="pn"><h3 className="bar">Popularity<small>information only</small></h3><div className="well scrolltable"><table className="kv"><tbody>{[...p.popularity].reverse().map((x) => <tr key={x.year}><td>{x.year}</td><td className="h-bar-cell"><span className="popbar"><i style={{ width: `${x.value}%` }} /></span> {x.value}</td></tr>)}</tbody></table></div></section>
      </div>}
    </div>
  );
}
