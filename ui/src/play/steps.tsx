import { characterProfile, committedSpend, fromAbsWeek, nextPayment, crossoverSources, dressCast, partsWith, picksFor } from '../../../engine';
import { FanStrip } from './FanStrip';
import { CharacterPicker } from './CharacterPicker';
import { lengthOn, lengthCost, lengthNote, lengthRoom, lengthShowings, minutesText, refitStory, usualMinutes, withLength, cofinanceOn, partnerOffers, rightsCut, hasEffects, prepCost, prepEffect, prepOn, type Genre, type Prep, contentBeats, storyDraft, hypeEnabled, TRAILER_TIMINGS, trailerWeeksBefore } from '../../../engine';
import { TRAILER_NOTE } from '../hub/CampaignDesk';
import { useEffect, useMemo, useRef, useState } from 'react';
import { alreadySomebody, facesOf, lastPortrayal, type CastingNotes } from '../../../engine';
import {
  rivalDeal, fanTake, screenTest, testsLeft, actorOptions, buyProblems, CASTING_STYLES, castInStyle, castingBudgets, characterSuit, partFee, partProblem, scriptParts, slotFor, developmentCap, directorOptions, filmCap, openFilms, slateCovers, filmsInProgress, heldScript, plannedWeeks, type PitchOffer, draftPlan, greenlightCosts, greenlightProblems, releaseWeeks, suggestedMarketing,
  genreSkills, type GenreSkill, type ActorOption, type Booking, type CastingStyle, type CastSlot, CONTENT_TAGS, genreContent, ratingEffects, type ContentTag,
} from '../../../engine';
import { Portrait } from '../components/Portrait';
import { GENRE_NOTE, GenreCells, GenreHeads, SKILL_NOTE, SkillKey, RangeBar, SortHead, Stat } from '../components/bits';
import { crowdLevel, dateLabel, money, personName, seasonLabel, textOn } from '../game/format';
import { ctxOf, draftFor, useGame } from '../game/store';
import { useOptions } from '../game/options';
import { useStoryProblems } from './StoryStep';

const scopeLabel = (s: number) => (s < 0.75 ? 'Small' : s < 1.25 ? 'Standard' : s < 1.75 ? 'Big' : 'Epic');
const gradeClass = (g: string) => (g.startsWith('A') ? 'hi' : g.startsWith('B') ? 'mid' : g.startsWith('C') ? 'lo' : 'vlo');

/** The director and cast picked so far, kept in view beside Back and Next in every step. */
export function CastSoFar({ onPick }: { onPick?: (part: number) => void }) {
  const g = useGame();
  const ctx = ctxOf(g);
  const { offer, directorId, cast, suggested, characters } = g.draft;
  if (!ctx || !offer) return <div className="sofar"><span className="sub">No script picked yet.</span></div>;
  const director = directorId ? ctx.db.directors[directorId] : undefined;
  const parts = partsWith(ctx, g.save!, offer.pitch.script, characters);
  const picked = parts.flatMap((p, i) => { const a = cast[i]?.role === p.role ? ctx.db.actors[cast[i]!.personId] : undefined; return a ? [{ p, i, a }] : []; });
  const open = parts.filter((p, i) => !p.optional && !picked.some((x) => x.i === i)).length;
  return (
    <div className="sofar" aria-label="Picked so far">
      <b className="sofar-film">{offer.pitch.script.title}</b>
      {director && <span className="sofar-who" title={`Director: ${personName(director)}`}><Portrait person={director} size={24} /><span>{personName(director)}<em>director</em></span></span>}
      {picked.map(({ p, i, a }) => {
        const body = <><Portrait person={a} size={24} /><span>{personName(a)}<em>{suggested?.includes(p.id) ? 'suggested' : roleName(p.role).toLowerCase()}</em></span></>;
        const title = `${personName(a)} as ${p.character.name}`;
        return onPick ? <button type="button" key={p.id} className="sofar-who" title={title} onClick={() => { onPick(i); document.querySelector('.app main')?.scrollTo({ top: 0 }); }}>{body}</button> : <span key={p.id} className="sofar-who" title={title}>{body}</span>;
      })}
      {open > 0 && <span className="sub">{open} part{open === 1 ? '' : 's'} open</span>}
      <DueNow />
    </div>
  );
}

/** What greenlighting this film would take from the bank today, from the first screen on. */
function DueNow() {
  const g = useGame();
  const ctx = ctxOf(g);
  const { offer, directorId, cast, budgetRatio, prep, partner } = g.draft;
  if (!ctx || !g.save || !offer) return null;
  const due = greenlightCosts(ctx, g.save, {
    pitch: offer.pitch, directorId: directorId ?? '', cast: cast.filter((c): c is CastSlot => !!c), budget: Math.round(offer.budgetNeeded * budgetRatio), marketing: 0,
    ...(prep ? { prep } : {}), ...(partner ? { partner } : {}),
  }).upfront;
  const short = due > g.save.cash, next = nextPayment(g.save), left = g.save.cash - due;
  // This film's own advertising, and everyone else's still to pay: more than what is left is how studios go broke.
  const bills = committedSpend(g.save) + (g.draft.marketing ?? suggestedMarketing(ctx, ctx.db.genres[offer.pitch.script.genre]!, offer.pitch.script.scope, g.save.date.year));
  return (
    <span className={`sofar-due ${short ? 'bad' : ''}`} title="The script, the shoot and everyone's fees are paid the day you greenlight. Marketing is paid later.">
      {money(due)} due now, {money(g.save.cash)} in the bank{!short && left < bills ? <b className="bad">. That leaves {money(left)}, with about {money(bills)} of advertising to come</b> : ''}{short && next ? `. Next money in: ${money(next.amount)} on ${dateLabel(fromAbsWeek(next.week))}` : ''}
    </span>
  );
}

// ─── Pitch ──────────────────────────────────────────────────────────────────

