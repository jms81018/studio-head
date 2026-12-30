/**
 * Where scripts come from: submissions that follow the studio's focus, scripts written to order
 * (commissions), and the setting that turns unsolicited submissions off.
 *
 * Only the genre of a submission follows the focus. Every script's hidden quality is drawn exactly
 * as before (the same distribution, the desk's prestige shift), so a commission gets you the script
 * you asked for, not a better one.
 */
import type { GameDate } from '../model/world';
import { absWeek } from '../ai/bots';
import { budgetNeeded, type SimContext } from '../sim/quality';
import { generatePitch, scriptPrice, titleWords } from '../sim/pitch';
import { directorFee } from '../sim/salary';
import { isWorking } from '../sim/aging';
import { Rng } from '../rng/rng';
import { developmentCap } from './schedule';
import type { Commission, CommissionScope, HeldScript, PlaySave, Subject, Submissions } from './state';
import { subjectLine, subjectParts, subjectProblems } from './subject';
import { deskQualityShift } from './desk';
import { poolCharacter } from './characters';

// ─── Focus ──────────────────────────────────────────────────────────────────

export interface ScriptFocus {
  /** Genre id → weight. Empty = no focus (any genre, evenly). */
  weights: Record<string, number>;
  /** Only focus genres arrive. */
  hard: boolean;
  /** Share of soft-focus submissions drawn from the focus (lowered so one genre can't take over). */
  share: number;
}

/** The submissions setting in force: the save's own, else the studio's pack default, else on. */
export function submissionsSetting(ctx: SimContext, play: PlaySave): Submissions {
  return play.settings?.submissions ?? ctx.db.studios[play.studioId]?.submissions ?? 'on';
}

/** The studio's script focus: pack focus (or its genre specialties) plus what the player has greenlit. */
export function studioFocus(ctx: SimContext, play: PlaySave): ScriptFocus {
  const studio = ctx.db.studios[play.studioId];
  const packGenres = studio?.scriptFocus && Object.keys(studio.scriptFocus.genres).length ? studio.scriptFocus.genres : studio?.genreSpecialties ?? {};
  const weights: Record<string, number> = {};
  const add = (g: string, w: number) => { if (w > 0 && ctx.db.genres[g]) weights[g] = (weights[g] ?? 0) + w; };
  for (const [g, w] of Object.entries(packGenres)) add(g, w);
  const hard = !!studio?.scriptFocus?.hard || submissionsSetting(ctx, play) === 'focus';
  // A pack's hard focus is fixed; otherwise agents send more of what you buy.
  const f = ctx.cfg.scriptSupply.focusShare;
  const nGenres = Math.max(1, Object.keys(ctx.db.genres).length);
  const prob = (w: Record<string, number>, g: string, sh: number) => {
    const t = Object.values(w).reduce((a, b) => a + b, 0);
    return (t > 0 ? sh * (w[g] ?? 0) / t : 0) + (1 - sh) / nGenres;
  };
  const pack = { ...weights };
  let share = f;
  if (!studio?.scriptFocus?.hard) for (const [g, w] of Object.entries(play.focusLearned ?? {})) add(g, w);
  // What you greenlight can't make a genre more likely than maxLearnedShare of submissions, or than
  // its own pack focus makes it: the excess goes back to "any genre".
  const t = Object.values(weights).reduce((a, b) => a + b, 0);
  for (const g of Object.keys(weights)) {
    const cap = Math.max(ctx.cfg.scriptSupply.maxLearnedShare, Object.keys(pack).length ? prob(pack, g, f) : 0);
    const pg = weights[g]! / t;
    if (prob(weights, g, share) > cap && pg > 1 / nGenres) share = Math.min(share, (cap - 1 / nGenres) / (pg - 1 / nGenres));
  }
  return { weights, hard, share: Math.min(f, share) };
}

/** Is any focus in play for this desk? (Soft focus only once it is switched on; a hard focus always.) */
export function focusActive(ctx: SimContext, focus: ScriptFocus): boolean {
  return Object.keys(focus.weights).length > 0 && (focus.hard || ctx.cfg.scriptSupply.focusEnabled);
}

