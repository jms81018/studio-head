/**
 * Who may make films from what: grants, deadlines and the public domain (docs/proposals/rights.md, R1 and R2).
 * No money and no dice that anything else uses. Dates are worked out from the pack; the save only remembers
 * when the studio last used a grant.
 */
import type { Character, Property } from '../model/entities';
import type { SimContext } from '../sim/quality';
import { absWeek, fromAbsWeek } from '../ai/bots';
import type { PlaySave, Production } from './state';

export const rightsOn = (play: PlaySave) => play.settings?.characterRights !== 'off';

export interface Grant {
  /** Stable: names the use notes in the save. */
  key: string;
  propertyId: string;
  /** Only these characters. Undefined: everything in the property. */
  characters?: string[];
  studioId: string;
  media: string[];
  kind: 'option' | 'license' | 'owned' | 'shared' | 'distribution' | 'loan' | 'coproduction';
  from: number;
  until?: number;
  useItOrLoseItYears?: number;
  source?: string;
  unclear?: true;
  /** The owner still licenses the work to others. */
  open?: true;
  /** Bought: how many films it covers, and those greenlit under it. */
  films?: number;
  made?: string[];
}

const grantCache = new WeakMap<object, Grant[]>();
/** Every grant in the packs, from properties.json (startingRights) and rights.json. */
export function allGrants(ctx: SimContext): Grant[] {
  let out = grantCache.get(ctx.db);
  if (!out) {
    out = [
      ...Object.values(ctx.db.properties).flatMap((p) => p.startingRights.map((r, i) => ({
        key: `${p.id}#${i}`, propertyId: p.id, studioId: r.studioId, media: ['film'], kind: r.kind, from: r.from,
        ...(r.until !== undefined ? { until: r.until } : {}), ...(r.useItOrLoseItYears ? { useItOrLoseItYears: r.useItOrLoseItYears } : {}),
      }))),
      ...Object.values(ctx.db.rights).map((r) => ({
        key: r.id, propertyId: r.propertyId, studioId: r.studioId, media: r.media, kind: r.kind, from: r.from, ...(r.characters.length ? { characters: r.characters } : {}),
        ...(r.until !== undefined ? { until: r.until } : {}), ...(r.useItOrLoseItYears ? { useItOrLoseItYears: r.useItOrLoseItYears } : {}),
        ...(r.source ? { source: r.source } : {}), ...(r.confidence === 'unclear' ? { unclear: true as const } : {}), ...(r.exclusive ? {} : { open: true as const }),
      })),
    ];
    grantCache.set(ctx.db, out);
  }
  return out;
}

/** The packs' grants and the ones we bought. */
export const grantsNow = (ctx: SimContext, play: PlaySave): Grant[] =>
  !play.grants?.length && !play.rivalGrants?.length ? allGrants(ctx) : [...allGrants(ctx), ...(play.rivalGrants ?? []).map((g) => ({ ...g, media: ['film'] })), ...(play.grants ?? []).map(({ paid: _p, media, ...g }) => ({ ...g, studioId: play.studioId, media: [media ?? 'film'] }))];
/** A bought license with every film already greenlit is spent. */
const spent = (g: Grant) => g.films !== undefined && g.made!.length >= g.films;

/** The years each studio released films of each work, from the pack's history: kept, because it is asked for all the time. */
const madeBy = new WeakMap<object, Map<string, number[]>>();
function yearsMade(ctx: SimContext, propertyId: string, studioId: string): readonly number[] {
  let m = madeBy.get(ctx.db.films);
  if (!m) {
    madeBy.set(ctx.db.films, m = new Map());
    for (const f of Object.values(ctx.db.films)) if (f.propertyId) { const k = `${f.propertyId}|${f.studioId}`; m.set(k, [...(m.get(k) ?? []), f.year]); }
  }
  return m.get(`${propertyId}|${studioId}`) ?? [];
}

