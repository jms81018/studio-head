import { useMemo, useState } from 'react';
import {
  beatChoices, deadProblems, directorPitch, earliestRelease, storyForecast, fillStory, Rng, rolesOf, scoredOn, storyDraft, storyHint, storyKind, storyLine, storyParts, storyProblems, storySlotFor,
  type Production, type SimContext, type StoryBeat, type StoryCard, type StorySegment, type StorySlot, type StoryStyle,
} from '../../../engine';
import { personName } from '../game/format';
import { ctxOf, useGame } from '../game/store';
import { CastSoFar } from './steps';

export const SEGMENT_NAMES: Record<StorySegment, string> = { opening: 'Opening', middle: 'Middle', setpiece: 'Big set piece', climax: 'Climax', ending: 'Ending', credits: 'After the credits' };
const STYLES: [StoryStyle, string, string][] = [
  ['crowd', 'Crowd-pleaser', 'What a Friday night audience came for'], ['critics', "Critics' choice", 'What reviewers write about'],
  ['shock', 'Shocking', 'Nobody sees it coming'], ['series', 'Build a series', 'Leaves the door open for more'],
];
const HINT = { right: 'right for it', fine: 'fine', stretch: 'a stretch' };
const STRENGTH: Record<string, string> = { vision: 'an eye for something new', craft: 'a hand for big scenes', actors: 'a way with actors', commercial: 'a feel for the crowd' };

/** What a scored beat does, in a few words. */
const effect = (b: StoryBeat) => [
  b.hype ? `hype ${b.hype > 0 ? '+' : ''}${b.hype}%` : '', b.audience ? `audience ${b.audience > 0 ? '+' : ''}${b.audience}` : '', b.quality.skill >= 3 ? 'needs a skilled director' : '',
].filter(Boolean).join(', ');

/** The card, top to bottom, as sentences. */
export function StoryLines({ ctx, film }: { ctx: SimContext; film: Pick<Production, 'pitch' | 'cast' | 'story'> }) {
  const { script } = film.pitch;
  const parts = storyParts(ctx, script, film.cast);
  const card = film.story ?? storyDraft(ctx, script);
  return (
    <table className="kv st-read"><tbody>
      {card.map((s, i) => { const line = storyLine(ctx, parts, s); return line && <tr key={i}><td>{SEGMENT_NAMES[s.segment]}</td><td>{line}.</td></tr>; })}
    </tbody></table>
  );
}

/** Problems with the story on the draft, if any (a cameo recast, a script changed under it). */
export function useStoryProblems(): number {
  const g = useGame();
  const ctx = ctxOf(g);
  const { offer, story, cast } = g.draft;
  return ctx && offer && story ? storyProblems(ctx, offer.pitch.script, story, storyParts(ctx, offer.pitch.script, cast)).length : 0;
}

