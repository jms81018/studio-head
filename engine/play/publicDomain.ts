/**
 * What audiences make of works anyone can film (docs/proposals/rights.md, R6): curiosity about the first free version, less for each one after,
 * anger at a clashing tone, comparison with the owner's own films, and an owner who sells theirs as the official one.
 * Small studios make free versions too, on dice of their own. Off until the owner has seen it measured: rights.versions.enabled.
 */
import { absWeek } from '../ai/bots';
import type { Property } from '../model/entities';
import type { CastSlot } from '../model/production';
import type { FilmRecord } from '../model/world';
import { Rng } from '../rng/rng';
import type { SaveWorld } from '../save/save';
import type { SimContext } from '../sim/quality';
import { clamp } from '../sim/util';
import { popularityNow } from './characters';
import { pay } from './contracts';
import { campaignOf } from './campaign';
import { filmGrants, isPublic, onlyFreeVersion, propertyFreeYear, rightsOn } from './rights';
import type { PlaySave, Production } from './state';

type Films = Pick<SaveWorld, 'films'>;
export const versionsOn = (ctx: SimContext, play: PlaySave) => ctx.cfg.rights.versions.enabled && rightsOn(play);

/** Does this studio own the film rights for good? */
const owns = (ctx: SimContext, play: PlaySave, p: Property, studioId: string) => p.holderId === studioId || filmGrants(ctx, play, p.id).some((g) => g.studioId === studioId && g.kind === 'owned');
const isOf = (p: Property, f: { credits: readonly { characterId?: string | undefined; role: string }[] }) => f.credits.some((c) => c.role !== 'cameo' && !!c.characterId && p.characters.includes(c.characterId));

export interface Versions { free: FilmRecord[]; owner: FilmRecord[] }
/** Films of a work that have opened: the free versions of the last `years`, and the owner's. */
export function versionsOf(ctx: SimContext, play: PlaySave, world: Films, p: Property, years: number): Versions {
  const now = absWeek(play.date), from = propertyFreeYear(ctx, p) ?? Infinity;
  const recent = (world.films as FilmRecord[]).filter((f) => { const w = absWeek({ year: f.year, week: f.week ?? 1 }); return w <= now && now - w < years * 52 && isOf(p, f); });
  return { free: recent.filter((f) => f.year >= from && !owns(ctx, play, p, f.studioId)), owner: recent.filter((f) => owns(ctx, play, p, f.studioId)) };
}

/** The work a film is about: its best-billed borrowed character's. */
function workOf(ctx: SimContext, cast: readonly (CastSlot | null)[]): { property: Property; characterId: string } | undefined {
  for (const role of ['lead', 'voice', 'co_lead']) for (const c of cast) {
    const property = c?.role === role ? ctx.db.properties[ctx.db.characters[c.characterId ?? '']?.propertyId ?? ''] : undefined;
    if (property) return { property, characterId: c!.characterId! };
  }
  return undefined;
}

