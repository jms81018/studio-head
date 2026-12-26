import { StoryLines } from '../play/StoryStep';
import { useMemo, useState } from 'react';
import {
  absWeek, officialOffer, campaignOf, expectedCost, outlookFor, campaignQuote, campaignStarted, fromAbsWeek, hypeMeter, knownRange, normalSpend, personStatsAt, rivalWeeks, tourable, tourPrice, tourProblem,
  trackingFor, trailerWeeksBefore, TRAILER_TIMINGS, type CampaignChange, type SimContext, type TrailerTiming, contractsOn, replaceQuote, standIns, type Production, patternsOn, patternProblem, choiceOf, festivalOptions, festivalsAhead, festivalsOn, editOn, editProblem, trimFor, cutEffect, ratingEffects, contentBeats, storyDraft, setReport, runChoicesOn, type PlatformChoice, type ReleasePattern } from '../../../engine';
import { crowdLevel, dateLabel, money, personName, seasonLabel } from '../game/format';
import { ctxOf, useGame } from '../game/store';
import { OutlookCard } from './OutlookCard';

export const TRAILER_NOTE: Record<TrailerTiming, string> = {
  early: 'Shows the film months ahead. A strong film builds; a weak one is found out.',
  standard: 'With the campaign. The normal choice: no gamble either way.',
  late: 'Hides the film until the last moment. Helps a weak one, wastes a strong one.',
};

const PATTERN_NOTE: Record<ReleasePattern | 'wide', [string, string]> = {
  wide: ['Wide', 'Everywhere on the booked date, as always.'],
  platform: ['A few cities first', 'The reviews come out three weeks early, for about a third of the campaign. Then go wide, stay small or stop. Good reviews lift it; stars and spectacle count for less.'],
  limited: ['Limited', 'A few screens throughout. It needs a quarter of the campaign, and it can’t grow into a hit.'],
};
const CHOICE_NOTE: Record<PlatformChoice, [string, string]> = {
  wide: ['Go wide', 'Spend the rest of the campaign and open everywhere.'],
  small: ['Stay small', 'Grow slowly on word of mouth and keep the rest of the campaign money.'],
  stop: ['Stop here', 'Close it and keep the rest of the campaign money.'],
};

/** The hype meter as a bar with its weekly history behind it. */
export function HypeMeter({ value, history }: { value: number; history: number[] }) {
  const pts = history.length > 1 ? history.map((v, i) => `${(i / (history.length - 1)) * 300},${60 - v * 0.58}`).join(' ') : '';
  return (
    <div className="hype" role="img" aria-label={`Hype ${value} of 100`}>
      <div className="hype-n"><b>{value}</b><span>hype</span></div>
      <svg viewBox="0 0 300 60" preserveAspectRatio="none" aria-hidden="true">
        <line x1="0" x2="300" y1="31" y2="31" className="mid" />
        {pts && <polyline points={pts} vectorEffect="non-scaling-stroke" />}
      </svg>
    </div>
  );
}

