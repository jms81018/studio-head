import { useOptions } from '../game/options';
import { useEffect, useMemo, useRef, useState } from 'react';
import { heatZone, openingStory, personStatsAt, type OpeningStory, type RecordNote } from '../../../engine';
import { dateLabel, money, personName } from '../game/format';
import { openingKey, useSeen } from '../game/seen';
import { ctxOf, gameOf, useGame } from '../game/store';
import { starOf, studioShort } from './Hub';
import { OutlookCard } from './OutlookCard';
import { FightBanner, RecordBanner, type TapeRow } from '../design/Banner';
import { RecordPoster } from '../design/art';
import { useSkin } from '../design/theme';

const STAGES = ['Friday night', 'The reviews', 'The weekend', 'The fallout'] as const;
const REVIEWS_SHOWN = 6;
const STAT: Record<string, string> = { draw: 'draw', range: 'range', charisma: 'charisma', action: 'action', comedy: 'comedy', drama: 'drama', vision: 'vision', craft: 'craft' };
const SCOPE = { 'all time': 'All-time', genre: 'Genre', studio: 'Studio' } as const;
const KIND: Record<string, string> = { opening: 'opening weekend', critic: 'reviews', audience: 'audience score' };

/** Counts up to `steps`, one beat at a time; `finish` jumps to the end. Still for players who ask for less motion. */
function useBeats(steps: number, delay: (step: number) => number, key: string) {
  const asked = useOptions((o) => o.still);
  const still = useMemo(() => asked || matchMedia('(prefers-reduced-motion: reduce)').matches, [asked]);
  const [at, setAt] = useState({ key, n: still ? steps : 0 });
  const n = at.key === key ? at.n : still ? steps : 0;
  useEffect(() => {
    if (n >= steps) return;
    const t = setTimeout(() => setAt({ key, n: n + 1 }), delay(n));
    return () => clearTimeout(t);
  }, [n, steps, key]);
  return { n, done: n >= steps, finish: () => setAt({ key, n: steps }) };
}

/**
 * Opening weekend as a main event, in four stages the player steps through: Friday's estimate and the exit polls,
 * the reviews, the weekend against the rival, and the fallout. The words for the crowd meter come from the era skin.
 */