export function PitchStep() {
  const g = useGame();
  const ctx = ctxOf(g);
  if (!ctx || !g.save || !g.base) return null;
  const studio = ctx.db.studios[g.save.studioId];
  const slots = { used: filmsInProgress(g.save.slate), cap: filmCap(ctx, studio) };
  const held = g.save.development;
  const devCap = developmentCap(ctx, studio);
  const sel = g.draft.offer;
  const selHeld = sel ? !!heldScript(g.save, sel.pitch.script.id) : false;
  const buyBlock = sel && !selHeld ? buyProblems(g.base, g.save, sel.pitch.script.id) : [];
  const full = slots.used >= slots.cap;
  const covered = slateCovers(ctx, g.save);
  const open = covered ? openFilms(ctx, g.save) : [];
  const projects = g.save.projects ?? [];
  const lastPlanned = Math.max(0, ...Object.values(ctx.db.planned_films).map((f) => f.year));
  const plan = sel?.pitch.script.planId;
  const rename = (title: string) => g.setDraft({ offer: { ...sel!, pitch: { ...sel!.pitch, script: { ...sel!.pitch.script, title } } } });
  const card = (o: PitchOffer, bought?: string, ours?: string) => {
    const genre = ctx.db.genres[o.pitch.script.genre]!;
    const on = sel?.pitch.script.id === o.pitch.script.id;
    const w = plannedWeeks(ctx, o.pitch.script);
    return (
      <div key={o.pitch.script.id} className={`pitch ${on ? 'sel' : ''} ${bought ? 'held' : ''}`} onClick={() => { if (!on) g.setDraft(draftFor(ctx, g.save!, o)); }}>
        <div className="pitch-strip" style={{ background: genre.color, color: textOn(genre.color) }}>{genre.name} · {scopeLabel(o.pitch.script.scope)}{bought ? ' · in development' : ''}</div>
        <div className="pitch-body">
          <div className="row">
            <h3 className="pitch-title">{on ? sel.pitch.script.title : o.pitch.script.title}</h3>
            <span className={`grade stat ${gradeClass(o.pitch.coverage)}`}>{o.pitch.coverage}</span>
          </div>
          <p className="logline">{o.pitch.script.logline}</p>
          <div className="sub">{ours && <>Planned for {ours} · </>}{bought ? `Bought ${bought} for ${money(o.price)}` : 'paid' in o && o.paid ? `Won for ${money(o.price)}, paid` : `Script ${money(o.price)}`} · needs about {money(o.budgetNeeded)} to shoot</div>
          <div className="sub">Schedule: {w.pre} wk prep, {w.shoot} wk shoot, {w.post} wk post</div>
        </div>
      </div>
    );
  };
  return (
    <div>
      <div className="row"><h1>The pitch meeting</h1>{covered ? <button onClick={() => g.setView({ kind: 'projects' })}>Rival films open to bids ({open.length})</button> : <button onClick={g.newPitches}>Hear other pitches</button>}</div>
      <p className="lede">{covered ? 'These are the films the studio could make next.' : 'Writers are pitching.'} The grade is your script reader's coverage: a hint, not the truth.
        {' '}Buy a script to hold it in development and greenlight it later, or take it straight to a director.</p>
      <p className={`pitch-slots ${full ? 'bad' : ''}`}>
        <b>{slots.used} of {slots.cap}</b> production slots in use{full ? ': a film must open before another can be greenlit' : ''} · <b>{held.length} of {devCap}</b> scripts held in development
      </p>
      {projects.length > 0 && (<>
        <h2 className="pitch-group">Our own pictures</h2>
        <p className="sub">Planned by the studio, with people attached. Make them as they are, change anything, or pass.</p>
        <div className="pitches">{projects.map((p) => card(p, undefined, dateLabel(p.release)))}</div>
        {!held.length && g.offers.length > 0 && <h2 className="pitch-group">On the desk</h2>}
      </>)}
      {held.length > 0 && (<>
        <h2 className="pitch-group">In development</h2>
        <div className="pitches">{held.map((h) => card(h, dateLabel(h.bought)))}</div>
        {g.offers.length > 0 && <h2 className="pitch-group">On the desk</h2>}
      </>)}
      {!projects.length && !g.offers.length && (
        <div className="pitch-empty">
          <p>{covered ? `No new scripts for now. Studios make their planned films first, and none of ours is due yet. Writers start sending new ideas around ${lastPlanned}.` : 'No new scripts on the desk this week.'}</p>
          <div className="row"><button className="primary" onClick={() => g.setView({ kind: 'commission' })}>Commission a script</button>{open.length > 0 && <span className="sub">or bid for a rival's film with the button above</span>}</div>
        </div>
      )}
      <div className="pitches">{g.offers.map((o) => card(o))}</div>
      <div className="next"><CastSoFar />
        {plan && <label className="sub">Title <input value={sel!.pitch.script.title} maxLength={80} onChange={(e) => rename(e.target.value)} /></label>}
        {plan && <button onClick={() => g.pass(plan)} title="Let this film go">Pass on it</button>}
        {sel && !selHeld && !plan && <span className="sub">{buyBlock.join(' ')}</span>}
        {sel && !selHeld && !plan && <button disabled={buyBlock.length > 0} onClick={g.buyDraftScript} title="Pay for the script now and keep it in development">Buy and hold</button>}
        <button className="primary" disabled={!sel || full || !sel.pitch.script.title.trim()} onClick={() => g.setPhase('director')}>{selHeld || plan ? 'Develop it →' : 'Buy the script →'}</button>
      </div>
    </div>
  );
}

/** Find people in a hiring table: by name, age, gender, fee, and who is free. */
interface Find { q: string; from: string; to: string; gender: string; fee: string; free: boolean }
const ANYONE: Find = { q: '', from: '', to: '', gender: '', fee: '', free: false };
const finds = (f: Find, p: { name: { first: string; last: string; billing?: string | undefined }; gender: string }, age: number, fee: number, free: boolean) =>
  (!f.q.trim() || personName(p).toLowerCase().includes(f.q.trim().toLowerCase())) && (!f.from || age >= Number(f.from)) && (!f.to || age <= Number(f.to))
  && (!f.gender || p.gender === f.gender) && (!f.fee || fee <= Number(f.fee) * 1e6) && (!f.free || free);
function FindBar({ find: f, set, found, all, what }: { find: Find; set: (f: Find) => void; found: number; all: number; what: string }) {
  const on = JSON.stringify(f) !== JSON.stringify(ANYONE);
  return (
    <div className="findbar" role="search">
      <input type="search" placeholder={`Find ${what}`} aria-label={`Find ${what} by name`} value={f.q} onChange={(e) => set({ ...f, q: e.target.value })} />
      <label>Age <input type="number" min={0} max={110} aria-label="Youngest" placeholder="any" value={f.from} onChange={(e) => set({ ...f, from: e.target.value })} /> to <input type="number" min={0} max={110} aria-label="Oldest" placeholder="any" value={f.to} onChange={(e) => set({ ...f, to: e.target.value })} /></label>
      <select aria-label="Gender" value={f.gender} onChange={(e) => set({ ...f, gender: e.target.value })}><option value="">Any gender</option><option value="female">Women</option><option value="male">Men</option><option value="nonbinary">Nonbinary</option></select>
      <label>Fee up to $<input type="number" min={0} step={0.5} aria-label="Highest fee in millions" placeholder="any" value={f.fee} onChange={(e) => set({ ...f, fee: e.target.value })} />M</label>
      <label className="check"><input type="checkbox" checked={f.free} onChange={(e) => set({ ...f, free: e.target.checked })} /> Free now</label>
      <span className="sub">{on ? `${found} of ${all}` : `${all} people`}</span>
      {on && <button type="button" className="link" onClick={() => set(ANYONE)}>Clear</button>}
    </div>
  );
}

// ─── Director ───────────────────────────────────────────────────────────────

const skillAt = (skills: GenreSkill[] | undefined, genreId: string) => skills?.find((k) => k.genreId === genreId)?.value ?? 0;
const sortRows = <T,>(rows: T[], value: (row: T) => number) => [...rows].sort((a, b) => value(b) - value(a));

export function DirectorStep() {
  const g = useGame();
  const ctx = ctxOf(g);
  const offer = g.draft.offer;
  const opts = useMemo(() => (ctx && g.save && offer ? directorOptions(ctx, g.save, draftPlan(g.save, offer.pitch, offer.budgetNeeded)) : []), [ctx?.db, g.save, offer]);
  const [sort, setSort] = useState('handling');
  const [find, setFind] = useState(ANYONE);
  const skills = useMemo(() => new Map(ctx && g.save ? opts.map((o) => [o.director.id, genreSkills(ctx, 'director', o.director, g.save!.date)]) : []), [opts]);
  if (!ctx || !offer) return null;
  const genre = ctx.db.genres[offer.pitch.script.genre]!;
  const genres = Object.values(ctx.db.genres);
  const rows = sortRows(opts.filter((o) => finds(find, o.director, o.age, o.fee, !o.busy)), (o) => sort === 'handling' ? o.execution : sort === 'fee' ? o.fee : o.stats[sort] ?? skillAt(skills.get(o.director.id), sort));
  return (
    <div>
      <h1>Hire a director</h1>
      <p className="lede">"Handling" is how well they'd execute <i>{offer.pitch.script.title}</i>: their craft, vision and work with actors, plus experience in {genre.name.toLowerCase()}. A great director lifts a script; a weak one wastes it.</p>
      <SkillKey kind="director" />
      <FindBar find={find} set={setFind} found={rows.length} all={opts.length} what="a director" />
      <div className="tablewrap"><table className="dense pick">
        <thead>
          <tr className="groups"><th colSpan={3} /><th colSpan={4} title={SKILL_NOTE.director}>Directing skills</th><th /><th colSpan={genres.length} title={GENRE_NOTE.director}>Genre fit · ▲ strength ▼ weakness</th><th colSpan={2} /></tr>
          <tr><th></th><th>Director</th><th>Age</th>
            {([['vision', 'Vis'], ['craft', 'Craft'], ['actorDirection', 'Actors'], ['commercial', 'Comm'], ['handling', 'This film']] as const).map(([id, label]) => <SortHead key={id} id={id} label={label} sort={sort} onSort={setSort} />)}
            <GenreHeads genres={genres} sort={sort} onSort={setSort} current={genre.id} />
            <SortHead id="fee" label="Fee" sort={sort} onSort={setSort} /><th>Known</th></tr>
        </thead>
        <tbody>
          {rows.map((o) => (
            <tr key={o.director.id} className={g.draft.directorId === o.director.id ? 'sel' : o.busy ? 'dim busy' : ''} onClick={() => !o.busy && g.setDraft({ directorId: o.director.id })}>
              <td><Portrait person={o.director} size={28} /></td>
              <td><b>{personName(o.director)}</b>{o.busy ? <Busy b={o.busy} /> : <div className="sub">{o.director.bio.slice(0, 48)}{o.director.bio.length > 48 ? '…' : ''}</div>}</td>
              <td>{o.age}</td>
              <td><Stat v={o.stats.vision!} /></td><td><Stat v={o.stats.craft!} /></td><td><Stat v={o.stats.actorDirection!} /></td><td><Stat v={o.stats.commercial!} /></td>
              <td><Stat v={o.execution} /></td>
              <GenreCells skills={skills.get(o.director.id)!} current={genre.id} />
              <td>{money(o.fee)}</td>
              <td className="hiddencol">
                {o.hidden.consistency && <RangeBar label="Steady" r={o.hidden.consistency} />}
                {o.hidden.ego && <RangeBar label="Ego" r={o.hidden.ego} bad />}
              </td>
            </tr>
          ))}
        </tbody>
      </table>{!rows.length && <p className="h-empty">Nobody matches. <button type="button" className="link" onClick={() => setFind(ANYONE)}>Clear the search</button></p>}</div>
      <div className="next"><CastSoFar />
        <button onClick={() => g.setPhase('pitch')}>← Back</button>
        <button className="primary" disabled={!g.draft.directorId} onClick={() => g.setPhase('cast')}>Cast the film →</button>
      </div>
    </div>
  );
}

// ─── Cast ───────────────────────────────────────────────────────────────────

const genderName = (x: 'male' | 'female' | 'any') => (x === 'any' ? '' : x === 'male' ? 'man, ' : 'woman, ');
const roleName = (r: CastSlot['role']) => ({ lead: 'Lead', co_lead: 'Co-lead', supporting: 'Supporting', ensemble: 'Ensemble', voice: 'Voice lead', cameo: 'Cameo' })[r];

const FAN_MOOD = { love: 'Fans love it', warm: 'Fans are fine with it', split: 'Fans are split', backlash: 'Fans are against it' };

export function CastStep() {
  const g = useGame();
  const ctx = ctxOf(g);
  const offer = g.draft.offer;
  const [slot, setSlot] = useState(0);
  const opts = useMemo(() => (ctx && g.save && offer ? actorOptions(ctx, g.save, draftPlan(g.save, offer.pitch, offer.budgetNeeded)) : []), [ctx?.db, g.save, offer]);
  const picks = g.draft.characters;
  const parts = useMemo(() => (ctx && g.save && offer ? partsWith(ctx, g.save, offer.pitch.script, picks) : []), [ctx?.db, g.save, offer, picks]);
  const [choosing, setChoosing] = useState(false);
  const [sort, setSort] = useState('suit');
  const [find, setFind] = useState(ANYONE);
  const skills = useMemo(() => new Map(ctx && g.save ? opts.map((o) => [o.actor.id, genreSkills(ctx, 'actor', o.actor, g.save!.date)]) : []), [opts]);
  const cast = parts.map((p, i) => (g.draft.cast[i]?.role === p.role ? g.draft.cast[i]! : null));
  // Suggested picks aren't decided yet: they stay a draft until kept.
  const suggested = new Set(g.draft.suggested ?? []);
  const locked = cast.map((c, i) => (c && !suggested.has(parts[i]!.id) ? c : null));
  const lockedKey = locked.map((c) => c?.personId ?? '').join();
  const style = useOptions((o) => o.castingStyle);
  // What the casting director knows about the known characters in it.
  const notes = useMemo((): CastingNotes => {
    if (!ctx || !g.save) return { parts };
    const s = g.save, w = g.world, faces = facesOf(ctx, s, w), last = new Map(parts.flatMap((p) => { const l = p.known && lastPortrayal(ctx, s, w, p.known); return l && l.value >= 0 ? [[p.known!, l.personId] as const] : []; }));
    return { parts, taken: (id, c) => alreadySomebody(faces, id, c), last: (id, c) => last.get(c) === id };
  }, [parts, g.save, g.world]);
  const range = useMemo(() => (ctx && g.save && offer && opts.length ? castingBudgets(ctx, offer.pitch.script, opts, locked, offer.budgetNeeded, g.save.date, style, notes) : { least: 0, usual: 0, most: 0 }), [opts, lockedKey, style]);
  const [money0, setMoney] = useState<number | null>(null);
  // How often each person was suggested for this film, so asking again brings new faces.
  const seen = useRef(new Map<string, number>());
  const known = parts[Math.min(slot, parts.length - 1)], knownAs = known && picks?.[known.id];
  const wanted = useMemo(() => (ctx && g.save && offer && known && knownAs ? picksFor(ctx, g.save, g.world, offer.pitch.script, known, knownAs) : undefined), [ctx?.db, g.save, offer, known, knownAs]);
  const lastTime = useMemo(() => {
    const p = ctx && g.save && knownAs ? characterProfile(ctx, g.save, g.world, knownAs) : undefined, x = p?.films.filter((f) => f.role !== 'cameo').at(-1);
    const player = x && p?.players.find((y) => (x.name ? y.name === x.name : y.personId === x.personId)), who = ctx?.db.actors[x?.personId ?? ''];
    return x && (x.name || who) ? { film: x.film, id: x.personId, name: x.name ?? personName(who!), films: player?.films ?? 1 } : undefined;
  }, [ctx?.db, g.save, g.world, knownAs]);
  if (!ctx || !offer || !g.save || !parts.length) return null;
  const year = g.save.date.year;
  const genre = ctx.db.genres[offer.pitch.script.genre]!;
  const genres = Object.values(ctx.db.genres);
  const byId = new Map(opts.map((o) => [o.actor.id, o]));
  const before = lastTime && { ...lastTime, option: byId.get(lastTime.id) }, beforeNo = before?.option && known ? partProblem(ctx, before.option, known) : undefined;
  const sel = Math.min(slot, parts.length - 1);
  const part = parts[sel]!;
  const role = part.role;
  const restBudget = Math.min(range.most, Math.max(range.least, money0 ?? range.usual));
  const feeOf = (o: ActorOption) => partFee(ctx, o, part, parts);
  const suitOf = (o: ActorOption) => characterSuit(ctx, o.actor, part.character, year);
  const fitOf = (o: ActorOption) => Math.max(0, Math.min(100, Math.round(o.fit + suitOf(o).points)));
  const suitScore = (o: ActorOption) => { const s = suitOf(o); return (s.type ? 3 : 0) - s.ageGap - (s.rewrite ? 4 : 0); };
  const sorted = sortRows(opts.filter((o) => finds(find, o.actor, o.age, feeOf(o), !partProblem(ctx, o, part))), (o) => sort === 'fit' ? fitOf(o) : sort === 'fee' ? feeOf(o) : sort === 'suit' ? suitScore(o) * 100 + o.fit : o.stats[sort] ?? skillAt(skills.get(o.actor.id), sort));
  // People who can't take this part go last.
  const rows = [...sorted.filter((o) => !partProblem(ctx, o, part)), ...sorted.filter((o) => partProblem(ctx, o, part))];
  const open = parts.filter((p, i) => !locked[i] && !p.optional).length;
  const put = (next: (CastSlot | null)[], sugg: Set<string>) => g.setDraft({ cast: dressCast(ctx, g.save!, offer.pitch.script, next, picks), suggested: [...sugg] });
  const world = g.world, save = g.save;
  const takeOf = (i: number) => { const c = cast[i]; return c ? fanTake(ctx, save, world, offer.pitch.script, c, cast.filter((x): x is CastSlot => x !== null)) : undefined; };
  const partSlot = { partId: part.id, ...(picks?.[part.id] ? { characterId: picks[part.id]! } : {}) };
  const left = testsLeft(ctx, save, offer.pitch.script);
  const cross = crossoverSources(ctx, g.save, Object.values(picks ?? {}));
  const setCharacter = (id: string | undefined) => {
    // Read afresh: someone just created is only in the newest save.
    const s = useGame.getState();
    const { [part.id]: _was, ...rest } = s.draft.characters ?? {};
    const next = id ? { ...rest, [part.id]: id } : rest;
    s.setDraft({ characters: next, cast: dressCast(ctx, s.save!, offer.pitch.script, cast, next) });
    setChoosing(false);
  };
  const assign = (o: ActorOption) => {
    const next = [...cast];
    const sugg = new Set(suggested);
    const already = next.findIndex((c) => c?.personId === o.actor.id);
    if (already >= 0) { next[already] = null; sugg.delete(parts[already]!.id); }
    next[sel] = slotFor(part, o.actor.id);
    sugg.delete(part.id);
    put(next, sugg);
    const empty = next.findIndex((c, i) => c === null && !parts[i]!.optional);
    if (empty >= 0) setSlot(empty);
  };
  const clear = (i: number) => { const next = [...cast]; next[i] = null; const sg = new Set(suggested); sg.delete(parts[i]!.id); put(next, sg); setSlot(i); };
  const keep = (i: number) => { const sg = new Set(suggested); sg.delete(parts[i]!.id); put([...cast], sg); };
  const fill = (budget: number, by = style, again = false) => {
    if (again) for (const c of cast) if (c && !locked.includes(c)) seen.current.set(c.personId, (seen.current.get(c.personId) ?? 0) + 1);
    const out = castInStyle(ctx, offer.pitch.script, opts, locked, budget, offer.budgetNeeded, g.save!.date, by, seen.current, notes);
    put(out.cast, new Set(parts.filter((_, i) => out.cast[i] && !locked[i]).map((p) => p.id)));
  };
  const total = cast.reduce((t, c, i) => { const o = c && byId.get(c.personId); return t + (o ? partFee(ctx, o, parts[i]!, parts) : 0); }, 0);
  const draftCost = cast.reduce((t, c, i) => { const o = c && suggested.has(parts[i]!.id) && byId.get(c.personId); return t + (o ? partFee(ctx, o, parts[i]!, parts) : 0); }, 0);
  const missing = parts.filter((p, i) => !cast[i] && !p.optional).length;
  const nobodyFree = parts.filter((p, i) => !cast[i] && !p.optional && !opts.some((o) => !partProblem(ctx, o, p) && !cast.some((c) => c?.personId === o.actor.id))).length;
  return (
    <div className="casting">
      <h1>Casting</h1>
      <p className="lede">Fit is how well someone suits {genre.name.toLowerCase()} right now. Draw sells tickets; it doesn't make the film better. Casting against type is a gamble.
        {!ctx.cfg.casting.characterFit.enabled && ' Playing age and type are there to help you picture the part; they don\'t affect the result.'}</p>
      <div className="parts">
        {parts.map((p, i) => {
          const o = cast[i] ? byId.get(cast[i]!.personId) : undefined;
          const sg = suggested.has(p.id);
          return (
            <div key={p.id} className={`part ${sel === i ? 'on' : ''} ${sg ? 'sugg' : o ? 'done' : ''}`} onClick={() => setSlot(i)}>
              <div className="part-top"><span className="kicker">{roleName(p.role)}{p.optional && ' · optional'}</span>
                {o && <span className="part-act">
                  {sg && <button type="button" onClick={(e) => { e.stopPropagation(); keep(i); }} title="Lock this pick">Keep</button>}
                  <button type="button" onClick={(e) => { e.stopPropagation(); clear(i); }} aria-label={`Clear ${p.character.name}`}>×</button></span>}
              </div>
              <b className="part-name">{p.character.name}</b>
              <div className="sub part-type">{p.character.type} · {genderName(p.character.gender)}{p.character.age.min}–{p.character.age.max}</div>
              {o ? <div className="part-who"><Portrait person={o.actor} size={24} /><b>{personName(o.actor)}</b><b className="part-fee">{money(partFee(ctx, o, p, parts))}</b><span className="sub">fit {o.fit} · draw {Math.round(o.stats.draw!)}</span>
                {((t) => t && <span className={`sub fans ${t.mood}`} title={t.why}>{FAN_MOOD[t.mood]}</span>)(takeOf(i))}</div>
                : <div className="part-who empty">{p.optional ? 'Nobody (fine)' : sel === i ? 'Pick someone below' : 'Open'}</div>}
            </div>
          );
        })}
      </div>
      <div className="panel castrest">
        <div>
          <b>Cast the rest</b> <span className="sub">{open ? CASTING_STYLES.find((s) => s.id === style)!.note : 'Every part is decided.'}</span>
          {open > 0 && <div className="row">
            <select aria-label="Casting style" value={style} title={CASTING_STYLES.find((s) => s.id === style)!.note}
              onChange={(e) => { const by = e.target.value as CastingStyle; useOptions.getState().set({ castingStyle: by }); seen.current.clear(); setMoney(null);
                if (suggested.size) fill(castingBudgets(ctx, offer.pitch.script, opts, locked, offer.budgetNeeded, g.save!.date, by, notes).usual, by); }}>
              {CASTING_STYLES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <input type="range" aria-label="Budget for the open parts" min={range.least} max={range.most} step={Math.max(1, (range.most - range.least) / 40)} value={restBudget}
              onChange={(e) => { const v = Number(e.target.value); setMoney(v); if (suggested.size) fill(v); }} />
            <b>{money(restBudget)}</b><span className="sub">at most for {open} part{open === 1 ? '' : 's'}</span>
          </div>}
        </div>
        <div className="castrest-act">
          <button type="button" className="primary" disabled={!open} onClick={() => fill(restBudget, style, suggested.size > 0)}>{suggested.size ? 'Suggest again' : 'Cast the rest'}</button>
          {suggested.size > 0 && <>
            <button type="button" onClick={() => put([...cast], new Set())}>Keep all {suggested.size} picks</button>
            <button type="button" onClick={() => put(locked, new Set())}>Discard picks</button>
            <span className="sub">{suggested.size} suggested, {money(draftCost)}. Click a part to swap someone.</span>
            {nobodyFree > 0 && <span className="sub bad">Nobody is free for {nobodyFree} part{nobodyFree === 1 ? '' : 's'} right now. Wait a week or two, or try a smaller script.</span>}
          </>}
        </div>
        <div className="castrest-total"><span className="sub">Cast so far</span><b>{money(total)}</b></div>
      </div>
      {cross.length > 0 && <p className="sub"><b>Crossover:</b> {cross.join(' and ')}.</p>}
      {choosing && <CharacterPicker key={part.id} part={part} role={roleName(role).toLowerCase()} taken={Object.values(picks ?? {})} {...(picks?.[part.id] ? { picked: picks[part.id]! } : {})} onPick={setCharacter} onClose={() => setChoosing(false)} />}
      <h2>{part.character.name} {!choosing && <button type="button" className="h-btn ghost" onClick={() => setChoosing(true)}>Change character</button>} <span className="sub">{roleName(role).toLowerCase()} · {part.character.type.toLowerCase()} · {genderName(part.character.gender)}{part.character.age.min}–{part.character.age.max} · {part.character.traits.join(', ')}</span></h2>
      {((t) => t && <p className="sub fansline"><b className={t.mood}>{FAN_MOOD[t.mood]}.</b> {t.why}{ctx.cfg.characters.fans.enabled ? '' : ' Talk only: it doesn\'t change the opening.'}</p>)(takeOf(sel))}
      {before && <p className="sub lastplayed">Last played by <b>{before.name}</b> in ‘{before.film.title}’ ({before.film.year}){before.films > 1 ? `, ${before.films} films in all` : ''}. {before.option
        ? cast[sel]?.personId === before.option.actor.id ? 'Cast again.' : beforeNo ? `Not available: ${beforeNo}.` : <button type="button" className="h-btn small" onClick={() => assign(before.option!)}>Cast them again, {money(feeOf(before.option))}</button> : 'They aren’t working now.'}</p>}
      {wanted && <FanStrip picks={wanted} options={byId} feeOf={feeOf} problemOf={(o) => partProblem(ctx, o, part)} chosen={cast[sel]?.personId} onPick={assign} picked={picks ?? {}} />}
      <SkillKey kind="actor" />
      <FindBar find={find} set={setFind} found={rows.length} all={opts.length} what="an actor" />
      <div className="tablewrap"><table className="dense pick">
        <thead>
          <tr className="groups"><th colSpan={6} /><th colSpan={5} title={SKILL_NOTE.actor}>Acting skills</th><th colSpan={genres.length} title={GENRE_NOTE.actor}>Genre fit · ▲ strength ▼ weakness</th><th colSpan={2} /></tr>
          <tr><th></th><th>Actor</th><th>Age</th>
            {([['suit', 'For the part'], ['fit', 'Fit'], ['draw', 'Draw'], ['charisma', 'Char'], ['range', 'Range'], ['action', 'Action'], ['comedy', 'Comedy'], ['drama', 'Drama']] as const).map(([id, label]) => <SortHead key={id} id={id} label={label} sort={sort} onSort={setSort} />)}
            <GenreHeads genres={genres} sort={sort} onSort={setSort} current={genre.id} />
            <SortHead id="fee" label={`Fee as ${roleName(role).toLowerCase()}`} sort={sort} onSort={setSort} /><th>Known</th></tr>
        </thead>
        <tbody>
          {rows.map((o) => {
            const taken = cast.findIndex((c) => c?.personId === o.actor.id);
            const problem = partProblem(ctx, o, part);
            const b = problem?.startsWith('busy') ? o.busy ?? o.busySupporting ?? o.busySmall : undefined;
            const s = suitOf(o);
            return (
              <tr key={o.actor.id} className={taken === sel ? 'sel' : taken >= 0 || problem ? 'dim' : ''} onClick={() => !problem && assign(o)}>
                <td><Portrait person={o.actor} size={24} /></td>
                <td><b>{personName(o.actor)}</b>{((w) => w && <span className="tag fanmark" title="One of the names fans push">fans {w.share}%</span>)(wanted?.find((w) => w.personId === o.actor.id))}{taken >= 0 && <span className="tag">{parts[taken]!.character.name}</span>}{b ? <Busy b={b} /> : !problem && ctx.loans?.[o.actor.id] ? <span className="sub"> on loan from {ctx.db.studios[rivalDeal(save, o.actor.id)?.studioId ?? '']?.shortName ?? 'a rival'}</span> : problem && <span className="sub"> {problem}</span>}</td>
                <td>{o.age}</td>
                <td className="suitcol">{s.ageGap ? `${s.ageGap} yr too ${o.age < part.character.age.min ? 'young' : 'old'}` : s.type ? '✓ the type' : s.type === false ? 'not the type' : 'right age'}{s.rewrite && <span title="Written for another gender; casting them means a rewrite"> · rewrite</span>}
                  {ctx.cfg.casting.match.enabled && !problem && ((w) => w ? <b className="testword"> {w}</b> : left > 0 && <button type="button" onClick={(e) => { e.stopPropagation(); g.screenTest(partSlot, o.actor.id); }} title={`${left} left for this film`}>Test</button>)(screenTest(ctx, save, offer.pitch.script, partSlot, o.actor.id))}</td>
                <td><Stat v={fitOf(o)} /></td><td><Stat v={o.stats.draw!} /></td><td><Stat v={o.stats.charisma!} /></td><td><Stat v={o.stats.range!} /></td>
                <td><Stat v={o.stats.action!} /></td><td><Stat v={o.stats.comedy!} /></td><td><Stat v={o.stats.drama!} /></td>
                <GenreCells skills={skills.get(o.actor.id)!} current={genre.id} />
                <td>{money(feeOf(o))}</td>
                <td className="hiddencol">
                  {o.hidden.professionalism && <RangeBar label="Pro" r={o.hidden.professionalism} />}
                  {o.hidden.leakRisk && <RangeBar label="Leaks" r={o.hidden.leakRisk} bad />}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>{!rows.length && <p className="h-empty">Nobody matches. <button type="button" className="link" onClick={() => setFind(ANYONE)}>Clear the search</button></p>}</div>
      <div className="next"><CastSoFar onPick={setSlot} />
        <button onClick={() => g.setPhase('director')}>← Back</button>
        {suggested.size > 0 ? <span className="sub">Keep or discard the suggested picks to go on.</span> : missing > 0 && <span className="sub">{missing} part{missing === 1 ? '' : 's'} to fill</span>}
        <button className="primary" disabled={missing > 0 || suggested.size > 0} onClick={() => g.setPhase('production')}>Into production →</button>
      </div>
    </div>
  );
}

function Busy({ b }: { b: Booking }) {
  const g = useGame();
  const ctx = ctxOf(g);
  if (!ctx || !g.save) return null;
  const studio = ctx.db.studios[b.studioId];
  const mine = b.studioId === g.save.studioId;
  const weeks = b.to - (g.save.date.year * 52 + g.save.date.week - 1);
  if (b.filmId === 'sour') return <div className="sub busy-note">Won’t work with us for {weeks} wk: we took their last film away</div>;
  return <div className="sub busy-note">Busy: {mine ? 'your' : `${studio?.shortName ?? 'a rival'}'s`} ‘{b.title}’, free in {weeks} wk</div>;
}

// ─── Production: budget and content ─────────────────────────────────────

export function ProductionStep() {
  const g = useGame();
  const storyWrong = useStoryProblems() > 0;
  const ctx = ctxOf(g);
  const offer = g.draft.offer;
  if (!ctx || !offer) return null;
  const genre = ctx.db.genres[offer.pitch.script.genre]!;
  const r = g.draft.budgetRatio;
  return (
    <div>
      <h1>Production</h1>
      <h2>Budget</h2>
      <div className="panel">
        <div className="row">
          <div><b>{money(offer.budgetNeeded * r)}</b> <span className="sub">for {scopeLabel(offer.pitch.script.scope) === 'Epic' ? 'an' : 'a'} {scopeLabel(offer.pitch.script.scope).toLowerCase()} {genre.name.toLowerCase()} film that needs about {money(offer.budgetNeeded)}</span></div>
          <div className="sub">{r < 0.8 ? 'It will look cheap.' : r < 0.95 ? 'Tight.' : r <= 1.15 ? 'About right.' : genre.spectacle >= 0.6 ? 'Big money on screen: spectacle sells.' : 'Diminishing returns.'}</div>
        </div>
        <input className="wide" type="range" min={0.5} max={2} step={0.05} value={r} onChange={(e) => g.setDraft({ budgetRatio: Number(e.target.value) })} />
      </div>
      {lengthOn(ctx) && <LengthPanel genre={genre} />}
      {prepOn(ctx) && <PrepPanel genre={genre} />}
      <ContentPanel />
      <div className="next"><CastSoFar />
        <button onClick={() => g.setPhase('cast')}>← Back</button>
        <button onClick={() => g.setPhase(storyWrong ? 'story' : 'release')} title="Keeps the story as it stands">Plan the release →</button>
        <button className="primary" onClick={() => g.setPhase('story')}>Book the story →</button>
      </div>
    </div>
  );
}

/** How long it runs: the usual length to start with, and what any other does. */
function LengthPanel({ genre }: { genre: Genre }) {
  const g = useGame();
  const ctx = ctxOf(g), offer = g.draft.offer;
  if (!ctx || !offer || !g.save) return null;
  const { script } = offer.pitch, year = g.save.date.year, r = ctx.cfg.length;
  const usual = usualMinutes(ctx, script, year), now = script.length?.minutes ?? usual;
  const set = (v: number) => {
    const minutes = Math.abs(v - usual) < r.step ? usual : v, next = withLength(ctx, script, minutes, year), asWritten = g.draft.usualNeeded ?? offer.budgetNeeded;
    g.setDraft({ usualNeeded: asWritten, offer: { ...offer, budgetNeeded: Math.round(asWritten * lengthCost(ctx, next)), pitch: { ...offer.pitch, script: next } },
      ...(g.draft.story ? { story: refitStory(g.draft.story, storyDraft(ctx, next)) } : {}) });
  };
  const cost = lengthCost(ctx, script), weeks = plannedWeeks(ctx, script).shoot - plannedWeeks(ctx, withLength(ctx, script, usual, year)).shoot, open = lengthShowings(ctx, script)?.open ?? 1;
  const signed = (x: number, unit: string) => `${x > 0 ? '+' : '−'}${Math.abs(x)}${unit}`;
  return (
    <>
      <h2>Length</h2>
      <div className="panel length-panel">
        <div className="row">
          <div><b>{minutesText(now)}</b> <span className="sub">{now === usual ? `the usual for ${script.written ? 'this film' : 'one like this'}` : `usual ${minutesText(usual)}`}</span></div>
          <div className="sub">{lengthNote(ctx, genre, script)}</div>
        </div>
        <input className="wide" type="range" aria-label="Length" min={Math.min(r.min, usual)} max={Math.max(r.max, usual)} step={r.step} value={now} onChange={(e) => set(Number(e.target.value))} />
        {now !== usual && <div className="sub">Budget needed {signed(Math.round((cost - 1) * 100), '%')}
          {weeks !== 0 && <> · shoot {signed(weeks, ' wk')}</>}{Math.round((open - 1) * 100) !== 0 && <> · opening {signed(Math.round((open - 1) * 100), '%')} from showings a day</>}
          {lengthRoom(ctx, script) && <> · room for one more story moment</>} <button onClick={() => set(usual)}>Back to the usual</button></div>}
      </div>
    </>
  );
}

// ─── Before the shoot ───────────────────────────────────────────────────────

const PREP_CHOICES: { key: keyof Prep; name: string; ways: { value: Prep[keyof Prep] | undefined; label: string; note: string }[] }[] = [
  { key: 'where', name: 'Where', ways: [
    { value: undefined, label: 'Studio lot', note: 'The usual way' },
    { value: 'location', label: 'On location', note: 'Looks better. Weather and delays are likelier' },
  ] },
  { key: 'effects', name: 'Effects', ways: [
    { value: undefined, label: 'A mix', note: 'The usual way' },
    { value: 'real', label: 'Built for real', note: 'Critics like it. Slower, and more can go wrong' },
    { value: 'digital', label: 'Mostly effects', note: 'Quicker. Critics are cooler, and it dates badly' },
  ] },
  { key: 'rehearse', name: 'Rehearsal', ways: [
    { value: undefined, label: 'None', note: 'The usual way' },
    { value: true, label: 'Two weeks', note: 'A steadier cast, and a better chance for anyone cast against type' },
  ] },
];

function PrepPanel({ genre }: { genre: Genre }) {
  const g = useGame();
  const ctx = ctxOf(g), offer = g.draft.offer;
  if (!ctx || !offer || !g.save) return null;
  const cast = g.draft.cast.filter((c): c is CastSlot => c !== null);
  const costs = greenlightCosts(ctx, g.save, { pitch: offer.pitch, directorId: g.draft.directorId ?? '', cast, budget: offer.budgetNeeded * g.draft.budgetRatio, marketing: 0 });
  const say = (p: Prep) => {
    const cost = prepCost(ctx, p, costs.production, costs.fees), e = prepEffect(ctx, p), wk = e.pre + e.shoot;
    return [cost ? `+${money(cost)}` : '', wk ? `${wk > 0 ? '+' : '−'}${Math.abs(wk)} wk` : ''].filter(Boolean).join(', ');
  };
  return (
    <>
      <h2>Before the shoot</h2>
      <p className="sub">Optional. The underlined choices are the usual way and cost nothing extra. The others can make a better film, but they rarely pay for themselves.</p>
      <div className="panel content-panel"><table className="kv"><tbody>
        {PREP_CHOICES.filter((x) => x.key !== 'effects' || hasEffects(ctx, genre)).map((x) => {
          const now = x.ways.find((w) => w.value === g.draft.prep?.[x.key]) ?? x.ways[0]!;
          return (
            <tr key={x.key}><td>{x.name}</td><td>
              <div className="levels">{x.ways.map((w) => (
                <button key={w.label} className={`lvl ${w === now ? 'on' : ''} ${w.value === undefined ? 'usual' : ''}`} onClick={() => {
                  const next: Prep = { ...g.draft.prep, [x.key]: w.value };
                  if (w.value === undefined) delete next[x.key];
                  g.setDraft({ prep: Object.keys(next).length ? next : undefined });
                }}>{w.label}</button>
              ))}</div>
              <span className="sub"> {now.note}{now.value !== undefined && ` · ${say({ [x.key]: now.value })}`}</span>
            </td></tr>
          );
        })}
      </tbody></table></div>
    </>
  );
}

// ─── Content and rating (step 8b) ───────────────────────────────────────────

const pct = (x: number) => `${x > 0 ? '+' : ''}${Math.round(x)}%`;

function ContentPanel() {
  const g = useGame();
  const ctx = ctxOf(g);
  const offer = g.draft.offer;
  if (!ctx || !offer || !g.save) return null;
  const genre = ctx.db.genres[offer.pitch.script.genre]!;
  const studio = ctx.db.studios[g.save.studioId]!;
  const year = (g.draft.release ?? g.save.date).year;
  const usual = genreContent(genre);
  const fx = ratingEffects(ctx, genre, studio, g.draft.content, contentBeats(ctx, g.draft.beatIds, g.draft.story, () => storyDraft(ctx, offer.pitch.script)), year);
  const names = ctx.cfg.ratings.levels;
  const set = (t: ContentTag, v: number) => {
    const next = { ...(g.draft.content ?? {}), [t]: v };
    if (v === usual[t]) delete next[t];
    g.setDraft({ content: Object.keys(next).length ? next : undefined });
  };
  const opening = (fx.reach * (1 + fx.brandPct / 100) - 1) * 100;
  return (
    <>
      <h2>Content and rating</h2>
      <p className="lede">Every scene carries content. {genre.name} usually plays at <b>{fx.usual}</b>; changing it trades audience reach against what fans and critics expect. Story beats can raise a level.</p>
      <div className="panel content-panel">
        <table className="kv"><tbody>
          {CONTENT_TAGS.map((t) => {
            const chosen = g.draft.content?.[t] ?? usual[t];
            const raised = fx.content[t] > chosen;
            return (
              <tr key={t}><td>{t}</td><td>
                <div className="levels">
                  {(names[t] ?? ['0', '1', '2', '3']).map((n, i) => (
                    <button key={n} className={`lvl ${chosen === i ? 'on' : ''} ${i === usual[t] ? 'usual' : ''}`} onClick={() => set(t, i)} title={i === usual[t] ? `usual for ${genre.name.toLowerCase()}` : ''}>{n}</button>
                  ))}
                </div>
                {raised && <span className="sub"> a story beat raises this to {names[t]?.[fx.content[t]]}</span>}
              </td></tr>
            );
          })}
        </tbody></table>
        <div className="rating-fx">
          <div className="rating-badge">{fx.rating}</div>
          <div>
            {fx.rating === fx.usual && fx.fanPenalty === 0 ? <div className="sub">The usual rating for {genre.name.toLowerCase()}: nothing gained, nothing lost.</div> : <>
              {fx.rating !== fx.usual && <div>Opening {pct(opening)} against {fx.usual} <span className="sub">(reach {pct((fx.reach - 1) * 100)}, studio brand {pct(fx.brandPct)})</span></div>}
              {fx.fanPenalty > 0 && <div className="bad">{genre.name} fans expect more {fx.fanShort.join(' and ')}: audience score −{fx.fanPenalty}</div>}
              {fx.rating !== fx.usual && <div className="sub">Some critics care about the rating.</div>}
            </>}
            <div className="sub">Merchandise potential {fx.merch}/100</div>
          </div>
        </div>
      </div>
    </>
  );
}

// ─── Release: marketing and date ────────────────────────────────────────────

export function ReleaseStep() {
  const g = useGame();
  const ctx = ctxOf(g);
  const offer = g.draft.offer;
  const weeks = useMemo(() => (ctx && g.save ? releaseWeeks(ctx, g.save, g.draft.offer?.pitch.script, g.draft.release, g.draft.prep) : []), [ctx?.db, g.save, g.draft.offer]);
  if (!ctx || !offer || !g.save) return null;
  const genre = ctx.db.genres[offer.pitch.script.genre]!;
  const sel = weeks.find((w) => g.draft.release && w.date.year === g.draft.release.year && w.date.week === g.draft.release.week);
  const typical = suggestedMarketing(ctx, genre, offer.pitch.script.scope, (sel ?? weeks[0]!).date.year);
  const marketing = g.draft.marketing ?? typical;
  const choices = sel ? {
    pitch: offer.pitch, directorId: g.draft.directorId ?? '', cast: g.draft.cast.filter((c): c is CastSlot => c !== null),
    budget: Math.round(offer.budgetNeeded * g.draft.budgetRatio), beatIds: g.draft.beatIds, ...(g.draft.content ? { content: g.draft.content } : {}), ...(g.draft.prep ? { prep: g.draft.prep } : {}), ...(g.draft.partner ? { partner: g.draft.partner } : {}), marketing, release: sel.date,
  } : null;
  // Partners read the plan as it stands, so their terms follow every change.
  const offers = choices && cofinanceOn(ctx) ? partnerOffers(ctx, g.save, choices, ((c) => c.total + c.partner)(greenlightCosts(ctx, g.save, choices)), rightsCut(ctx, g.save, choices.cast)) : [];
  const chosen = g.draft.partner, terms = chosen && offers.find((o) => o.studioId === chosen.studioId && o.share === chosen.share);
  useEffect(() => { if (chosen && choices && terms?.paid !== chosen.paid) g.setDraft({ partner: terms }); });
  const problems = choices && g.base ? greenlightProblems(g.base, g.save, choices) : [];
  const costs = choices ? greenlightCosts(ctx, g.save, choices) : null;
  return (
    <div>
      <h1>Release</h1>
      <h2>Opening weekend</h2>
      <p className="lede"><b>Click a weekend.</b> Taller bars are busier seasons, when more people go to the pictures. Green weekends are open, gold are busy, red are crowded. The number is how many rival films open that weekend.</p>
      <div className="calendar">
        {weeks.map((w) => {
          const on = sel === w;
          const crowd = crowdLevel(w.crowding);
          return (
            <div key={`${w.date.year}-${w.date.week}`} className={`cal ${on ? 'on' : ''}`} onClick={() => g.setDraft({ release: w.date, marketing })}
              title={`${dateLabel(w.date)} · ${seasonLabel(w.season)} · ${w.rivals.length} rival film${w.rivals.length === 1 ? '' : 's'}${w.rivals.length ? ': ' + w.rivals.map((r) => r.record.title).join(', ') : ''}`}>
              <div className="cal-bar" style={{ height: `${w.season * 50}px`, background: crowd === 'crowded' ? 'var(--bad)' : crowd === 'busy' ? '#b08a2a' : 'var(--good)' }} />
              <div className="cal-n">{w.rivals.length || ''}</div>
              <div className="cal-d">{dateLabel(w.date).split(',')[0]}</div>
            </div>
          );
        })}
      </div>
      {sel && (
        <div className="panel">
          <b>{dateLabel(sel.date)}</b> · {seasonLabel(sel.season)} · {sel.rivals.length ? `against ${sel.rivals.map((r) => r.record.title).join(', ')}` : 'no other wide release that week'}
        </div>
      )}
      <h2>Marketing</h2>
      <div className="panel">
        <div className="row"><b>{money(marketing)}</b><span className="sub">typical for this film: {money(typical)}. Double the spend buys about 30% more opening, not 100%.</span></div>
        <input className="wide" type="range" min={0} max={typical * 3} step={typical / 20} value={marketing} onChange={(e) => g.setDraft({ marketing: Number(e.target.value) })} />
      </div>
      {hypeEnabled(ctx) && (
        <>
          <h2>Trailer</h2>
          <div className="panel">
            {TRAILER_TIMINGS.map((t) => (
              <label key={t} className="opt-row">
                <input type="radio" name="trailer" checked={(g.draft.trailer ?? 'standard') === t} onChange={() => g.setDraft({ trailer: t })} />
                {' '}<b>{t[0]!.toUpperCase() + t.slice(1)}</b> <span className="sub">{trailerWeeksBefore(ctx, t)} weeks before opening. {TRAILER_NOTE[t]}</span>
              </label>
            ))}
            <p className="sub">You can change this, the spend, the date and book press tours later: click the film on the slate board.</p>
          </div>
        </>
      )}
      {costs?.partnerIs?.co && (
        <><h2>Co-production</h2><div className="panel"><p>{ctx.db.studios[costs.partnerIs.studioId]!.name} make this one with us, because the characters are theirs. They pay {money(costs.partnerIs.paid)} now, {Math.round(costs.partnerIs.share * 100)}% of everything planned, and take {Math.round(costs.partnerIs.share * 100)}% of what we earn. Overruns stay ours.</p></div></>
      )}
      {cofinanceOn(ctx) && choices && !costs?.partnerIs?.co && (
        <>
          <h2>Share the risk</h2>
          <div className="panel">
            <p className="sub">Another studio can pay part of the bill for the same part of the income. You lose less on a flop and earn less on a hit. Worth it when one film could empty the bank.</p>
            <label className="opt-row"><input type="radio" name="partner" checked={!chosen} onChange={() => g.setDraft({ partner: undefined })} /> <b>Make it alone</b> <span className="sub">All of the cost and all of the income are ours.</span></label>
            {offers.map((o) => (
              <label key={o.studioId + o.share} className="opt-row"><input type="radio" name="partner" checked={terms === o} onChange={() => g.setDraft({ partner: o })} />
                {' '}<b>{ctx.db.studios[o.studioId]!.name}, {Math.round(o.share * 100)}%</b> <span className="sub">pays {money(o.paid)} now for {Math.round(o.share * 100)}% of what we earn. Overruns stay ours.</span></label>
            ))}
            {!offers.length && <p className="sub">Nobody wants a share of this one.</p>}
          </div>
        </>
      )}
      <div className="next"><CastSoFar />
        <button onClick={() => g.setPhase('story')}>← Back</button>
        {!sel && <span className="sub">Pick an opening weekend first.</span>}
        {problems.length > 0 && <span className="bad">{problems.join(' ')}</span>}
        {costs && costs.upfront > g.save.cash && !costs.scriptPaid && !offer.pitch.script.planId && !buyProblems(g.base!, g.save, offer.pitch.script.id).length && (
          <button title="Pay for the script now and make the film when there is money for it" onClick={() => { g.buyDraftScript(); g.setPhase('pitch'); }}>Hold the script for later</button>)}
        {costs && !problems.length && <span className="sub">{money(costs.upfront)} now, {money(costs.marketing)} for the campaign {ctx.cfg.studioSim.marketingWeeksBefore} weeks before release.</span>}
        <button className="primary big" disabled={!sel || problems.length > 0} onClick={() => {
          if (g.draft.marketing === undefined) g.setDraft({ marketing });
          g.greenlightDraft();
        }}>
          Greenlight
        </button>
      </div>
    </div>
  );
}