/** One film's campaign after greenlight (step 8c): hype, trailer, press tours, spend and date. */
export function CampaignDesk({ productionId }: { productionId: string }) {
  const g = useGame();
  const ctx = ctxOf(g) as SimContext;
  const save = g.save!;
  const p = save.slate.find((x) => x.id === productionId);
  const [draft, setDraft] = useState<CampaignChange>({});
  const [ending, setEnding] = useState(false);
  const weeks = useMemo(() => (p ? rivalWeeks(ctx, save, Math.max(p.schedule.ready, absWeek(save.date)), 30) : []), [ctx.db, save, p]);
  const outlook = useMemo(() => (p && !p.result ? outlookFor(ctx, save, { ...p, overseas: (draft.overseas ?? p.overseas) === 'later' ? 'later' : undefined, pattern: (draft.pattern ?? p.pattern) === 'wide' ? undefined : (draft.pattern ?? p.pattern) as ReleasePattern | undefined, ...(p.platform ? { platform: { ...p.platform, ...(draft.choice ? { choice: draft.choice } : {}) } } : {}), marketing: draft.marketing ?? p.marketing, release: draft.release ?? p.release }, expectedCost(p) - p.marketing + (draft.marketing ?? p.marketing)) : undefined), [ctx.db, save, p, draft]);
  const pattern = draft.pattern ?? p?.pattern ?? 'wide';
  const back = <button className="h-btn ghost" onClick={() => g.setView({ kind: 'hub' })}>Back to the office</button>;
  if (!p || p.result) return <div className="h-greenlight"><div className="h-sheet-head"><h1>The campaign</h1>{back}</div><p>This film has opened.</p></div>;
  const c = campaignOf(p), official = officialOffer(ctx, save, g.world, p);
  const now = absWeek(save.date);
  const started = campaignStarted(save, p);
  const normal = normalSpend(ctx, p);
  const spend = draft.marketing ?? p.marketing;
  const trailer = draft.trailer ?? c.trailer;
  const tour = draft.tour ?? c.tour;
  const release = draft.release ?? p.release;
  const quote = campaignQuote(ctx, save, p, draft);
  const fests = festivalOptions(ctx, save, { ...p, release, pattern: pattern === 'wide' ? undefined : pattern } as Production);
  const set = setReport(ctx, save, p);
  const changed = Object.keys(draft).length > 0;
  const tracking = trackingFor(ctx, save, p);
  const value = hypeMeter(ctx, save, p);
  // The film is already in production, so its date can be anything from its own finish week on.
  const first = Math.max(p.schedule.ready, now + ctx.cfg.hype.moveMinWeeks);
  const dates = [...new Set([absWeek(p.release), ...Array.from({ length: 26 }, (_, i) => first + i)])].sort((a, b) => a - b);
  const tourTotal = tour.reduce((s, id) => s + tourPrice(ctx, p, id), 0);
  return (
    <div className="h-greenlight">
      <div className="h-sheet-head"><h1>The campaign: {p.pitch.script.title}</h1>{back}</div>
      <div className="desk">
        <div>
          {set && <section className="panel">
            <h2>On set <span className="sub">day {set.day} of {set.days}</span></h2>
            <p>{set.quote}</p>
            <p className="sub">{set.behind ? <b className="bad">{set.behind} days lost</b> : 'On schedule'} · {money(set.spent)} spent, {money(set.planned)} planned by now{p.contingency && <> · {money(Math.max(0, p.contingency.held - p.contingency.used))} of the contingency left</>} · the mood is <b className={set.mood === 'poisonous' || set.mood === 'tense' ? 'bad' : set.mood === 'easy' ? 'good' : ''}>{set.mood}</b></p>
          </section>}
          <section className="panel">
            <h2>Hype</h2>
            <HypeMeter value={value} history={c.history} />
            <p className="sub">The trade expects an opening of about {money(tracking.opening)}. 50 is an ordinary film a week from opening.</p>
            {c.lines.length > 0 && (
              <table><tbody>
                {[...c.lines].reverse().slice(0, 8).map((l, i) => (
                  <tr key={i}><td className="sub">{dateLabel(fromAbsWeek(l.week))}</td><td>{l.text}</td><td className={l.points < 0 ? 'bad' : 'good'}>{l.points > 0 ? '+' : ''}{l.points}</td><td className="sub">{l.counts ? 'moves the opening' : 'talk, fades'}</td></tr>
                ))}
              </tbody></table>
            )}
          </section>
          {(official || p.official) && <section className="panel">
            <h2>The official one</h2>
            {p.official ? <p>Sold as the official one, for {money(p.official)}.</p> : official && <><p>Anyone can film ‘{official.property.name}’ now, but only ours can call itself the official one. People’s view of our recent films makes that worth about <b>+{Math.round(official.worth * 100)}%</b> on the opening.</p>
              <button type="button" className="h-btn ghost" disabled={official.cost > save.cash} onClick={() => g.official(p.id)}>Pay {money(official.cost)}</button></>}
          </section>}
          {patternsOn(ctx) && <section className="panel">
            <h2>How it opens</h2>
            {p.platform ? <>
              <p>It is playing in a few cities. Critics gave it <b>{p.platform.criticScore}</b>, audiences <b>{p.platform.audienceScore}</b>. What happens on {dateLabel(p.release)}?</p>
              {(Object.keys(CHOICE_NOTE) as PlatformChoice[]).map((x) => (
                <label key={x} className="opt-row"><input type="radio" name="choice" checked={(draft.choice ?? choiceOf(ctx, p.platform!)) === x} onChange={() => setDraft({ ...draft, choice: x })} />
                  {' '}<b>{CHOICE_NOTE[x][0]}</b> <span className="sub">{CHOICE_NOTE[x][1]}</span></label>
              ))}
            </> : (Object.keys(PATTERN_NOTE) as (ReleasePattern | 'wide')[]).map((x) => {
              const no = x === (p.pattern ?? 'wide') ? undefined : patternProblem(ctx, p, x, now, absWeek(release), started);
              return <label key={x} className="opt-row"><input type="radio" name="pattern" checked={pattern === x} disabled={!!no} onChange={() => setDraft({ ...draft, pattern: x })} />
                {' '}<b>{PATTERN_NOTE[x][0]}</b> <span className="sub">{no ?? PATTERN_NOTE[x][1]}</span></label>;
            })}
          </section>}
          {runChoicesOn(ctx) && <section className="panel">
            <h2>Overseas</h2>
            {([['same', 'Same day', 'Everywhere at once, as always.'], ['later', 'Later', `${ctx.cfg.run.overseas.weeks} weeks after home. A hit gains up to ${Math.round(ctx.cfg.run.overseas.best * 100)}% overseas, a flop loses up to ${Math.round(-ctx.cfg.run.overseas.worst * 100)}%, and the money comes later.`]] as const).map(([x, name, note]) => (
              <label key={x} className="opt-row"><input type="radio" name="overseas" checked={(draft.overseas ?? p.overseas ?? 'same') === x} disabled={started && (p.overseas ?? 'same') !== x} onChange={() => setDraft({ ...draft, overseas: x })} />
                {' '}<b>{name}</b> <span className="sub">{note}</span></label>))}
          </section>}
          {festivalsOn(ctx) && <section className="panel">
            <h2>Festivals <span className="sub">a premiere publishes the reviews early: good ones add hype, bad ones cost it</span></h2>
            {p.festival && <p>{p.festival.state === 'entered' ? <>Entered in the <b>{ctx.db.festivals[p.festival.id]?.name}</b>, {dateLabel(fromAbsWeek(p.festival.week))}.</>
              : p.festival.state === 'passed' ? <>The {ctx.db.festivals[p.festival.id]?.name} passed on it.</>
                : <>It premiered at the <b>{ctx.db.festivals[p.festival.id]?.name}</b>{p.festival.prize ? ` and won the ${ctx.db.festivals[p.festival.id]?.prize}` : ''}. Critics <b>{p.notices?.criticScore}</b>, audiences <b>{p.notices?.audienceScore}</b>.</>}</p>}
            {p.festival?.state !== 'entered' && !p.notices && (fests.length ? <table className="tour"><thead><tr><th /><th>Festival</th><th>Held</th><th>Likes</th><th title="The critic score a film usually needs to be picked. The genres it likes get in with a little less.">Critic score needed</th><th>Fee</th></tr></thead><tbody>
              {fests.map((o) => { const likes = Object.entries(o.festival.tastes).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 3); return (
                <tr key={o.festival.id + o.week} title={o.festival.bio}>
                  <td><input type="checkbox" aria-label={`Enter the ${o.festival.name}`} disabled={!!o.problem} checked={draft.festival === o.festival.id && !o.problem} onChange={() => { const { festival, ...rest } = draft; setDraft(festival === o.festival.id ? rest : { ...rest, festival: o.festival.id }); }} /></td>
                  <td>{o.festival.name}{o.problem && <div className="sub">{o.problem}</div>}</td><td>{dateLabel(fromAbsWeek(o.week))}</td>
                  <td>{likes.map(([id]) => ctx.db.genres[id]?.name.toLowerCase()).join(', ')}</td><td>{o.festival.standard}</td><td>{money(o.fee)}</td>
                </tr>); })}
            </tbody></table> : <p className="sub">None between now and the opening.</p>)}
            {!p.festival && !p.notices && !fests.some((o) => !o.problem) && festivalsAhead(ctx, save, p).map((x) => <p key={x.festival.id} className="sub">To premiere at the {x.festival.name}, {dateLabel(fromAbsWeek(x.week))}, pick an opening weekend after it.</p>)}
          </section>}
          {editOn(ctx) && <EditPanel ctx={ctx} film={p} now={now} />}
          <section className="panel">
            <h2>Trailer</h2>
            {TRAILER_TIMINGS.map((t) => (
              <label key={t} className="opt-row">
                <input type="radio" name="trailer" checked={trailer === t} disabled={c.trailerRan !== undefined} onChange={() => setDraft({ ...draft, trailer: t })} />
                {' '}<b>{t[0]!.toUpperCase() + t.slice(1)}</b> <span className="sub">{trailerWeeksBefore(ctx, t)} weeks before opening. {TRAILER_NOTE[t]}</span>
              </label>
            ))}
            {c.trailerRan !== undefined && <p className="sub">It ran on {dateLabel(fromAbsWeek(c.trailerRan))}.</p>}
          </section>
          <section className="panel">
            <h2>Press tour <span className="sub">the last {ctx.cfg.hype.tour.weeksBefore} weeks before opening</span></h2>
            <table className="tour"><thead><tr><th /><th>Who</th><th>Role</th><th>Charisma</th><th>Draw</th><th>Ego</th><th>Leak risk</th><th>Cost</th></tr></thead><tbody>
              {tourable(p).map((x) => {
                const a = ctx.db.actors[x.personId]!;
                const s = personStatsAt(ctx.cfg, a, save.date, ctx.statChanges);
                const known = (k: 'ego' | 'leakRisk') => { const r = knownRange(ctx.cfg, save.discovered, save.saveSeed, a.id, k, s.hidden[k] ?? 50); return `${r.lo}–${r.hi}`; };
                const problem = tourProblem(ctx, save, p, x.personId);
                const on = tour.includes(x.personId);
                return (
                  <tr key={x.personId}>
                    <td><input type="checkbox" aria-label={`Send ${personName(a)} on tour`} checked={on} disabled={c.tourRan !== undefined || (!!problem && !on)}
                      onChange={() => setDraft({ ...draft, tour: on ? tour.filter((id) => id !== x.personId) : [...tour, x.personId] })} /></td>
                    <td>{personName(a)}{problem && <div className="sub">{problem}</div>}</td><td>{x.role.replace("_", "-")}</td>
                    <td>{Math.round(s.stats.charisma ?? 0)}</td><td>{Math.round(s.stats.draw ?? 0)}</td><td>{known('ego')}</td><td>{known('leakRisk')}</td><td>{money(tourPrice(ctx, p, x.personId))}</td>
                  </tr>
                );
              })}
            </tbody></table>
            <p className="sub">Charisma sells it. A big ego can turn an interview sour, and someone who can't keep a secret may give the plot away, which can hurt or help.</p>
          </section>
          <section className="panel"><h2>The story</h2><StoryLines ctx={ctx} film={p} /></section>
        </div>
        <aside className="sheet panel">
          <h2>Spend</h2>
          <div className="row"><b>{money(spend)}</b><span className="sub">normal for this film: {money(pattern === 'limited' ? normal * ctx.cfg.patterns.limited.marketing : normal)}</span></div>
          <input className="wide" type="range" aria-label="Campaign spend" min={started ? p.marketing : 0} max={Math.max(normal * 3, p.marketing)} step={Math.max(1, Math.round(normal / 20))} value={spend}
            onChange={(e) => setDraft({ ...draft, marketing: Number(e.target.value) })} />
          <p className="sub">{started ? 'The campaign is running: you can add to it, not take it back.' : `Paid when the campaign starts, ${ctx.cfg.studioSim.marketingWeeksBefore} weeks before opening.`}</p>
          <h2>Opening weekend</h2>
          <select aria-label="Release date" value={absWeek(release)} onChange={(e) => setDraft({ ...draft, release: fromAbsWeek(Number(e.target.value)) })}>
            {dates.map((w) => {
              const d = fromAbsWeek(w);
              const info = weeks.find((x) => absWeek(x.date) === w);
              return <option key={w} value={w}>{dateLabel(d)}{info ? ` · ${seasonLabel(info.season)}, ${crowdLevel(info.crowding)}` : ''}{w === absWeek(p.release) ? ' (booked)' : ''}</option>;
            })}
          </select>
          <p className="sub">Post-production ends {dateLabel(fromAbsWeek(p.schedule.ready))}.</p>
          <table className="kv"><tbody>
            {quote.dueNow > 0 && <tr><td>Due now</td><td>{money(quote.dueNow)}</td></tr>}
            {quote.wasted > 0 && <tr><td>Campaign money wasted</td><td className="bad">{money(quote.wasted)}</td></tr>}
            {tourTotal > 0 && c.tourRan === undefined && <tr><td>Tour, paid when it starts</td><td>{money(tourTotal)}</td></tr>}
          </tbody></table>
          {outlook && <><h2>Outlook</h2><OutlookCard o={outlook} note={changed ? 'With the changes above.' : 'Moves as you change the spend or the date.'} /></>}
          {quote.problems.map((x) => <p key={x} className="bad">{x}</p>)}
          <button className="primary" disabled={!changed || quote.problems.length > 0} onClick={() => { g.changeCampaign(p.id, draft); setDraft({}); }}>Confirm changes</button>
          {contractsOn(ctx) && now < p.schedule.wrap && <ReplaceSomeone key={p.id} film={p} />}
          <h2>Shelve it</h2>
          {ending ? (
            <p><span className="bad">The {money(p.costs.script + p.costs.production + p.costs.fees)} spent on it is gone</span>, except any contingency left. It will never open.{' '}
              <button onClick={() => { g.shelve(p.id); g.setView({ kind: 'hub' }); }}>Yes, shelve the film</button> <button onClick={() => setEnding(false)}>Keep it</button></p>
          ) : <button onClick={() => setEnding(true)} title="Cancel the film before it opens">Shelve this film…</button>}
        </aside>
      </div>
    </div>
  );
}