export function OpeningEvent({ productionId }: { productionId: string }) {
  const g = useGame();
  const ctx = ctxOf(g)!;
  const game = gameOf(g)!;
  const skin = useSkin();
  const p = game.play.slate.find((x) => x.id === productionId);
  const r = p?.result;
  const story = useMemo(() => openingStory(g.base!, game, productionId), [g.base, g.save, g.world, productionId]);
  const [stage, setStage] = useState(0);
  const next = useRef<HTMLButtonElement>(null);
  const lit = story ? Math.round(story.crowd / 5) : 0;
  const steps = [lit + 3, Math.min(REVIEWS_SHOWN, r?.reviews.length ?? 0) + 2, 3, 0][stage]!;
  const beat = useBeats(steps, (n) => (stage === 0 ? (n === 0 ? 900 : n > 1 && n <= lit + 1 ? 60 : 500) : stage === 1 ? 600 : stage === 2 ? 900 : 350), `${productionId}:${stage}`);
  useEffect(() => { next.current?.focus({ preventScroll: true }); }, [stage]);
  // Each stage starts at the top, whatever was scrolled before.
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => { body.current?.scrollTo(0, 0); }, [stage]);
  const see = useSeen((x) => x.see);
  useEffect(() => { if (r) see(openingKey(game.play.saveSeed, productionId)); }, [productionId, !!r]);

  if (!p || !r || !story || !skin) return null;
  const studio = ctx.db.studios[game.play.studioId]!;
  const e = skin.event;
  const leads = p.cast.filter((c) => c.role === 'lead' || c.role === 'voice').map((c) => ctx.db.actors[c.personId]!).filter(Boolean);
  const rv = story.rival;
  const rLead = rv && starOf(ctx, game.play, rv.film);
  const lead = leads[0];
  // Draw as it stood going in; the fallout shows where it went.
  const draw = (a: typeof lead) => (a ? story.stars.find((x) => x.personId === a.id && x.stat === 'draw')?.from ?? Math.round(personStatsAt(ctx.cfg, a, p.release, ctx.statChanges).stats.draw!) : '—');
  const known = stage > 2 || (stage === 2 && beat.n >= 2);
  const rows: TapeRow[] = [
    [known ? money(r.boxOffice.openingWeekend) : '…', 'Opened to', rv ? (known ? money(rv.film.opening) : '…') : '–'],
    [money(story.tracking.opening), 'Tracking', rv ? money(rv.tracking) : '–'],
    [draw(lead), 'Star draw', rv ? draw(rLead) : '–'],
    [stage > 1 || (stage === 1 && beat.done) ? `${r.criticScore} / ${r.audienceScore}` : '…', 'Critics / audiences', rv ? (stage > 1 ? `${rv.film.criticScore} / ${rv.film.audienceScore}` : '…') : '–'],
  ];
  const fell = stage === 3 ? story.records[0] : undefined;
  const finished = game.play.films.find((f) => f.id === p.id);
  const last = stage === STAGES.length - 1;
  const go = () => (beat.done ? setStage(stage + 1) : beat.finish());

  return (
    <div className={`ev${last ? ' ev-last' : ''}`} role="dialog" aria-label={`${e.title}: ${p.pitch.script.title}`}>
      <ol className="ev-stages">
          {STAGES.map((s, i) => <li key={s} className={i === stage ? 'on' : i < stage ? 'done' : ''} aria-current={i === stage ? 'step' : undefined}>{i < stage ? <button type="button" onClick={() => setStage(i)}>{s}</button> : s}</li>)}
        </ol>
      <div className="ev-in" ref={body} onClick={() => !beat.done && beat.finish()}>
        {fell
          ? <RecordBanner kick={`${SCOPE[fell.scope]} record, ${KIND[fell.kind]}`} title={p.pitch.script.title} figure={fell.kind === 'opening' ? money(fell.value) : String(fell.value)} star={lead} year={p.release.year}>
              Past {fell.old.title}, which held it from {fell.old.year} with {fell.kind === 'opening' ? money(fell.old.value) : fell.old.value}.
            </RecordBanner>
          : <FightBanner kick={`Opening weekend · ${dateLabel(p.release)}`} year={p.release.year} rows={rows}
              us={{ title: p.pitch.script.title, studio: studio.name, star: lead }} them={rv && { title: rv.film.title, studio: studioShort(ctx, rv.film.studioId), star: rLead, poster: <RecordPoster film={rv.film} db={ctx.db} studio={studioShort(ctx, rv.film.studioId)} /> }} />}
        <div className="ev-body">
        <section className="ev-stage" aria-live="polite" key={stage}>
          {stage === 0 && <Friday story={story} n={beat.n} lit={lit} />}
          {stage === 1 && <Reviews reviews={r.reviews.slice(0, REVIEWS_SHOWN)} critics={r.criticScore} audiences={r.audienceScore} n={beat.n} />}
          {stage === 2 && <Weekend story={story} n={beat.n} title={p.pitch.script.title} opening={r.boxOffice.openingWeekend} studioName={studio.shortName} />}
          {stage === 3 && <Fallout story={story} />}
        </section>
        </div>
      </div>
      <div className="ev-actions">
        <button type="button" className="big" onClick={() => g.setView({ kind: 'hub' })}>Back to the office</button>
        {last && finished?.id && <button type="button" className="big" onClick={() => g.setView({ kind: 'results', filmId: finished.id! })}>Final results</button>}
        {!last && <button type="button" ref={next} className="go big" onClick={go}>{beat.done ? `Next: ${STAGES[stage + 1]!.toLowerCase()}` : 'Skip ahead'}</button>}
      </div>
    </div>
  );
}

function Friday({ story, n, lit }: { story: OpeningStory; n: number; lit: number }) {
  const skin = useSkin()!;
  const zone = skin.heatZones[heatZone(story.crowd)]!;
  const meter = Math.max(0, n - 1);
  const all = n >= lit + 2;
  return (
    <div className="ev-under">
      <div className="ev-meter">
        <h3>The Friday estimate</h3>
        <div className="ev-figs">
          <div>Friday<b>{n > 0 ? money(story.ours.friday) : '…'}</b></div>
          <div>On pace for<b>{n > 0 ? money(story.ours.projected) : '…'}</b></div>
          {story.theirs && <div>Their Friday<b>{n > 0 ? money(story.theirs.friday) : '…'}</b></div>}
        </div>
        <p className="ev-note">An early count from Friday's tills. Tracking said {money(story.tracking.opening)}; the weekend can still move it.</p>
      </div>
      <div className="ev-feud">
        <h3>{skin.event.meterLabel}: <b>{all ? zone.name : '…'}</b></h3>
        <div className="ev-vu" aria-label={`${skin.event.meterLabel} ${story.crowd} of 100`}>
          {Array.from({ length: 20 }, (_, i) => <i key={i} className={i < Math.min(meter, lit) ? 'on' : ''} style={{ color: skin.heatZones[Math.min(4, Math.floor(i / 4))]!.color }} />)}
        </div>
        <div className="ev-vu-l">{skin.heatZones.map((z) => <span key={z.name}>{z.name}</span>)}</div>
        <p className={`ev-exit ${all ? '' : 'wait'}`}><b>{story.exitGrade}</b><span>from the exit polls. {story.told?.talk ?? story.exitLine}</span></p>
      </div>
    </div>
  );
}