export function StoryStep() {
  const g = useGame();
  const ctx = ctxOf(g);
  const { offer, directorId, cast } = g.draft;
  const script = offer?.pitch.script;
  const draft = useMemo(() => (ctx && script ? storyDraft(ctx, script) : []), [ctx?.db, script]);
  const card = g.draft.story ?? draft;
  const [at, setAt] = useState(0);
  const [rolls, setRolls] = useState(1);
  const [keep, setKeep] = useState<ReadonlySet<number>>(() => new Set(card.flatMap((s, i) => (JSON.stringify(s) !== JSON.stringify(draft[i]) ? [i] : []))));
  const [gambles, setGambles] = useState(false);
  if (!ctx || !script || !g.save) return null;
  const parts = storyParts(ctx, script, cast);
  const problems = storyProblems(ctx, script, card, parts);
  const gone = deadProblems(ctx, g.save, cast, g.draft.story);
  /** Put a return in the opening (or wherever there is room) for someone who died in an earlier film. */
  const revive = (characterId: string) => {
    const partId = cast.find((c) => c?.characterId === characterId)?.partId;
    const b = Object.values(ctx.db.story_beats).find((x) => x.byHand && x.returns.length && !card.some((s) => s.beatId === x.id) && card.some((s) => x.segments.includes(s.segment)));
    const i = b ? card.findIndex((s) => b.segments.includes(s.segment)) : -1;
    if (b && partId && i >= 0) { put(i, { segment: card[i]!.segment, beatId: b.id, who: { [b.returns[0]!]: partId }, way: 0 }); setAt(i); }
  };
  const kind = storyKind(ctx, script);
  const director = directorId ? ctx.db.directors[directorId] : undefined;
  const idea = director ? directorPitch(ctx, script, card, parts, director, g.save.date, keep) : null;
  const set = (next: StoryCard, lock?: number) => {
    const same = JSON.stringify(next) === JSON.stringify(draft);
    g.setDraft({ story: same ? undefined : next, beatIds: scoredOn(ctx, next) });
    if (lock !== undefined) setKeep(new Set([...keep, lock]));
  };
  const put = (i: number, slot: StorySlot) => set(card.map((s, k) => (k === i ? slot : s)), i);
  const toggle = (i: number) => { const k = new Set(keep); if (!k.delete(i)) k.add(i); setKeep(k); };
  const quick = (style: StoryStyle) => { set(fillStory(ctx, script, card, parts, new Rng(`${script.id}:fill:${style}:${rolls}`), { style, keep, scored: true })); setRolls(rolls + 1); };
  const slot = card[at] ?? card[0]!;
  const beat = slot.beatId ? ctx.db.story_beats[slot.beatId] : undefined;
  const choices = beatChoices(ctx, script, card, at, parts);
  const shown = choices.filter((c) => c.home !== 'gamble' || gambles);
  const scored = ctx.cfg.story.score.enabled;
  const plan = { script, studioId: g.save.studioId, directorId: directorId ?? '', cast: cast.flatMap((c) => (c ? [c] : [])), budget: offer.budgetNeeded, shootDate: g.save.date };
  const forecast = scored ? storyForecast(ctx, g.save, plan, card, g.draft.release ?? earliestRelease(ctx, g.save, script)) : null;
  const full = card.filter((s) => s.beatId).length;
  const counted = scoredOn(ctx, card).length;
  const free = ctx.cfg.beats.free;
  return (
    <div className="story">
      <div className="st-top">
        <h1>Story{kind && <span className="sub"> {kind.name}</span>}</h1>
        <span className="sub">Fill what isn't locked:</span>
        {STYLES.map(([k, name, note]) => <button key={k} title={note} onClick={() => quick(k)}>{name}</button>)}
        <button disabled={!g.draft.story} onClick={() => { set(draft); setKeep(new Set()); }}>Back to the script</button>
        <span className="st-count">{forecast && <b className={forecast.tone}>{forecast.overall}. </b>}<b>{full} of {card.length}</b> filled</span>
      </div>
      <div className="st-cols">
        <div className="st-card" role="list" aria-label="The story">
          {card.map((s, i) => {
            const b = s.beatId ? ctx.db.story_beats[s.beatId] : undefined;
            const hint = storyHint(ctx, s, cast, g.save!.date);
            const f = forecast?.moments.find((m) => m.at === i);
            const wrong = problems.filter((p) => p.at === i);
            return (
              <div key={i} role="listitem" className={`st-slot ${i === at ? 'on' : ''}`} onClick={() => setAt(i)}>
                <span className="st-seg">{card[i - 1]?.segment === s.segment ? '' : SEGMENT_NAMES[s.segment]}</span>
                <div><b>{b ? `${storyLine(ctx, parts, s)}.` : 'Left to the script'}</b>
                  <div className="sub">{b?.name}{f && <> · <span className={f.word === 'strong' ? 'good' : f.word === 'weak' ? 'bad' : ''}>{f.word}</span>{f.notes.length > 0 && `, ${f.notes.join(', ')}`}</>}{!f && hint && <>{b && ' · '}{personName(hint.actor)}: <span className={hint.verdict === 'stretch' ? 'bad' : hint.verdict === 'right' ? 'good' : ''}>{HINT[hint.verdict]}</span></>}{b && !b.storyOnly && <> · <em>{effect(b) || 'counts'}</em></>}</div>
                  {wrong.map((p) => <div key={p.text} className="bad">{p.text}</div>)}
                </div>
                <button className="st-lock" aria-pressed={keep.has(i)} title="Locked moments stay when you fill the rest" onClick={(e) => { e.stopPropagation(); toggle(i); }}>{keep.has(i) ? 'Locked' : 'Lock'}</button>
              </div>
            );
          })}
          {gone.map((x) => <div key={x.characterId} className="st-idea"><div className="bad">{x.text}</div><button onClick={() => revive(x.characterId)}>Bring them back</button></div>)}
          {idea && director && (
            <div className="st-idea"><div><b>{personName(director)}</b> <span className="sub">has {STRENGTH[idea.strength]} and suggests, for the {SEGMENT_NAMES[idea.slot.segment].toLowerCase()}:</span><div>{storyLine(ctx, parts, idea.slot)}.</div></div>
              <button onClick={() => { put(idea.at, idea.slot); setAt(idea.at); }}>Take it</button></div>
          )}
          <p className="sub st-note">A story straight from the script changes nothing. Moments with a figure beside them count: the first {free} are free, more crowd the film{counted > free ? <span className="bad"> ({counted} now)</span> : ''}{scored ? '. Every change is weighed against the script\u2019s own story, by who has to pull it off, what set it up and how often audiences have seen it.' : '. The others tell the story, and don\u2019t move scores yet.'}{forecast?.combos.map((x) => <span key={x.id} className={x.points > 0 ? 'good' : 'bad'}> {x.name}.</span>)}</p>
        </div>
        <div className="st-pick">
          <h2>{SEGMENT_NAMES[slot.segment]}</h2>
          {beat && (
            <div className="st-edit">
              {beat.ways.length > 1 && <label>How it goes
                <select value={slot.way} onChange={(e) => {
                  const way = Number(e.target.value);
                  const made = rolesOf(beat, way).every((r) => slot.who[r.key]) ? slot.who : { ...storySlotFor(ctx, script, card, at, { ...beat, ways: [beat.ways[way]!] }, parts, 0)?.who, ...slot.who };
                  put(at, { ...slot, way, who: Object.fromEntries(rolesOf(beat, way).flatMap((r) => (made[r.key] ? [[r.key, made[r.key]!]] : []))) });
                }}>{beat.ways.map((w, i) => <option key={w} value={i}>{storyLine(ctx, parts, { ...slot, way: i, who: { ...storySlotFor(ctx, script, card, at, { ...beat, ways: [w] }, parts, 0)?.who, ...slot.who } })}</option>)}</select></label>}
              {rolesOf(beat, slot.way).map((r, i) => (
                <label key={r.key}>{i === 0 ? 'Who' : 'And'}
                  <select value={slot.who[r.key] ?? ''} onChange={(e) => {
                    // Choosing someone already in the scene swaps the two.
                    const other = Object.keys(slot.who).find((k) => k !== r.key && slot.who[k] === e.target.value);
                    put(at, { ...slot, who: { ...slot.who, [r.key]: e.target.value, ...(other ? { [other]: slot.who[r.key]! } : {}) } });
                  }}>
                    {!parts.some((p) => p.id === slot.who[r.key]) && <option value={slot.who[r.key] ?? ''}>Choose</option>}
                    {parts.map((p) => { const a = ctx.db.actors[cast.find((c) => c?.partId === p.id)?.personId ?? '']; return <option key={p.id} value={p.id} disabled={r.adult && p.character.age.min < 18}>{p.character.name} ({a ? personName(a) : p.character.type})</option>; })}
                  </select></label>
              ))}
            </div>
          )}
          <div className="st-list">
            <button className={`st-beat ${!beat ? 'on' : ''}`} onClick={() => put(at, { segment: slot.segment, beatId: null, who: {}, way: 0 })}><b>Left to the script</b><span className="sub">Nothing worth naming.</span></button>
            {shown.map(({ beat: b, home, blocked }) => (
              <button key={b.id} className={`st-beat ${b.id === slot.beatId ? 'on' : ''}`} disabled={!!blocked} onClick={() => { const s = storySlotFor(ctx, script, card, at, b, parts, 0); if (s && b.id !== slot.beatId) put(at, s); }}>
                <b>{b.name}{home === 'kind' && <em> {kind?.name}</em>}{home === 'gamble' && <em className="bad"> a gamble here</em>}</b>
                <span className="sub">{blocked ?? b.description}{!b.storyOnly && <em> {effect(b) || 'counts'}</em>}</span>
              </button>
            ))}
            <button className="st-more" onClick={() => setGambles(!gambles)}>{gambles ? 'Hide' : 'Show'} {choices.length - choices.filter((c) => c.home !== 'gamble').length} that would be a gamble here</button>
          </div>
        </div>
      </div>
      <div className="next"><CastSoFar />
        <button onClick={() => g.setPhase('production')}>← Back</button>
        <button className="primary" disabled={problems.length + gone.length > 0} title={problems[0]?.text ?? gone[0]?.text} onClick={() => g.setPhase('release')}>Plan the release →</button>
      </div>
    </div>
  );
}