/**
 * Pick the genre for one submission, or undefined for "any genre" (the old behaviour). Draws from the
 * rng only when a focus is active, so studios without one see exactly the scripts they used to.
 */
export function pickSubmissionGenre(ctx: SimContext, focus: ScriptFocus, rng: Rng): string | undefined {
  if (!focusActive(ctx, focus)) return undefined;
  if (!focus.hard && !rng.chance(focus.share)) return undefined;
  const entries = Object.entries(focus.weights);
  return rng.weighted(entries, ([, w]) => w)[0];
}

/** After a greenlight, the studio's focus drifts toward that genre (not under a hard focus, nor before the focus is on). */
export function learnFocus(ctx: SimContext, play: PlaySave, genre: string): Record<string, number> | undefined {
  const s = ctx.cfg.scriptSupply;
  if (!s.focusEnabled || studioFocus(ctx, play).hard || s.learnStep <= 0) return play.focusLearned;
  const learned = { ...(play.focusLearned ?? {}) };
  learned[genre] = Math.min(s.learnMax, (learned[genre] ?? 0) + s.learnStep);
  return learned;
}

// ─── Commissions ────────────────────────────────────────────────────────────

export interface CommissionRequest {
  genre: string;
  scope: CommissionScope;
  directorId?: string;
  /** The title. Left out: the writers pick one. */
  title?: string;
  /** Who it is about. Left out: an original idea. */
  about?: Subject;
  /** Half the time: for more money, or for a rougher script. */
  rush?: 'paid' | 'fast';
}

export interface CommissionQuote {
  fee: number;
  /** The director's fee, locked now and paid at greenlight. */
  directorFee?: number;
  /** Weeks until the script arrives, as a range (the exact week is drawn when ordered). */
  weeks: [number, number];
  budgetNeeded: number;
}

export function commissionQuote(ctx: SimContext, play: PlaySave, req: CommissionRequest): CommissionQuote {
  const c = ctx.cfg.scriptSupply.commission;
  const scope = c.scopes[req.scope];
  const genre = ctx.db.genres[req.genre];
  const fee = genre ? scriptPrice(ctx, { id: 'quote', title: '', logline: '', genre: req.genre, quality: 50, scope }, c.feeGrade, play.date.year) : 0;
  const extra = (req.scope === 'big' ? c.bigExtraWeeks : 0) + (req.directorId ? c.directorExtraWeeks : 0);
  const hurry = req.rush ? c.rush[req.rush] : undefined, wait = (w: number) => (hurry ? Math.max(2, Math.round((w + extra) * hurry.weeks)) : w + extra);
  const d = req.directorId ? ctx.db.directors[req.directorId] : undefined;
  return {
    fee: hurry ? Math.round(fee * hurry.fee) : fee,
    ...(d ? { directorFee: Math.round(directorFee(ctx, d, play.date)) } : {}),
    weeks: [wait(c.weeks[0]), wait(c.weeks[1])],
    budgetNeeded: genre ? Math.round(budgetNeeded(ctx, genre, scope, play.date.year)) : 0,
  };
}

/** Development slots in use: scripts held plus scripts being written. */
export const developmentUsed = (play: PlaySave) => play.development.length + (play.commissions?.length ?? 0);

/** Why this commission can't be ordered now (empty = it can). */
export function commissionProblems(ctx: SimContext, play: PlaySave, req: CommissionRequest): string[] {
  const out: string[] = [];
  if (!ctx.db.genres[req.genre]) out.push('Pick a genre.');
  const focus = studioFocus(ctx, play);
  if (ctx.db.studios[play.studioId]?.scriptFocus?.hard && Object.keys(focus.weights).length && !focus.weights[req.genre]) out.push('This studio only develops its own kind of picture.');
  const cap = developmentCap(ctx, ctx.db.studios[play.studioId]);
  if (developmentUsed(play) >= cap) out.push(`The studio already has ${cap} scripts in development or being written, its limit.`);
  if (req.directorId) {
    const d = ctx.db.directors[req.directorId];
    if (!d || !isWorking(ctx.cfg, d, play.date.year)) out.push('That director isn\'t available.');
  }
  if (req.about) out.push(...subjectProblems(ctx, play, req.about));
  const q = commissionQuote(ctx, play, req);
  if (q.fee > play.cash) out.push(`Not enough cash: the fee is due now and you have less than it.`);
  return out;
}