function Reviews({ reviews, critics, audiences, n }: { reviews: { criticId: string; score: number; quote: string; name: string; outlet: string }[]; critics: number; audiences: number; n: number }) {
  const all = n > reviews.length;
  return (
    <>
      <div className="ev-reviews">
        {reviews.map((v, i) => (
          <div key={v.criticId} className={`ev-review ${v.score < 50 ? 'bad' : ''} ${n > i ? '' : 'wait'}`}><b>{v.score}</b>“{v.quote}” <span className="by">— {v.name}, {v.outlet}</span></div>
        ))}
      </div>
      <div className="ev-figs mid">
        <div>Critics<b>{all ? critics : '…'}</b></div>
        <div>Audiences<b>{all ? audiences : '…'}</b></div>
        <div className="wide">{all && (Math.abs(critics - audiences) >= 15 ? (critics > audiences ? 'The critics like it more than the crowd does.' : 'The crowd likes it more than the critics do.') : critics >= 65 ? 'Critics and crowds agree: go.' : critics >= 45 ? 'Critics and crowds agree: it’s fine.' : 'Critics and crowds agree: stay home.')}</div>
      </div>
    </>
  );
}

function Weekend({ story, n, title, opening, studioName }: { story: OpeningStory; n: number; title: string; opening: number; studioName: string }) {
  const skin = useSkin()!;
  const g = useGame();
  const db = ctxOf(g)!.db;
  const rv = story.rival;
  const top = Math.max(1, opening, rv?.film.opening ?? 0, story.tracking.opening);
  const won = rv ? opening >= rv.film.opening : true;
  const beatTracking = opening >= story.tracking.opening;
  const vs = Math.round((opening / Math.max(1, story.tracking.opening) - 1) * 100);
  const stamp = rv ? (won ? `${studioName} takes the weekend` : `${rv.film.title} wins the weekend`) : beatTracking ? 'Beat the tracking' : 'Under the tracking';
  const row = (label: string, value: number, projected: number | undefined, away = false) => (
    <div className={`ev-race${away ? ' away' : ''}`}>
      <span>{label}</span>
      <span className="track"><i style={{ width: `${n >= 2 ? (100 * value) / top : n >= 1 ? (70 * (projected ?? value)) / top : 0}%` }} /></span>
      <b>{n >= 2 ? money(value) : '…'}</b>
      <em>{projected !== undefined && `Friday said ${money(projected)}`}</em>
    </div>
  );
  return (
    <div className="ev-under">
      <div className="ev-meter">
        <h3>The weekend</h3>
        {row(title, opening, story.ours.projected)}
        {rv && row(rv.film.title, rv.film.opening, story.theirs?.projected, true)}
        <div className="ev-figs">
          <div>Against tracking<b>{n >= 2 ? `${vs >= 0 ? '+' : '−'}${Math.abs(vs)}%` : '…'}</b></div>
          <div>On the chart<b>{n >= 2 ? (story.rank ? `No. ${story.rank}` : 'Off it') : '…'}</b></div>
        </div>
        <div className={`ev-winner ${n >= 3 ? '' : 'wait'}`}><span className={`stamp${won && opening >= story.tracking.opening * 0.85 ? '' : ' lost'}`}>{stamp}</span></div>
      </div>
      {story.feud && story.feud.bouts.length > 0 ? (
        <div className="ev-feud">
          <h3>{skin.event.feudLabel}</h3>
          {n >= 2 ? <>
            <p>{studioName} vs {db.studios[story.feud.rivalId]?.shortName}: <b>{story.feud.wins}–{story.feud.losses}</b> in head-to-head openings.</p>
            {story.feud.bouts.slice(0, 4).map((b) => <div key={`${b.year}-${b.week}`} className="ev-bout"><em>{b.year}</em><span>{b.ours} vs {b.theirs}</span><span className={b.won ? 'w' : 'l'}>{b.won ? 'W' : 'L'}</span></div>)}
          </> : <p>Counting…</p>}
        </div>
      ) : (
        <div className="ev-feud">
          <h3>What moved it</h3>
          {story.tracking.parts.slice(0, 5).map((x) => <div key={x.label} className="ev-bout"><em>{x.value > 0 ? '+' : ''}{x.value}</em><span>{x.label}</span><span /></div>)}
        </div>
      )}
    </div>
  );
}