export interface GrantEnd { year: number; why: 'term' | 'unused' }
/** The last year a grant holds, and why it ends then. Undefined: for good. */
export function grantEnd(ctx: SimContext, play: PlaySave, g: Grant): GrantEnd | undefined {
  let unused: number | undefined;
  if (g.useItOrLoseItYears && g.studioId !== ctx.db.properties[g.propertyId]?.holderId) {
    let last = g.from;
    for (const y of yearsMade(ctx, g.propertyId, g.studioId)) if (y < play.startYear) last = Math.max(last, y);
    unused = Math.max(last, play.rightsUsed?.[g.key] ?? 0) + g.useItOrLoseItYears;
  }
  if (unused !== undefined && (g.until === undefined || unused < g.until)) return { year: unused, why: 'unused' };
  return g.until === undefined ? undefined : { year: g.until, why: 'term' };
}

const holdsIn = (ctx: SimContext, play: PlaySave, g: Grant, year: number) => g.from <= year && (grantEnd(ctx, play, g)?.year ?? Infinity) >= year;
/** Film grants in force. A distribution grant releases films but can't make them. */
export const filmGrants = (ctx: SimContext, play: PlaySave, propertyId: string, year = play.date.year): Grant[] =>
  grantsNow(ctx, play).filter((g) => g.propertyId === propertyId && !spent(g) && g.media.includes('film') && g.kind !== 'distribution' && holdsIn(ctx, play, g, year));

/** Television grants in force. */
export const showGrants = (ctx: SimContext, play: PlaySave, propertyId: string, year = play.date.year): Grant[] =>
  grantsNow(ctx, play).filter((g) => g.propertyId === propertyId && !spent(g) && g.media.includes('television') && g.kind !== 'distribution' && holdsIn(ctx, play, g, year));

// ─── Public domain ──────────────────────────────────────────────────────────

/** The first year something published in `published` is free, under the terms in force each year. */
export function freeYearOf(ctx: SimContext, published: number): number | undefined {
  const c = ctx.cfg.rights.publicDomain;
  for (let y = published + 1; y < published + 200; y++) {
    const term = c.terms.filter((t) => t.from <= y).at(-1)?.years;
    if (term !== undefined && published + term < y) return y;
  }
  return undefined;
}
export const propertyFreeYear = (ctx: SimContext, p: Property): number | undefined =>
  ctx.db.rights_holders[p.holderId]?.kind === 'public_domain' ? p.firstYear : p.publicFrom ?? freeYearOf(ctx, p.firstYear);
/** The year that counts for the public domain: frozen games stop the clock at their start. */
export const publicYear = (play: PlaySave) => (play.settings?.publicDomain === 'freeze' ? play.startYear : play.date.year);
export const isPublic = (ctx: SimContext, play: PlaySave, p: Property, year = publicYear(play)): boolean => (propertyFreeYear(ctx, p) ?? Infinity) <= year;

export interface TraitRights { name: string; year: number; freeFrom?: number; free: boolean }
/** What came into a character when, and whether the free version has it. */
export function traitRights(ctx: SimContext, play: PlaySave, c: Character): TraitRights[] {
  return [...c.versions].sort((a, b) => a.year - b.year).map((v) => {
    const freeFrom = v.publicFrom ?? freeYearOf(ctx, v.year);
    return { name: v.name, year: v.year, ...(freeFrom !== undefined ? { freeFrom } : {}), free: (freeFrom ?? Infinity) <= publicYear(play) };
  });
}

/** A character first seen after the work began becomes free later than the work does. */
export function characterFreeYear(ctx: SimContext, c: Character): number | undefined {
  const p = ctx.db.properties[c.propertyId ?? ''];
  if (!p) return undefined;
  const work = propertyFreeYear(ctx, p);
  return (c.firstAppearance ?? p.firstYear) <= p.firstYear || ctx.db.rights_holders[p.holderId]?.kind === 'public_domain' ? work : freeYearOf(ctx, c.firstAppearance!);
}
export const isCharacterPublic = (ctx: SimContext, play: PlaySave, c: Character) => (characterFreeYear(ctx, c) ?? Infinity) <= publicYear(play);

