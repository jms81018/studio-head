/**
 * The parts a script needs cast: how many, in which tier, and who the characters are.
 * Drawn from the script's own id, so they are the same every time and nothing extra is saved.
 * See docs/proposals/casting.md. Settings: config/balance.json → casting.
 */
import { list } from '../model/pack';
import type { Actor, CharacterType, Genre } from '../model/entities';
import type { CastSlot, Script } from '../model/production';
import type { GameDate } from '../model/world';
import { Rng } from '../rng/rng';
import { personStatsAt } from './aging';
import { actorFee, actorMarketRate } from './salary';
import type { SimContext } from './quality';
import { clamp, fill } from './util';

export type PartRole = CastSlot['role'];

export interface PartCharacter {
  name: string;
  /** "Detective", "Rival": the character type's name. */
  type: string;
  gender: 'male' | 'female' | 'any';
  age: { min: number; max: number };
  traits: string[];
  /** Actor tags that suit the part. */
  suits: string[];
  /** Stands against the lead. */
  villain?: true;
}

export interface Part {
  /** Stable within the script: "p1", "p2"… */
  id: string;
  role: PartRole;
  character: PartCharacter;
  /** Cameos can be left empty. */
  optional: boolean;
  /** The known character in it, when somebody chose one. */
  known?: string;
}

/** Carries the film: these clash with each other when someone is booked twice. */
export const isLeadRole = (r: string) => r === 'lead' || r === 'voice' || r === 'co_lead';
/** Top billing (the poster, incidents, what you learn about people). */
export const isTopRole = (r: string) => r === 'lead' || r === 'voice';

const isAnimated = (genreId: string) => genreId.endsWith('.animation');

/** The roles of a film with this scope. Without bigger casts: today's three. */
export function castShape(ctx: SimContext, genreId: string, scope: number, rng: Rng): PartRole[] {
  const c = ctx.cfg.casting;
  const animated = isAnimated(genreId);
  if (!c.ensembles) return animated ? ['voice', 'voice', 'supporting'] : ['lead', 'supporting', 'supporting'];
  const row = c.sizes.find((r) => scope < r.below) ?? c.sizes.at(-1)!;
  const n = ([lo, hi]: [number, number]) => rng.int(lo, hi);
  const co = n(row.coLead), sup = n(row.supporting), ens = n(row.ensemble), cam = n(row.cameo);
  const of = (role: PartRole, k: number) => Array<PartRole>(Math.max(0, k)).fill(role);
  return animated
    ? ['voice', 'voice', ...of('supporting', Math.max(1, co + sup - 1)), ...of('ensemble', ens), ...of('cameo', cam)]
    : ['lead', ...of('co_lead', co), ...of('supporting', sup), ...of('ensemble', ens), ...of('cameo', cam)];
}

function characterFor(ctx: SimContext, rng: Rng, genre: Genre, role: PartRole, usedTypes: Set<string>, usedNames: Set<string>): PartCharacter {
  const tier = role === 'voice' ? 'lead' : role;
  const all = Object.values(ctx.db.character_types).filter((t) => t.roles.includes(tier));
  const own = all.filter((t) => t.genres.includes(genre.id));
  const shared = all.filter((t) => !t.genres.length);
  const fresh = (l: CharacterType[]) => l.filter((t) => !usedTypes.has(t.id));
  const from = [own, shared].map(fresh);
  const pool = from[0]!.length && (rng.chance(0.75) || !from[1]!.length) ? from[0]! : from[1]!.length ? from[1]! : [...own, ...shared];
  const type = pool.length ? rng.pick(pool) : undefined;
  const gender = type?.gender === 'male' || type?.gender === 'female' ? type.gender : undefined;
  // A part written for anyone still needs a name; the name doesn't bind the casting.
  const named = gender ?? (rng.chance(0.5) ? 'female' : 'male');
  const avoid = new Set(list(ctx.db, 'names.avoid'));
  let name = '';
  for (let i = 0; i < 20; i++) {
    const first = rng.pick(list(ctx.db, `names.first.${named}`).length ? list(ctx.db, `names.first.${named}`) : ['Sam']);
    const last = rng.pick(list(ctx.db, 'names.last').length ? list(ctx.db, 'names.last') : ['Doe']);
    name = fill(type?.names.length ? rng.pick(type.names) : '{first} {last}', { first, last });
    if (!avoid.has(`${first} ${last}`) && !usedNames.has(first) && !usedNames.has(last)) { usedNames.add(first); usedNames.add(last); break; }
  }
  if (type) usedTypes.add(type.id);
  const traits = [...(type?.traits ?? [])];
  while (traits.length > 2) traits.splice(rng.int(0, traits.length - 1), 1);
  return { name, type: type?.name ?? 'Character', gender: type?.gender ?? 'any', age: type?.age ?? { min: 18, max: 80 }, traits, suits: type?.suits ?? [], ...(type?.side === 'villain' ? { villain: true as const } : {}) };
}