const by = (n: number) => (n ? `${n > 0 ? '+' : '−'}${Math.abs(n)}` : 'no change');

/** After the test screening: whose cut opens, and cutting for a milder rating. Nothing here can be taken back. */
function EditPanel({ ctx, film: p, now }: { ctx: SimContext; film: Production; now: number }) {
  const g = useGame(), problem = editProblem(ctx, p, now);
  if (problem && !p.cut && !p.trimmed) return null;
  const trim = p.trimmed ? undefined : trimFor(ctx, p), who = personName(ctx.db.directors[p.directorId]!);
  const effects = (content: Production['content']) => ratingEffects(ctx, ctx.db.genres[p.pitch.script.genre]!, ctx.db.studios[g.save!.studioId]!, content, contentBeats(ctx, p.beatIds, p.story, () => storyDraft(ctx, p.pitch.script)), p.release.year);
  const was = effects(p.content), fx = trim && effects(trim.content), draw = (e: typeof was) => e.reach * (1 + e.brandPct / 100);
  return (
    <section className="panel">
      <h2>The edit <span className="sub">optional, and final: do nothing and the cut you screened is the one that opens</span></h2>
      {(['director', 'studio'] as const).map((cut) => { const e = cutEffect(ctx, p, cut); return (
        <p key={cut}><button className="h-btn ghost" disabled={!!problem || !!p.cut} onClick={() => g.edit(p.id, { cut })}>{cut === 'director' ? 'The director’s cut' : 'The studio’s cut'}</button>
          {' '}{p.cut === cut ? <b>This is the one that opens. </b> : null}<span className="sub">Critics {by(e.critics)}, audiences {by(e.audience)}.{cut === 'studio' && ` ${who} won’t work with us for ${Math.round(ctx.cfg.production.depth.edit.studio.sourWeeks / 52 * 10) / 10} years.`}</span></p>); })}
      {p.trimmed && <p>Scenes were cut for the rating.</p>}
      {trim && fx && !problem && <p><button className="h-btn ghost" onClick={() => g.edit(p.id, { trim: true })}>Cut scenes for {trim.rating.startsWith('R') || trim.rating.startsWith('N') ? 'an' : 'a'} {trim.rating}</button>
        {' '}<span className="sub">Opening {by(Math.round((draw(fx) / draw(was) - 1) * 100))}{Math.round((draw(fx) / draw(was) - 1) * 100) !== 0 && '%'}, a slightly weaker film{fx.fanPenalty > was.fanPenalty && `, and fans miss the ${fx.fanShort.join(' and ')}: audiences −${fx.fanPenalty - was.fanPenalty}`}.</span></p>}
    </section>
  );
}