/** Do we stand on the public domain alone here? Then only the free version may be used. */
export const onlyFreeVersion = (ctx: SimContext, play: PlaySave, p: Property) =>
  rightsOn(play) && isPublic(ctx, play, p) && p.holderId !== play.studioId && !filmGrants(ctx, play, p.id).some((g) => g.studioId === play.studioId);

// ─── The map ────────────────────────────────────────────────────────────────

export interface RightsRow {
  property: Property;
  holder: string;
  holderIsStudio: boolean;
  /** Film rights in force, with their ends. */
  grants: { grant: Grant; end?: GrantEnd }[];
  free: boolean;
  freeFrom?: number;
  films: number;
  mine: boolean;
}

export function rightsMap(ctx: SimContext, play: PlaySave, films: readonly { credits: readonly { characterId?: string | undefined }[]; year: number; id: string }[]): RightsRow[] {
  const made = new Map<string, Set<string>>();
  const add = (p: string, f: string) => (made.get(p) ?? made.set(p, new Set()).get(p)!).add(f);
  for (const f of Object.values(ctx.db.films)) if (f.propertyId && f.year < play.startYear) add(f.propertyId, f.id);
  for (const f of films) for (const c of f.credits) { const p = ctx.db.characters[c.characterId ?? '']?.propertyId; if (p) add(p, f.id); }
  return Object.values(ctx.db.properties).filter((p) => p.firstYear <= play.date.year).map((property) => {
    const freeFrom = propertyFreeYear(ctx, property);
    const grants = grantsNow(ctx, play).filter((g) => g.propertyId === property.id && !spent(g) && g.studioId !== property.holderId && holdsIn(ctx, play, g, play.date.year))
      .map((grant) => { const end = grantEnd(ctx, play, grant); return { grant, ...(end ? { end } : {}) }; });
    return {
      property, holder: ctx.db.rights_holders[property.holderId]?.name ?? ctx.db.studios[property.holderId]?.name ?? 'Nobody', holderIsStudio: !!ctx.db.studios[property.holderId],
      grants, free: isPublic(ctx, play, property), ...(freeFrom !== undefined ? { freeFrom } : {}), films: made.get(property.id)?.size ?? 0,
      mine: property.holderId === play.studioId || grants.some((g) => g.grant.studioId === play.studioId),
    };
  }).sort((a, b) => a.property.name.localeCompare(b.property.name));
}

/** What becomes free in the coming years, soonest first. */
export function goingPublic(ctx: SimContext, play: PlaySave, years = 10): { year: number; property: Property; stillOwned: { character: string; trait: string; freeFrom?: number }[] }[] {
  if (play.settings?.publicDomain === 'freeze') return [];
  return Object.values(ctx.db.properties).flatMap((property) => {
    const year = propertyFreeYear(ctx, property);
    if (year === undefined || year <= play.date.year || year > play.date.year + years) return [];
    const stillOwned = property.characters.flatMap((id) => {
      const c = ctx.db.characters[id];
      return c ? traitRights(ctx, play, c).filter((t) => (t.freeFrom ?? Infinity) > year).map((t) => ({ character: c.name, trait: t.name, ...(t.freeFrom ? { freeFrom: t.freeFrom } : {}) })) : [];
    });
    return [{ year, property, stillOwned }];
  }).sort((a, b) => a.year - b.year || a.property.name.localeCompare(b.property.name));
}

// ─── Week by week ───────────────────────────────────────────────────────────

/** Starting a shoot uses the grant, which saves it. Changes `play`. */
export function noteRightsUse(ctx: SimContext, play: PlaySave, p: Production): void {
  if (!rightsOn(play)) return;
  const used = { ...play.rightsUsed };
  let any = false;
  for (const c of p.cast) {
    const propertyId = ctx.db.characters[c.characterId ?? '']?.propertyId;
    if (!propertyId) continue;
    for (const g of filmGrants(ctx, play, propertyId)) {
      if (g.studioId !== play.studioId || !g.useItOrLoseItYears || (g.characters && !g.characters.includes(c.characterId!))) continue;
      used[g.key] = play.date.year; any = true;
    }
  }
  if (any) play.rightsUsed = used;
}