/**
 * A script about a known world: its other people take the parts below the lead, best known first. Names, ages and gender only;
 * the tiers, and so the fees, stay as drawn. The lead's part keeps its drawn name until somebody is chosen for it.
 */
function fromWorld(ctx: SimContext, propertyId: string, parts: readonly Part[]): Part[] {
  const people = [...(ctx.db.properties[propertyId]?.people ?? [])];
  return parts.map((p, i) => {
    if (i === 0 || !people.length) return p;
    const at = people.findIndex((x) => !!x.villain === !!p.character.villain);
    const x = people.splice(at >= 0 ? at : 0, 1)[0]!;
    return { ...p, character: { name: x.name, type: x.villain ? 'Villain' : p.character.villain ? p.character.type : 'From the original', gender: x.gender ?? 'any', age: x.ages ?? p.character.age, traits: [], suits: [], ...(p.character.villain ? { villain: true as const } : {}) } };
  });
}

const cache = new WeakMap<object, Map<string, Part[]>>();

/** The parts of a script, most important first. */
export function scriptParts(ctx: SimContext, script: Pick<Script, 'id' | 'genre' | 'scope'> & { world?: string | undefined }): Part[] {
  let byKey = cache.get(ctx.db);
  if (!byKey) cache.set(ctx.db, (byKey = new Map()));
  const key = `${script.id}|${script.genre}|${script.scope}|${script.world ?? ''}|${ctx.cfg.casting.ensembles ? JSON.stringify(ctx.cfg.casting.sizes) : ''}`;
  let parts = byKey.get(key);
  if (!parts) {
    const genre = ctx.db.genres[script.genre];
    if (!genre) return [];
    const roles = castShape(ctx, genre.id, script.scope, new Rng(`${script.id}:shape`));
    const rng = new Rng(`${script.id}:parts`);
    const types = new Set<string>(), names = new Set<string>();
    parts = roles.map((role, i) => ({ id: `p${i + 1}`, role, character: characterFor(ctx, rng, genre, role, types, names), optional: role === 'cameo' }));
    if (script.world) parts = fromWorld(ctx, script.world, parts);
    if (byKey.size > 2000) byKey.clear();
    byKey.set(key, parts);
  }
  return parts;
}

/**
 * What a bigger cast does to the fees below the lead's: more parts means fewer shooting days each, so
 * together they cost at most casting.belowLeadPay times what the two supporting players of a three-person
 * cast do. In practice full rate on small and standard films, less on big and event ones.
 * Cameos are extras on top.
 */
export function castFeeScale(ctx: SimContext, roles: readonly PartRole[]): number {
  if (!ctx.cfg.casting.scaleFees) return 1;
  const share = ctx.cfg.salary.roleShare;
  const below = roles.filter((r) => r === 'co_lead' || r === 'supporting' || r === 'ensemble').reduce((s, r) => s + share[r], 0);
  const usual = share.supporting * (roles.includes('voice') ? 1 : 2);
  return below > usual ? Math.min(1, ctx.cfg.casting.belowLeadPay * usual / below) : 1;
}

/** That scale for one person: leads, voices and cameos are paid in full, and a star (casting.starDraw) never discounts. */
export const feeScaleFor = (ctx: SimContext, role: PartRole, roles: readonly PartRole[], draw: number, standing = 0) => {
  const big = ctx.cfg.casting.bigNames;
  if (big.enabled && standing >= big.from && (role === 'co_lead' || role === 'supporting' || role === 'ensemble')) return role === 'ensemble' ? big.times : 1;
  return (role === 'co_lead' || role === 'supporting' || role === 'ensemble') && draw < ctx.cfg.casting.starDraw ? castFeeScale(ctx, roles) : 1;
};
/** The same, looking the person's draw up. */
export const feeScaleOf = (ctx: SimContext, actor: Actor | undefined, role: PartRole, roles: readonly PartRole[], date: GameDate) =>
  actor ? feeScaleFor(ctx, role, roles, personStatsAt(ctx.cfg, actor, date, ctx.statChanges).stats.draw ?? 0, ctx.cfg.casting.bigNames.enabled ? standingOf(ctx, actorFee(ctx, actor, 'lead', date), date.year) : 0) : 1;