/** Order a script. The fee is paid now; the script arrives some weeks later. Returns a new save. */
export function orderCommission(ctx: SimContext, play: PlaySave, req: CommissionRequest, title = req.title?.trim()): PlaySave {
  const problems = commissionProblems(ctx, play, req);
  if (problems.length) throw new Error(problems.join(' '));
  const q = commissionQuote(ctx, play, req);
  const n = (play.commissionCounter ?? 0) + 1;
  const id = `c${n}`;
  const rng = new Rng(`${play.saveSeed}:commission:${id}`);
  const commission: Commission = {
    id, genre: req.genre, scope: req.scope, fee: q.fee, ordered: play.date,
    due: absWeek(play.date) + rng.int(q.weeks[0], q.weeks[1]),
    ...(req.directorId && q.directorFee !== undefined ? { director: { id: req.directorId, fee: q.directorFee } } : {}), ...(title ? { title } : {}),
    ...(req.about ? { about: req.about } : {}), ...(req.rush ? { rush: req.rush } : {}),
  };
  const ledger = play.ledger.map((l) => ({ ...l }));
  let year = ledger.find((l) => l.year === play.date.year);
  if (!year) { year = { year: play.date.year, spent: 0, marketing: 0, overhead: 0, theatrical: 0, ancillary: 0 }; ledger.push(year); }
  year.spent += q.fee;
  return { ...play, cash: play.cash - q.fee, ledger, commissions: [...(play.commissions ?? []), commission], commissionCounter: n };
}

/** The world a script about somebody known is set in. */
const worldOf = (ctx: SimContext, play: PlaySave, s: Subject): { world?: string } => { const id = s.characters.flatMap((c) => poolCharacter(ctx, play, c)?.source?.id ?? [])[0]; return id && ctx.db.properties[id] ? { world: id } : {}; };

/**
 * Scripts written to order that are due by this week, turned into held scripts. Quality is drawn
 * from the same distribution as the desk's (with its prestige shift); the scope is the one asked for.
 */
export function deliverCommissions(ctx: SimContext, play: PlaySave, date: GameDate): { delivered: HeldScript[]; waiting: Commission[] } {
  const now = absWeek(date);
  const delivered: HeldScript[] = [];
  const waiting: Commission[] = [];
  const avoidWords = new Set([...play.slate.map((p) => p.pitch.script.title), ...play.development.map((h) => h.pitch.script.title)].flatMap(titleWords));
  for (const c of play.commissions ?? []) {
    if (c.due > now) { waiting.push(c); continue; }
    const rng = new Rng(`${play.saveSeed}:commission:${c.id}:script`);
    const draw = { qualityShift: deskQualityShift(ctx, play) + (c.rush ? ctx.cfg.scriptSupply.commission.rush[c.rush].quality : 0), avoidWords };
    let pitch = generatePitch(ctx, rng, c.genre, draw);
    // A draft that fails is usually sent back once, and the better of the two is delivered.
    const again = ctx.cfg.scriptSupply.commission.secondDraft;
    if (again.enabled && pitch.script.quality < again.below && rng.chance(again.chance)) {
      const second = generatePitch(ctx, rng, c.genre, draw);
      if (second.script.quality > pitch.script.quality) pitch = second;
    }
    const scope = ctx.cfg.scriptSupply.commission.scopes[c.scope];
    const script = { ...pitch.script, scope, ...(c.title ? { title: c.title } : {}), ...(c.about ? { logline: subjectLine(ctx, play, c.about, c.id), ...worldOf(ctx, play, c.about) } : {}) };
    const genre = ctx.db.genres[c.genre]!;
    delivered.push({
      pitch: { ...pitch, script }, price: c.fee, budgetNeeded: Math.round(budgetNeeded(ctx, genre, scope, date.year)),
      bought: date, commissioned: true, ...(c.about ? { about: c.about, characters: subjectParts(ctx, play, script, c.about.characters) } : {}), ...(c.director ? { director: c.director } : {}),
    });
  }
  return { delivered, waiting };
}