export type RightsNews =
  | { kind: 'warning'; property: Property; end: GrantEnd; weeks: number; urgent: boolean }
  | { kind: 'lapsed'; property: Property; studioId: string; end: GrantEnd }
  | { kind: 'public_soon'; property: Property; year: number; years: number }
  | { kind: 'public'; property: Property };

/** What this week brings: warnings about our own rights, grants that ran out, and works that became free. */
export function rightsNews(ctx: SimContext, play: PlaySave): RightsNews[] {
  if (!rightsOn(play)) return [];
  const now = absWeek(play.date);
  const at = ctx.cfg.rights.warnWeeks;
  const out: RightsNews[] = [];
  for (const g of grantsNow(ctx, play)) {
    if (spent(g)) continue;
    const property = ctx.db.properties[g.propertyId];
    const end = property && g.media.includes('film') && g.from <= play.date.year && !isPublic(ctx, play, property) ? grantEnd(ctx, play, g) : undefined;
    if (!property || !end) continue;
    const weeks = absWeek({ year: end.year + 1, week: 1 }) - now;
    if (weeks === 0) out.push({ kind: 'lapsed', property, studioId: g.studioId, end });
    else if (g.studioId === play.studioId && (at.includes(weeks) || (weeks > 0 && weeks <= ctx.cfg.rights.lastWeeks))) out.push({ kind: 'warning', property, end, weeks, urgent: weeks <= 52 });
  }
  if (play.date.week === 1 && play.settings?.publicDomain !== 'freeze') {
    for (const property of Object.values(ctx.db.properties)) {
      const year = propertyFreeYear(ctx, property);
      if (year === undefined) continue;
      const years = year - play.date.year;
      if (years === 0) out.push({ kind: 'public', property });
      else if (ctx.cfg.rights.publicWarnYears.includes(years) && (property.holderId === play.studioId || filmGrants(ctx, play, property.id).some((g) => g.studioId === play.studioId))) out.push({ kind: 'public_soon', property, year, years });
    }
  }
  return out;
}

/** The last day of a grant, as a week for the calendar. */
export const grantLastWeek = (end: GrantEnd): number => absWeek({ year: end.year + 1, week: 1 }) - 1;
/** Our film grants that end, for the calendar. */
export const myDeadlines = (ctx: SimContext, play: PlaySave): { week: number; property: Property; end: GrantEnd }[] =>
  !rightsOn(play) ? [] : grantsNow(ctx, play).filter((g) => !spent(g)).flatMap((g) => {
    const property = ctx.db.properties[g.propertyId], end = grantEnd(ctx, play, g);
    return property && end && g.studioId === play.studioId && holdsIn(ctx, play, g, play.date.year) && !isPublic(ctx, play, property) ? [{ week: grantLastWeek(end), property, end }] : [];
  });
export const lastWeekDate = (end: GrantEnd) => fromAbsWeek(grantLastWeek(end));

const inWeeks = (n: number) => (n >= 52 ? `${n / 52 === 1 ? 'one year' : `${Math.round(n / 52)} years`}` : n >= 8 ? `${Math.round(n / 4.33)} months` : n === 1 ? 'one week' : `${n} weeks`);

