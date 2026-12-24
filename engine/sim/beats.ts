import type { StoryBeat } from '../model/entities';
import type { Rng } from '../rng/rng';
import type { SimContext } from './quality';

export interface BeatResult {
  beatId: string;
  name: string;
  quality: number;
  hype: number;
  audience: number;
  fanReaction: number;
  sequelSetup: number;
}

export interface BeatsOutcome {
  beats: BeatResult[];
  /** Beats that were asked for but can't be used (unknown, wrong genre, needs a franchise). */
  rejected: { beatId: string; reason: string }[];
  qualityTotal: number;
  crowdingPenalty: number;
  hypePct: number;
  audience: number;
  fanReactionPct: number;
  sequelSetup: number;
}

/** The beats that change a film. The rest are only told (story booking, stage S1). */
export const scoredBeats = (ctx: SimContext): StoryBeat[] => Object.values(ctx.db.story_beats).filter((b) => !b.storyOnly);

/** Can this beat go in this film? */
export function beatAllowed(beat: StoryBeat, genreId: string, isFranchise: boolean): string | null {
  if (beat.genres && !beat.genres.includes(genreId)) return 'not available for this genre';
  if (beat.requiresFranchise && !isFranchise) return 'needs a franchise film';
  return null;
}

/** Apply the booked story beats. Execution depends on the director. */
export function applyBeats(ctx: SimContext, beatIds: readonly string[], genreId: string, isFranchise: boolean, directorExecution: number, rng: Rng): BeatsOutcome {
  const out: BeatsOutcome = { beats: [], rejected: [], qualityTotal: 0, crowdingPenalty: 0, hypePct: 0, audience: 0, fanReactionPct: 0, sequelSetup: 0 };
  const seen = new Set<string>();
  for (const id of beatIds) {
    const beat = ctx.db.story_beats[id];
    if (!beat) { out.rejected.push({ beatId: id, reason: 'unknown beat' }); continue; }
    if (seen.has(id)) { out.rejected.push({ beatId: id, reason: 'already booked' }); continue; }
    const why = beatAllowed(beat, genreId, isFranchise);
    if (why) { out.rejected.push({ beatId: id, reason: why }); continue; }
    seen.add(id);
    const q = beat.quality.base + beat.quality.skill * (directorExecution - 60) / 40 + rng.normal(0, beat.quality.sd);
    out.beats.push({ beatId: id, name: beat.name, quality: q, hype: beat.hype, audience: beat.audience, fanReaction: beat.fanReaction, sequelSetup: beat.sequelSetup });
  }
  const extra = Math.max(0, out.beats.length - ctx.cfg.beats.free);
  out.crowdingPenalty = extra * ctx.cfg.beats.crowdingPenalty;
  out.qualityTotal = out.beats.reduce((s, b) => s + b.quality, 0) - out.crowdingPenalty;
  out.hypePct = out.beats.reduce((s, b) => s + b.hype, 0);
  out.audience = out.beats.reduce((s, b) => s + b.audience, 0);
  out.fanReactionPct = out.beats.reduce((s, b) => s + b.fanReaction, 0);
  out.sequelSetup = out.beats.reduce((s, b) => s + b.sequelSetup, 0);
  return out;
}