/** Swap the director or one of the cast before the wrap: what it costs, and who is free. */
function ReplaceSomeone({ film: p }: { film: Production }) {
  const g = useGame();
  const ctx = ctxOf(g) as SimContext, save = g.save!;
  const [who, setWho] = useState('');
  const [to, setTo] = useState('');
  const people = [p.directorId, ...p.cast.map((c) => c.personId)];
  const role = (id: string) => (id === p.directorId ? 'director' : p.cast.find((c) => c.personId === id)!.role.replace('_', '-'));
  const name = (id: string) => personName((ctx.db.actors[id] ?? ctx.db.directors[id])!);
  const options = useMemo(() => (who ? standIns(ctx, save, p, who).slice(0, 25) : []), [ctx.db, save, p, who]);
  const q = who ? replaceQuote(ctx, save, p, who, to || undefined) : undefined;
  return (
    <>
      <h2>Replace someone</h2>
      <select aria-label="Who leaves" value={who} onChange={(e) => { setWho(e.target.value); setTo(''); }}><option value="">Nobody</option>{people.map((id) => <option key={id} value={id}>{name(id)}, {role(id)}</option>)}</select>
      {who && <select aria-label="Who steps in" value={to} onChange={(e) => setTo(e.target.value)}><option value="">Who steps in?</option>{options.map((o) => { const x = 'director' in o ? o.director : o.actor; return <option key={x.id} value={x.id}>{personName(x)}, {'director' in o ? `suits it ${o.execution}` : `fit ${o.fit}, draw ${Math.round(o.stats.draw!)}`}</option>; })}</select>}
      {q && to && <>
        <table className="kv"><tbody>
          <tr><td>Their settlement</td><td>{money(q.settlement)}</td></tr><tr><td>The new fee</td><td>{money(q.fee)}</td></tr>
          {q.reshoot > 0 && <tr><td>Scenes shot again</td><td>{money(q.reshoot)}</td></tr>}
          <tr><td>Due now</td><td><b>{money(q.due)}</b></td></tr><tr><td>Weeks lost</td><td>{q.weeks}</td></tr>
        </tbody></table>
        {q.problems.map((x) => <p key={x} className="bad">{x}</p>)}
        <button type="button" disabled={q.problems.length > 0} onClick={() => { g.replace(p.id, who, to); setWho(''); setTo(''); }}>Replace {name(who)}</button>
      </>}
    </>
  );
}
