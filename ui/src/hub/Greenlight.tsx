import { useMemo } from 'react';
import { lengthOn, minutesText, crossoverSources, freeVersion, poolCharacter, promisesKeptBy, contentBeats, storyDraft, absWeek, earliestRelease, fromAbsWeek, greenlightCosts, ratingEffects, knownPull, rightsCut, versionEffect, outlookFor, scheduleFor, suggestedMarketing, type CastSlot } from '../../../engine';
import { dateLabel, money, personName } from '../game/format';
import { ctxOf, useGame, type Phase } from '../game/store';
import { FilmPoster, posterOfScript } from '../design/art';
import { OutlookCard } from './OutlookCard';
import { StoryStep } from '../play/StoryStep';
import { CastStep, DirectorStep, PitchStep, ProductionStep, ReleaseStep } from '../play/steps';

const STEPS: { phase: Phase; label: string }[] = [
  { phase: 'pitch', label: 'Pitch' }, { phase: 'director', label: 'Director' }, { phase: 'cast', label: 'Cast' },
  { phase: 'production', label: 'Production' }, { phase: 'story', label: 'Story' }, { phase: 'release', label: 'Release' },
];

/** The steps of making one film, from pitch to release plan, with the greenlight sheet beside them. */
export function GreenlightFlow() {
  const g = useGame();
  const ctx = ctxOf(g);
  const costs = useMemo(() => {
    const d = g.draft;
    if (!ctx || !g.save || !d.offer) return null;
    const cast = d.cast.filter((c): c is CastSlot => c !== null);
    return greenlightCosts(ctx, g.save, {
      pitch: d.offer.pitch, directorId: d.directorId ?? '', cast, budget: d.offer.budgetNeeded * d.budgetRatio, marketing: d.marketing ?? 0, ...(d.prep ? { prep: d.prep } : {}), ...(d.partner ? { partner: d.partner } : {}),
    });
  }, [ctx?.db, g.save, g.draft]);
  // What it has to make and probably will. Until they are chosen: the first free date and a normal campaign.
  const outlook = useMemo(() => {
    const d = g.draft;
    if (!ctx || !g.save || !d.offer || !costs || !d.directorId || !d.cast.some((c) => c && (c.role === 'lead' || c.role === 'voice'))) return null;
    const { script } = d.offer.pitch;
    const release = d.release ?? earliestRelease(ctx, g.save, script, d.prep);
    const marketing = d.marketing ?? suggestedMarketing(ctx, ctx.db.genres[script.genre]!, script.scope, release.year);
    return outlookFor(ctx, g.save, {
      pitch: d.offer.pitch, cast: d.cast.filter((c): c is CastSlot => c !== null), budget: d.offer.budgetNeeded * d.budgetRatio, marketing, release, greenlit: g.save.date, beatIds: d.beatIds, ...(d.story ? { story: d.story } : {}),
      ...(d.content ? { content: d.content } : {}), ...(d.prep ? { prep: d.prep } : {}), ...(costs.partnerIs ? { partner: costs.partnerIs } : {}), known: knownPull(ctx, g.save, g.world, d.cast), ...((v) => (v.open || v.audience ? { version: { open: v.open, audience: v.audience } } : {}))(versionEffect(ctx, g.save, g.world, { cast: d.cast, genre: script.genre })), ...(rightsCut(ctx, g.save, d.cast) ? { rightsCut: rightsCut(ctx, g.save, d.cast) } : {}),
    }, costs.total + (marketing - costs.marketing) * (costs.partnerIs?.co ? 1 - costs.partnerIs.share : 1));
  }, [ctx?.db, g.save, g.draft, costs]);
  if (!ctx || !g.save) return null;
  const stepIdx = Math.max(0, STEPS.findIndex((s) => s.phase === g.phase));
  const phase = STEPS[stepIdx]!.phase;
  const d = g.draft;
  return (
    <div className="desk">
      <div>
        <div className="steps">
          {STEPS.map((s, i) => (
            <button key={s.phase} className={`${i === stepIdx ? 'on' : ''} ${i < stepIdx ? 'done' : ''}`} disabled={i > stepIdx} onClick={() => g.setPhase(s.phase)}>{i + 1}. {s.label}</button>
          ))}
        </div>
        {phase === 'pitch' && <PitchStep />}
        {phase === 'director' && <DirectorStep />}
        {phase === 'cast' && <CastStep />}
        {phase === 'production' && <ProductionStep />}
        {phase === 'story' && <StoryStep />}
        {phase === 'release' && <ReleaseStep />}
      </div>

      <aside className="sheet panel">
        {outlook && <><h2>Outlook</h2><OutlookCard o={outlook} note={!d.release || d.marketing === undefined ? 'With a normal campaign on the first free date until you choose.' : 'From the readers\u2019 grade, the cast, the campaign and the calendar.'} /></>}
        <h2>Greenlight sheet</h2>
        {d.offer ? (
          <FilmPoster title={d.offer.pitch.script.title} genreId={d.offer.pitch.script.genre} year={(d.release ?? g.save.date).year}
            poster={posterOfScript(ctx.db, d.offer.pitch.script, d.cast.flatMap((c) => (c && (c.role === 'lead' || c.role === 'voice') ? [c.personId] : [])))}
            studio={ctx.db.studios[g.save.studioId]!.name} director={d.directorId ? ctx.db.directors[d.directorId] : undefined}
            cast={d.cast.filter((c) => c && (c.role === 'lead' || c.role === 'voice')).map((c) => ctx.db.actors[c!.personId]!).filter(Boolean)} />
        ) : <div className="sub">No script yet.</div>}
        {d.offer && costs && (
          <table className="kv"><tbody>
            <tr><td>Script</td><td>{d.offer.pitch.script.title} <span className="sub">({d.offer.pitch.coverage})</span></td></tr>
            <tr><td>Director</td><td>{d.directorId ? personName(ctx.db.directors[d.directorId]!) : '—'}</td></tr>
            {([['Lead', ['lead']], ['Voices', ['voice']], ['Co-lead', ['co_lead']], ['Supporting', ['supporting']], ['Ensemble', ['ensemble']], ['Cameo', ['cameo']]] as const).map(([label, roles]) => {
              const names = d.cast.filter((c) => c && (roles as readonly string[]).includes(c.role)).map((c) => personName(ctx.db.actors[c!.personId]!));
              return names.length > 0 && <tr key={label}><td>{label}</td><td>{names.join(', ')}</td></tr>;
            })}
            {(() => { const ids = Object.values(d.characters ?? {}); const x = crossoverSources(ctx, g.save!, ids); return ids.length > 0 && <tr><td>{x.length ? 'Crossover' : 'Characters'}</td><td>{x.length ? x.join(' and ') : ids.map((id) => poolCharacter(ctx, g.save!, id)?.name).join(', ')}</td></tr>; })()}
            {promisesKeptBy(g.save!, Object.values(d.characters ?? {})).map((x) => <tr key={x.id}><td>Continues</td><td>‘{x.title}’, as we promised</td></tr>)}
            {Object.values(d.characters ?? {}).map((id) => { const v = freeVersion(ctx, g.save!, id); return v && <tr key={id}><td>{poolCharacter(ctx, g.save!, id)?.name}</td><td><span className="sub">You can use: {v.can.map((x) => x.name).join('; ') || 'nothing yet'}.{v.not.length > 0 && ` Still owned: ${v.not.map((x) => x.name).join('; ')}.`}</span></td></tr>; })}
            {versionEffect(ctx, g.save!, g.world, { cast: d.cast, genre: d.offer.pitch.script.genre }).lines.map((l) => <tr key={l.text}><td>Version</td><td>{l.text} <span className={l.good ? 'good' : 'bad'}>{l.by}</span></td></tr>)}
            <tr><td>Rating</td><td>{ratingEffects(ctx, ctx.db.genres[d.offer.pitch.script.genre]!, ctx.db.studios[g.save.studioId]!, d.content, contentBeats(ctx, d.beatIds, d.story, () => storyDraft(ctx, d.offer!.pitch.script)), (d.release ?? g.save.date).year).rating}</td></tr>
            <tr><td>Story</td><td>{d.story ? 'Your version' : 'As written'}{d.beatIds.length > 0 && <span className="sub"> {d.beatIds.map((b) => ctx.db.story_beats[b]?.name).join(', ')}</span>}</td></tr>
            {d.offer.pitch.script.length && lengthOn(ctx) && <tr><td>Length</td><td>{minutesText(d.offer.pitch.script.length.minutes)} <span className="sub">usual {minutesText(d.offer.pitch.script.length.usual)}</span></td></tr>}
            <tr><td>Schedule</td><td>{(() => {
              const sc = scheduleFor(ctx, d.offer.pitch.script, absWeek(g.save.date), d.prep);
              return <>shoot {sc.wrap - sc.shootStart} wk, post {sc.ready - sc.wrap} wk; ready {dateLabel(fromAbsWeek(sc.ready))}{d.release ? `, ${absWeek(d.release) - sc.ready} wk to spare` : ''}</>;
            })()}</td></tr>
            <tr><td>Release</td><td>{d.release ? dateLabel(d.release) : '—'}</td></tr>
            {costs.scriptPaid && <tr><td>Script</td><td>{money(costs.script)}, already paid</td></tr>}
            {costs.partner > 0 && <tr><td>Partner</td><td>{ctx.db.studios[costs.partnerIs!.studioId]?.name}: {money(costs.partner)} for {Math.round(costs.partnerIs!.share * 100)}%</td></tr>}
            <tr><td>Due now</td><td className={costs.upfront > g.save.cash ? 'bad' : ''}>{money(costs.upfront)}</td></tr>
            <tr className="total"><td>Total cost</td><td>{money(costs.total)}</td></tr>
            <tr><td>Cash after greenlight</td><td>{money(g.save.cash - costs.upfront)}</td></tr>
          </tbody></table>
        )}
      </aside>
    </div>
  );
}