/** How big a name someone is: what they ask to lead a film, over the dearest there is. Their fame and their skill both count. */
export const standingOf = (ctx: SimContext, leadFee: number, year: number) => leadFee / Math.max(1, actorMarketRate(ctx, 100, 50, year));

export interface CharacterSuit {
  /** Years outside the playing age (0 = right for it). */
  ageGap: number;
  /** The part is written for another gender: casting it is a rewrite, not a penalty. */
  rewrite: boolean;
  /** One of the actor's tags is what the part wants. Undefined when the part doesn't mind. */
  type?: boolean;
  /** Fit points this is worth (0 unless casting.characterFit is on). */
  points: number;
}

/** How an actor suits this character: playing age, type, gender. */
export function characterSuit(ctx: SimContext, actor: Pick<Actor, 'birthYear' | 'gender' | 'tags'>, ch: PartCharacter, year: number): CharacterSuit {
  const age = year - actor.birthYear;
  const ageGap = Math.max(0, ch.age.min - age, age - ch.age.max);
  const rewrite = ch.gender !== 'any' && actor.gender !== ch.gender;
  const type = ch.suits.length ? ch.suits.some((t) => actor.tags.includes(t)) : undefined;
  const f = ctx.cfg.casting.characterFit;
  const points = f.enabled ? -Math.min(f.ageMax, ageGap * f.agePerYear) + (type === undefined ? 0 : type ? f.typeMatch : -f.typeMiss) + f.centre : 0;
  return { ageGap, rewrite, ...(type === undefined ? {} : { type }), points };
}

/** The character a cast slot plays, if the script has that part. */
export const slotCharacter = (ctx: SimContext, script: Pick<Script, 'id' | 'genre' | 'scope' | 'world'>, slot: CastSlot): PartCharacter | undefined =>
  slot.partId ? scriptParts(ctx, script).find((p) => p.id === slot.partId)?.character : undefined;

/** The names that sell the film: leads in full, co-leads at casting.coLeadStarShare when that lifts it. */
export function starPower(ctx: SimContext, cast: readonly CastSlot[], date: GameDate): { leads: Actor[]; draw: number; charisma: number } {
  const has = (r: PartRole) => cast.some((c) => c.role === r);
  const top = has('lead') ? cast.filter((c) => c.role === 'lead') : has('voice') ? cast.filter((c) => c.role === 'voice') : cast;
  const find = (l: readonly CastSlot[]) => l.map((c) => ctx.db.actors[c.personId]).filter((a): a is Actor => a !== undefined);
  const leads = find(top);
  const named = [...leads.map((a) => ({ a, w: 1 })), ...(top === cast ? [] : find(cast.filter((c) => c.role === 'co_lead'))).map((a) => ({ a, w: ctx.cfg.casting.coLeadStarShare }))].filter((x) => x.w > 0);
  const total = named.reduce((s, x) => s + x.w, 0);
  const at = (a: Actor, stat: 'draw' | 'charisma') => personStatsAt(ctx.cfg, a, date, ctx.statChanges).stats[stat]!;
  // A co-lead can add to the film's star power, never take from it.
  const mean = (stat: 'draw' | 'charisma', none: number) =>
    total > 0 ? Math.max(leads.length ? leads.reduce((s, a) => s + at(a, stat), 0) / leads.length : 0, named.reduce((s, x) => s + x.w * at(x.a, stat), 0) / total) : none;
  return { leads, draw: mean('draw', 40), charisma: mean('charisma', 50) };
}

/** Big names don't take ensemble parts. */
export const takesRole = (ctx: SimContext, draw: number, role: PartRole, standing = 0) =>
  role !== 'ensemble' || (draw < ctx.cfg.casting.starDraw && !(ctx.cfg.casting.bigNames.enabled && standing >= ctx.cfg.casting.bigNames.refuse));

/** Scope of a film we only know the budget of (rivals), as a script would have it. */
export const impliedScope = (budget: number, needed: number) => clamp(needed > 0 ? budget / needed : 1, 0.4, 2.5);