/** All of it at once: nothing here waits for a drum roll. */
function Fallout({ story }: { story: OpeningStory }) {
  const g = useGame();
  const db = ctxOf(g)!.db;
  const mark = (r: RecordNote, v: number) => (r.kind === 'opening' ? money(v) : v);
  const o = story.outlook;
  const d = story.director;
  return (
    <>
    {o && <div className="ev-money">
      <div>
        <h3>{o.profit.mid < 0 ? 'Projected loss' : 'Projected profit'}</h3>
        <b className={`ev-sum ${o.profit.mid < 0 ? 'l' : 'w'}`}>{o.profit.mid < 0 ? '−' : '+'}{money(Math.abs(o.profit.mid))}</b>
        <p>On {money(o.cost)} spent, once ticket, home video and TV money is all in.</p>
      </div>
      <div><h3>The rest of the run</h3><OutlookCard o={o} night /></div>
      <div className="ev-chair"><h3>The chairman</h3><p>{story.chairman}</p></div>
    </div>}
    <div className="ev-falls">
      <div className="ev-fall">
        <h3>The stars and the director</h3>
        {story.stars.length ? story.stars.slice(0, 6).map((s) => {
          const who = db.actors[s.personId] ?? db.directors[s.personId];
          const up = s.to > s.from;
          return <div key={s.personId + s.stat} className="ev-move"><span className={up ? 'w' : 'l'}>{up ? '▲' : '▼'}</span><span>{who ? personName(who) : 'Someone'}<em>{STAT[s.stat] ?? s.stat}{s.fee && money(s.fee.from) !== money(s.fee.to) && `; asks ${money(s.fee.to)}, was ${money(s.fee.from)}`}</em></span><b>{s.from} → {s.to}</b></div>;
        }) : <p>No star's standing moved.</p>}
        {d && db.directors[d.personId] && <p><b>{personName(db.directors[d.personId]!)}</b> {d.films === 0 ? `earned reviews of ${d.critic}. We have no earlier film of theirs on record.` : `earned reviews of ${d.critic}, against ${d.average} on average before. ${d.place === 1 ? 'Their best yet.' : d.place > d.films ? 'Their worst yet.' : `No. ${d.place} of their ${d.films + 1} films.`}`}</p>}
      </div>
      <div className="ev-fall">
        <h3>The record book</h3>
        {story.records.length ? story.records.map((r) => (
          <p key={r.kind}><b className="w">{r.scope === 'all time' ? 'All-time' : r.scope === 'genre' ? 'Genre' : 'Studio'} best, {KIND[r.kind]}:</b> {mark(r, r.value)}, past ‘{r.old.title}’ ({mark(r, r.old.value)}, {r.old.year}).</p>
        )) : !story.people.length && <p>No records fell.</p>}
        {story.people.slice(0, 4).map((x) => <p key={x.id + x.text}><b className={x.tone === 'good' ? 'w' : ''}>{x.who}</b> {x.tone === 'good' ? x.text : `is ${x.text}`}.</p>)}
      </div>
      <div className="ev-fall">
        <h3>The board</h3>
        {story.board.length ? <>
          {story.board.map((b) => <p key={b.goal}><b className={b.tone === 'good' ? 'w' : b.tone === 'bad' ? 'l' : ''}>{b.tone === 'good' ? '✓' : b.tone === 'bad' ? '✗' : '•'}</b> {b.goal} <em>{b.text}.</em></p>)}
          <p><em>Confidence stays at {story.confidence} until the January verdict.</em></p>
        </> : <p>None of this year's goals ride on this one.</p>}
      </div>
      <div className="ev-fall">
        <h3>The trades and the whispers</h3>
        {story.headlines.slice(0, 3).map((t) => <p key={t}>{t}</p>)}
        {story.gossip.slice(0, 3).map((x, i) => <p key={i}><b className={x.called ? 'w' : 'l'}>{db.gossip_sources[x.sourceId]?.name ?? 'A source'} {x.called ? 'called it' : 'got it wrong'}:</b> {x.what}.</p>)}
        {!story.headlines.length && !story.gossip.length && <p>Not a word in print.</p>}
      </div>
    </div>
    </>
  );
}