export interface VersionEffect { /** Added to the opening, as a share. */ open: number; /** Audience points. */ audience: number; lines: { text: string; by: string; good: boolean }[] }
const NONE: VersionEffect = { open: 0, audience: 0, lines: [] };
const pct = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(Math.round(x * 100))}% opening`;

/** What being a version of something does to one of our films. */
export function versionEffect(ctx: SimContext, play: PlaySave, world: Films, film: { cast: readonly (CastSlot | null)[]; genre: string; official?: number }): VersionEffect {
  const work = versionsOn(ctx, play) ? workOf(ctx, film.cast) : undefined;
  if (!work) return NONE;
  const c = ctx.cfg.rights.versions, { property: p } = work, out: VersionEffect = { open: 0, audience: 0, lines: [] };
  const add = (open: number, audience: number, text: string) => {
    if (!open && !audience) return;
    out.open += open; out.audience += audience;
    out.lines.push({ text, by: open ? pct(open) : `${audience > 0 ? '+' : '−'}${Math.abs(audience)} with audiences`, good: open + audience > 0 });
  };
  if (onlyFreeVersion(ctx, play, p)) {
    const seen = versionsOf(ctx, play, world, p, c.window).free.length;
    add(Math.round(c.curiosity * Math.pow(0.5, seen) * 1000) / 1000, 0, seen ? `Version number ${seen + 1} of ‘${p.name}’ in ${c.window} years` : `The first free ‘${p.name}’: people are curious`);
    const last = versionsOf(ctx, play, world, p, c.ownerYears).owner.sort((a, b) => absWeek({ year: b.year, week: b.week ?? 1 }) - absWeek({ year: a.year, week: a.week ?? 1 }))[0];
    if (last && last.audienceScore >= c.belovedAt) add(-c.compared, 0, `Compared with ‘${last.title}’, which people loved`);
    else if (last && last.audienceScore < c.staleAt) add(c.compared, 0, `People want better than ‘${last.title}’`);
    // Not the kind of film it was: its fans mind as much as they care, and the new genre's fans enjoy it.
    if (!((p.genres[film.genre] ?? 0) > 0)) add(0, Math.round(c.newFans - c.anger * popularityNow(ctx, play, world, work.characterId) / 100), `‘${p.name}’ was never ${ctx.db.genres[film.genre]?.name.toLowerCase() ?? 'this'}`);
  } else if (film.official) add(officialWorth(ctx, play, world, p), 0, 'Sold as the official one');
  return out;
}

/** What "the official one" adds to the opening: more, the more people liked the owner's recent films. */
export function officialWorth(ctx: SimContext, play: PlaySave, world: Films, p: Property): number {
  const c = ctx.cfg.rights.versions, l = versionsOf(ctx, play, world, p, c.ownerYears).owner;
  const liked = l.length ? l.reduce((s, f) => s + f.audienceScore, 0) / l.length : 60;
  return Math.round(c.official * clamp((liked - 40) / 40, 0, 1) * 1000) / 1000;
}
/** Can this film be sold as the official one, and for how much? Only a work we own that others may film too. */
export function officialOffer(ctx: SimContext, play: PlaySave, world: Films, p: Production): { cost: number; worth: number; property: Property } | undefined {
  const work = versionsOn(ctx, play) && !p.result ? workOf(ctx, p.cast) : undefined;
  if (!work || !isPublic(ctx, play, work.property) || !owns(ctx, play, work.property, play.studioId)) return undefined;
  return { cost: Math.round(p.marketing * ctx.cfg.rights.versions.officialCost), worth: officialWorth(ctx, play, world, work.property), property: work.property };
}
export function sellAsOfficial(ctx: SimContext, src: PlaySave, world: Films, filmId: string): PlaySave {
  const p = src.slate.find((x) => x.id === filmId), offer = p && officialOffer(ctx, src, world, p);
  if (!p || !offer) throw new Error('This film can’t be sold as the official one.');
  if (p.official) throw new Error('We are already doing that.');
  if (offer.cost > src.cash) throw new Error('We don’t have the cash.');
  const c = campaignOf(p), play: PlaySave = { ...src, slate: src.slate.map((x) => (x === p ? { ...p, official: offer.cost, campaign: { ...c, tourSpent: c.tourSpent + offer.cost } } : x)) };
  pay(play, offer.cost);
  play.slate = versionSlate(ctx, play, world);
  return play;
}

/** Films to come, with what being a version does to them now. */
export function versionSlate(ctx: SimContext, play: PlaySave, world: Films): Production[] {
  if (!versionsOn(ctx, play)) return play.slate;
  return play.slate.map((p) => {
    if (p.result) return p;
    const e = versionEffect(ctx, play, world, { cast: p.cast, genre: p.pitch.script.genre, ...(p.official ? { official: p.official } : {}) });
    if ((p.version?.open ?? 0) === e.open && (p.version?.audience ?? 0) === e.audience) return p;
    const { version: _v, ...rest } = p;
    return { ...rest, ...(e.open || e.audience ? { version: { open: e.open, audience: e.audience } } : {}) };
  });
}

/** A rival's film opens: a free character may be in it. Mostly small studios, mostly soon after the date, and horror whatever the work was. */
export function rivalVersion(ctx: SimContext, play: PlaySave, world: Films, rec: FilmRecord): { rec: FilmRecord; property?: Property; shock?: boolean } {
  if (!versionsOn(ctx, play) || rec.studioId === play.studioId || ctx.db.planned_films[rec.id] || rec.credits.some((c) => c.characterId)) return { rec };
  const lead = rec.credits.findIndex((c) => c.role === 'lead' || c.role === 'voice'), tier = ctx.db.studios[rec.studioId]?.tier;
  if (lead < 0 || !tier) return { rec };
  const c = ctx.cfg.rights.versions, actor = ctx.db.actors[rec.credits[lead]!.personId], dice = new Rng(`${play.saveSeed}:version:${rec.id}`);
  for (const p of Object.values(ctx.db.properties).sort((a, b) => a.id.localeCompare(b.id))) {
    if (!isPublic(ctx, play, p) || owns(ctx, play, p, rec.studioId)) continue;
    const roll = dice.next(), shock = !((p.genres[rec.genre] ?? 0) > 0);
    if (shock && !c.shockGenres.includes(rec.genre)) continue;
    const who = p.characters.flatMap((id) => { const x = ctx.db.characters[id]; return x && (!x.gender || !actor || actor.gender === x.gender || (actor.gender !== 'male' && actor.gender !== 'female')) ? [x] : []; })[0];
    if (!who) continue;
    const since = play.date.year - propertyFreeYear(ctx, p)!;
    const chance = c.rivalChance * (c.perTier[tier] ?? 0) * popularityNow(ctx, play, world, who.id) / 100 / (1 + since / c.freshYears);
    if (roll >= chance || versionsOf(ctx, play, world, p, c.window).free.length >= c.most) continue;
    return { rec: { ...rec, credits: rec.credits.map((x, i) => (i === lead ? { ...x, characterId: who.id, as: who.name } : x)) }, property: p, ...(shock ? { shock } : {}) };
  }
  return { rec };
}
