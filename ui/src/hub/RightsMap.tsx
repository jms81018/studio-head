import { useMemo, useState } from 'react';
import { dealKinds, fromAbsWeek, holderView, holderWord, rightsAsk, rightsDealsOn, rightsProblem, sharer, versionsOf, versionsOn, goingPublic, publicYear, rightsMap, workPopularity, type RightsAnswer, type RightsTerms, type RightsRow } from '../../../engine';
import { ctxOf, useGame } from '../game/store';
import { dateLabel, money } from '../game/format';
import { StudioLink } from './Industry';

const KIND: Record<string, string> = { owned: 'owned', license: 'license', option: 'option', shared: 'shared deal', loan: 'on loan', coproduction: 'co-production', distribution: 'releases only' };
const FILTERS = { all: 'Everything', mine: 'Ours', rivals: 'Held by rivals', open: 'Nobody has the film rights', ending: 'Ending within two years', free: 'Public domain' } as const;
const WHAT: Record<string, string> = { comic_series: 'Comic', novel: 'Novel', novel_series: 'Novels', game: 'Game', true_story: 'True story', play: 'Play', film: 'Film', tv_series: 'TV series', toy_line: 'Toys', original: 'Original' };

/** Who holds what, when it ends, and what is about to belong to everyone. */
export function RightsMap() {
  const g = useGame();
  const ctx = ctxOf(g)!, save = g.save!;
  const [filter, setFilter] = useState<keyof typeof FILTERS>('all');
  const [q, setQ] = useState('');
  const [ask, setAsk] = useState('');
  const deals = rightsDealsOn(ctx, save);
  const year = save.date.year;
  const rows = useMemo(() => rightsMap(ctx, save, g.world.films), [ctx, save, g.world]);
  const soon = useMemo(() => goingPublic(ctx, save), [ctx, save]);
  const span = ctx.cfg.rights.versions.window;
  const versions = useMemo(() => (versionsOn(ctx, save) ? rows.filter((r) => r.free).map((r) => ({ name: r.property.name, films: versionsOf(ctx, save, g.world, r.property, span).free })).filter((x) => x.films.length) : []), [ctx, save, g.world, rows, span]);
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
        <input className="search wide" placeholder="Find a work, owner or character" aria-label="Find a work, owner or character" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={filter} aria-label="Show" onChange={(e) => setFilter(e.target.value as keyof typeof FILTERS)}>{Object.entries(FILTERS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <span className="sub">{shown.length} of {rows.length}</span>
      </div>
      <div className="rightscols">
        <section className="pn"><h3 className="bar">Who holds what</h3><div className="well"><table className="h-table num">
          <thead><tr><th>Work</th><th>Owner</th><th>Film rights</th><th>Ends</th><th>Other rights</th><th className="r">Films</th><th>Public domain</th></tr></thead>
          <tbody>{shown.map((r) => (
            <tr key={r.property.id} className={r.mine ? 'you' : ''}>
              <td><b>{r.property.name}</b><div className="sub">{WHAT[r.property.kind]}, {r.property.firstYear}{r.property.characters.map((c) => ctx.db.characters[c]).filter((c) => c && c.name !== r.property.name).slice(0, 3).map((c) => <span key={c!.id}>, <button type="button" className="namelink" onClick={() => g.setView({ kind: 'characters', characterId: c!.id })}>{c!.name}</button></span>)}</div></td>
              <td>{r.holderIsStudio ? <StudioLink id={r.property.holderId} short /> : r.holder}{deals && !rightsProblem(ctx, save, r.property, g.world) && <div><button type="button" className="namelink" onClick={() => setAsk(r.property.id)}>Make an offer</button></div>}</td>
              <td>{film(r).length ? film(r).map((x) => <div key={x.grant.key}><StudioLink id={x.grant.studioId} short />{x.grant.kind !== 'license' && ` (${KIND[x.grant.kind]})`}{x.grant.unclear && <b title={x.grant.source ?? 'The sources disagree'}> ?</b>}</div>) : r.free ? 'Anyone' : r.holderIsStudio ? 'The owner' : 'Nobody'}</td>
              <td className={ending(r) ? 'bad' : ''}>{film(r).map((x) => <div key={x.grant.key}>{x.end ? `End of ${x.end.year}` : 'Open'}{x.grant.films !== undefined && <div className="sub">{x.grant.films - x.grant.made!.length} of {x.grant.films} {x.grant.media.includes('television') ? 'shows' : 'films'} left</div>}{x.end?.why === 'unused' && <div className="sub">unless a film shoots</div>}</div>)}</td>
              <td>{r.grants.filter((x) => !film(r).includes(x)).map((x) => <div key={x.grant.key}><StudioLink id={x.grant.studioId} short /> <span className="sub">{x.grant.kind === 'distribution' ? KIND.distribution : x.grant.media.join(', ')}{x.end ? `, to ${x.end.year}` : ''}</span></div>)}</td>
              <td className="r">{r.films || '—'}</td>
              <td>{r.free ? <b className="good">Free</b> : save.settings?.publicDomain === 'freeze' ? 'Frozen' : r.freeFrom && r.freeFrom - year <= 60 ? r.freeFrom : 'Far off'}</td>
            </tr>))}</tbody>
        </table>{!shown.length && <p className="story">Nothing here.</p>}</div></section>
        <div>{(!!save.rightsOffers?.length || !!save.auctions?.length) && <section className="pn rightsoffer"><h3 className="bar">On the table</h3><div className="sec">
          {(save.rightsOffers ?? []).map((o) => <div key={o.id} className="demand"><p><StudioLink id={o.studioId} short /> offers <b>{money(o.fee)}</b> to {o.buy ? 'own' : 'make one film from'} <b>{ctx.db.properties[o.propertyId]?.name}</b>{o.buy && ' for good'}. Answer by {dateLabel(fromAbsWeek(o.by))}.</p>
            <div className="row"><button type="button" className="primary" onClick={() => g.answerRights(o.id, true)}>Take {money(o.fee)}</button><button type="button" onClick={() => g.answerRights(o.id, false)}>Refuse</button></div></div>)}
          {(save.auctions ?? []).map((a) => <p key={a.propertyId}>Our bid of <b>{money(a.fee)}</b> for <b>{ctx.db.properties[a.propertyId]?.name}</b> is in, against {a.rivals.map((s) => ctx.db.studios[s]?.shortName).join(' and ')}. Bids close {dateLabel(fromAbsWeek(a.closes))}.</p>)}
        </div></section>}
        {deals && ask && <OfferBox key={ask} id={ask} close={() => setAsk('')} />}
        {versions.length > 0 && <section className="pn"><h3 className="bar">Free versions<small>last {span} years</small></h3><div className="well">
          {versions.map((x) => <div key={x.name} className="story"><b>{x.name}</b>{x.films.map((f) => <div key={f.id} className="sub">‘{f.title}’, <StudioLink id={f.studioId} short />, {f.year}. Audiences {f.audienceScore}.</div>)}</div>)}
        </div></section>}
        <section className="pn"><h3 className="bar">Going public<small>next ten years</small></h3><div className="well">
          {soon.map((x) => <div key={x.property.id} className="story"><b>{x.year}: {x.property.name}</b><div className="sub">The {x.property.firstYear} original becomes free to everyone.{x.stillOwned.length > 0 && ` Still owned: ${x.stillOwned.map((t) => `${t.trait}${t.freeFrom ? ` (until ${t.freeFrom})` : ''}`).join('; ')}.`}</div></div>)}
          {!soon.length && <p className="story">{save.settings?.publicDomain === 'freeze' ? `Frozen: nothing new has become free since ${publicYear(save)}.` : 'Nothing in the next ten years.'}</p>}
        </div></section></div>
      </div>
    </div>
  );
}

/** Talks with a holder: terms on top, then what they think of us. */
const DEALS: Record<RightsTerms['kind'], string> = { license: 'License', owned: 'Buy it outright', loan: 'Borrow one character', shared: 'Share the rights', coproduction: 'Make one film together', television: 'Television rights' };
export function OfferBox({ id, close }: { id: string; close: () => void }) {
  const g = useGame();
  const ctx = ctxOf(g)!, save = g.save!, p = ctx.db.properties[id]!, c = ctx.cfg.rights.deals;
  const [t, setT] = useState<Omit<RightsTerms, 'fee'>>(() => {
    const kind = dealKinds(ctx, save, p, g.world)[0] ?? 'license';
    return { kind, films: 1, years: 3, ...(kind === 'loan' && p.characters[0] ? { characterId: p.characters[0] } : {}) };
  });
  const [fee, setFee] = useState(() => Math.round(rightsAsk(ctx, save, g.world, p, t) * 0.9));
  const [said, setSaid] = useState<RightsAnswer | null>(null);
  const [error, setError] = useState('');
  const holder = ctx.db.rights_holders[p.holderId];
  const view = holderView(ctx, save, p.holderId), problem = rightsProblem(ctx, save, p, g.world);
  const other = t.kind === 'loan' || t.kind === 'shared' || t.kind === 'coproduction' ? ctx.db.studios[sharer(ctx, save, p) ?? ''] : undefined;
  const kinds = dealKinds(ctx, save, p, g.world), sh = ctx.cfg.rights.sharing;
  const change = (x: Partial<typeof t>) => { const { characterId: _c, ...base } = { ...t, ...x }, who = x.characterId ?? t.characterId ?? p.characters[0]; const n = { ...base, ...(base.kind === 'loan' && who ? { characterId: who } : {}) }; setT(n); setFee(Math.round(rightsAsk(ctx, save, g.world, p, n) * 0.9)); setSaid(null); };
  return (
    <section className="pn rightsoffer"><h3 className="bar">{p.name}<small>{holder?.name ?? ctx.db.studios[p.holderId]?.name}</small></h3><div className="sec">
      <p>{other ? `This deal is with ${other.shortName}, who ${other.id === p.holderId ? 'own the work' : 'hold the film rights'}. ` : holder && <>What they think of us: <b>{holderWord(view.score).toLowerCase()}</b>, {view.score} of 100. </>}How well the public knows the work: <b>{workPopularity(ctx, save, g.world, p)}</b> of 100.</p>
      {!problem && t.kind !== 'television' && <p className="sub">With the rights you can put its characters in a film: greenlight any script, and press “Change character” when you cast it.{ctx.cfg.characters.pull.enabled && ' Famous characters sell tickets.'}</p>}
      {view.notes.slice(0, 3).map((n, i) => <p key={i} className="sub">{n.text} ({n.by > 0 ? '+' : ''}{n.by}).</p>)}
      {!problem && <>
        <div className="row"><label>Deal <select value={t.kind} onChange={(e) => change({ kind: e.target.value as RightsTerms['kind'] })}>{kinds.map((k) => <option key={k} value={k}>{DEALS[k]}</option>)}</select></label>
          {t.kind === 'loan' && <label>Who <select value={t.characterId} onChange={(e) => change({ characterId: e.target.value })}>{p.characters.map((c) => <option key={c} value={c}>{ctx.db.characters[c]?.name}</option>)}</select></label>}
          {t.kind !== 'owned' && <>{(t.kind === 'license' || t.kind === 'shared') && <label>Films <input type="number" min={1} max={c.films} value={t.films} onChange={(e) => change({ films: Number(e.target.value) })} /></label>}<label>Years <input type="number" min={1} max={c.years} value={t.years} onChange={(e) => change({ years: Number(e.target.value) })} /></label></>}</div>
        <div className="row"><label>Fee, $K <input type="number" min={0} step={5} value={Math.round(fee / 1000)} onChange={(e) => setFee(Number(e.target.value) * 1000)} /></label>
          <button type="button" className="primary" disabled={fee > save.cash || fee <= 0} onClick={() => { try { setSaid(g.offerRights(id, { ...t, fee })); setError(''); } catch (e) { setError((e as Error).message); } }}>Offer {money(fee)}</button></div>
        <p className="sub">{t.kind === 'television' ? 'One show, for as long as it runs. The years are for getting its pilot shot. Film rights are separate.' : t.kind === 'coproduction' ? `One film, and little to pay up front. They pay ${Math.round(ctx.cfg.rights.coproduction.share * 100)}% of what it costs and take ${Math.round(ctx.cfg.rights.coproduction.share * 100)}% of what it earns.` : t.kind === 'loan' ? 'One film, a supporting part or less. They can’t be the lead.' : t.kind === 'shared' ? `Cheaper up front, but they take ${Math.round(sh.share * 100)}% of what each film earns.` : t.kind === 'license' ? 'Each film counts when it is greenlit. Films not greenlit in time are lost, and they will mind.' : 'Ours for good, until it becomes public domain.'}</p></>}
      {said && <p role="status" className={said.says === 'yes' ? 'good' : said.says === 'gone' ? 'bad' : ''}>{said.text}{said.ask !== undefined && <> {said.left === 1 ? <b>Another low offer and they walk away for half a year.</b> : `They will hear ${said.left} more offers.`} <button type="button" onClick={() => setFee(said.ask!)}>Use {money(said.ask)}</button></>}</p>}
      {problem && !said && <p>{problem}</p>}{error && <p role="alert" className="bad">{error}</p>}
      <button type="button" onClick={close}>Close</button>
    </div></section>
  );
}