/** The in-tray's version of a piece of rights news. Undefined: none of our business. */
export function rightsMemo(ctx: SimContext, play: PlaySave, n: RightsNews): { title: string; body: string; attention: boolean } | undefined {
  const owner = ctx.db.rights_holders[n.property.holderId]?.name ?? ctx.db.studios[n.property.holderId]?.name ?? 'the owner';
  const name = `‘${n.property.name}’`;
  if (n.kind === 'warning') {
    const planned = play.slate.find((p) => !p.result && p.schedule.shootStart > absWeek(play.date) && p.cast.some((c) => ctx.db.characters[c.characterId ?? '']?.propertyId === n.property.id));
    const last = grantLastWeek(n.end);
    const latest = last - ctx.cfg.pipeline.preProductionWeeks;
    const save = n.end.why === 'term' ? `They end with ${n.end.year} whatever we do.`
      : planned ? (planned.schedule.shootStart <= last ? `‘${planned.pitch.script.title}’ starts shooting in time, and that keeps them.` : `‘${planned.pitch.script.title}’ starts shooting too late to keep them.`)
        : latest > absWeek(play.date) ? `Starting to shoot any film with one of its characters keeps them: greenlight one within ${inWeeks(latest - absWeek(play.date))}.` : 'There is no longer time to get a film in front of the cameras.';
    return { title: `${inWeeks(n.weeks)[0]!.toUpperCase()}${inWeeks(n.weeks).slice(1)} left on ${n.property.name}`, body: `Our film rights to ${name} go back to ${owner} at the end of ${n.end.year}. ${save}`, attention: n.urgent };
  }
  if (n.kind === 'lapsed' && n.studioId === play.studioId) {
    return { title: `We have lost ${n.property.name}`, body: `The film rights to ${name} went back to ${owner} on New Year’s Day${n.end.why === 'unused' ? ', because no film started shooting in time' : ''}. A film already shooting can be finished and released.`, attention: true };
  }
  if (n.kind === 'public_soon') return { title: `${n.property.name} becomes public in ${n.year}`, body: `In ${n.years === 1 ? 'a year' : `${n.years} years`}, on 1 January ${n.year}, the original ${name} becomes public domain and any studio can film it. What was added later stays owned: the Rights tab lists it.${ctx.cfg.rights.versions.enabled ? ` We can film it first${n.property.holderId === play.studioId ? ', or sell ours as the official one once others join in' : ''}.` : ''}`, attention: n.years === 1 };
  if (n.kind === 'public') return { title: `${n.property.name} is public domain`, body: `Since New Year’s Day anyone may film the original ${name}, us included, without asking or paying. Later additions still belong to ${owner}.`, attention: false };
  return undefined;
}

export function rightsHeadline(ctx: SimContext, play: PlaySave, n: RightsNews): { key: string; vars: Record<string, string | number> } | undefined {
  const holder = ctx.db.rights_holders[n.property.holderId]?.name ?? ctx.db.studios[n.property.holderId]?.name ?? 'its owner';
  if (n.kind === 'lapsed') return { key: 'rights_lapsed', vars: { property: n.property.name, holder, studio: ctx.db.studios[n.studioId]?.name ?? 'a studio' } };
  if (n.kind === 'public') return { key: 'rights_public', vars: { property: n.property.name, holder, year: n.property.firstYear } };
  return undefined;
}

/** Films not yet shooting lose characters we no longer have; the parts go back to the script's own. Changes `play`. */
export function dropLapsed(ctx: SimContext, play: PlaySave, now: number): void {
  for (const p of play.slate) {
    // A film greenlit under a license we paid for can always be finished.
    const paidFor = new Set((play.grants ?? []).filter((g) => g.made.includes(p.id)).map((g) => g.propertyId));
    if (p.result || p.schedule.shootStart <= now) continue;
    p.cast = p.cast.map((c) => {
      const from = ctx.db.characters[c.characterId ?? ''];
      const property = ctx.db.properties[from?.propertyId ?? ''];
      if (!from || !property || property.holderId === play.studioId || paidFor.has(property.id) || isCharacterPublic(ctx, play, from)) return c;
      if (filmGrants(ctx, play, property.id).some((g) => g.studioId === play.studioId && (!g.characters || g.characters.includes(from.id)))) return c;
      const { characterId: _c, as: _a, ...rest } = c;
      return rest;
    });
  }
}
