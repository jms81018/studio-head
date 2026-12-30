/**
 * Rivals and rights (docs/proposals/rights.md, R4): they license open works, bid against us, rush a film out before a deadline, ask to
 * license ours, and lend their own when it isn't riding high. Their films carry the characters, so popularity moves for everyone.
 * On its own dice. Off until the owner has seen it measured: rights.rivals.enabled.
 */
import { absWeek } from '../ai/bots';
import type { Property, Studio } from '../model/entities';
import type { FilmRecord } from '../model/world';
import { Rng } from '../rng/rng';
import type { SaveWorld } from '../save/save';
import type { SimContext } from '../sim/quality';
import { worldwide } from '../world/history';
import { pay } from './contracts';
import { filmGrants, grantEnd, isPublic, rightsOn } from './rights';
import type { Database } from '../model/pack';
import { changeOwner } from './owners';
import type { PlaySave } from './state';
import { lastFilmWith, titleIdeas } from './subject';
import { moneyText } from './text';

type Films = Pick<SaveWorld, 'films'>;
/** A rival's license, like ours. */
export interface RivalGrant { key: string; propertyId: string; studioId: string; kind: 'license'; from: number; until: number; films: number; made: string[] }
/** Sealed bids on a wanted work. Ours is in; the rivals' numbers stay secret until it closes. */
export interface Auction { propertyId: string; kind: 'license' | 'owned'; films: number; years: number; fee: number; /** What the holder wanted: rivals bid around it. */ ask: number; closes: number; rivals: string[] }
/** A rival asks to make one film from a work of ours. */
export interface RightsOffer { id: string; propertyId: string; studioId: string; fee: number; by: number; /** They want to own it, not to borrow it. */ buy?: boolean }

export const rightsMarketOn = (ctx: SimContext, play: PlaySave) => ctx.cfg.rights.deals.enabled && ctx.cfg.rights.rivals.enabled && rightsOn(play);

/** The latest film made from a work, and how it did. */
export function lastFilmOf(ctx: SimContext, play: PlaySave, world: Films | undefined, p: Property): { film: FilmRecord; hit: boolean; flop: boolean } | undefined {
  const c = ctx.cfg.rights.rivals, cast = new Set(p.characters);
  const film = [...Object.values(ctx.db.films).filter((f) => f.year < play.startYear), ...(world?.films ?? [])]
    .filter((f) => (('propertyId' in f && f.propertyId === p.id) || f.credits.some((x) => x.characterId && cast.has(x.characterId))) && f.year <= play.date.year)
    .sort((a, b) => a.year - b.year || (a.week ?? 1) - (b.week ?? 1)).at(-1) as FilmRecord | undefined;
  if (!film) return undefined;
  const gross = worldwide(film), rate = gross / Math.max(1, film.budget);
  return { film, hit: rate >= c.hitAt, flop: rate < c.flopAt };
}
/** What another studio's own work costs against a holder's, or why it isn't lending. */
export function studioLends(ctx: SimContext, play: PlaySave, world: Films | undefined, p: Property): { factor: number } | { no: string } {
  const c = ctx.cfg.rights.rivals, name = ctx.db.studios[p.holderId]?.name ?? 'Another studio', last = lastFilmOf(ctx, play, world, p);
  if (last?.hit && play.date.year - last.film.year < c.hitYears) return { no: `${name} owns it, and won’t lend it so soon after a hit.` };
  return { factor: last && !last.flop && play.date.year - last.film.year < c.idleYears ? c.markup : c.eager };
}

const fits = (ctx: SimContext, s: Studio, p: Property) => Math.max(0, ...Object.keys(p.genres).map((g) => s.genreSpecialties[g] ?? 0));
const heldBy = (ctx: SimContext, play: PlaySave, studioId: string) => (play.rivalGrants ?? []).filter((g) => g.studioId === studioId && g.until >= play.date.year && g.made.length < g.films).length;
/** Rivals who would want a work now, keenest first. */
function wanting(ctx: SimContext, play: PlaySave, p: Property): Studio[] {
  const c = ctx.cfg.rights.rivals;
  return Object.values(ctx.db.studios).filter((s) => s.id !== play.studioId && s.id !== p.holderId && !s.producer && heldBy(ctx, play, s.id) < (c.perTier[s.tier] ?? 0) && fits(ctx, s, p) > 0)
    .sort((a, b) => fits(ctx, b, p) - fits(ctx, a, p) || a.id.localeCompare(b.id));
}
/** Who would bid against us for this, this quarter. */
export function interestedIn(ctx: SimContext, play: PlaySave, p: Property, popularity: number): string[] {
  const c = ctx.cfg.rights.rivals;
  if (!rightsMarketOn(ctx, play) || popularity < c.bidFrom) return [];
  const dice = new Rng(`${play.saveSeed}:rightsbid:${p.id}:${play.date.year}.${Math.floor(play.date.week / 13)}`);
  return wanting(ctx, play, p).slice(0, c.bidders).filter(() => dice.chance(popularity / 100)).map((s) => s.id);
}

const license = (play: PlaySave, propertyId: string, studioId: string, films: number, years: number): void => {
  play.rivalGrants = [...(play.rivalGrants ?? []), { key: `rival:grant.${(play.rivalGrants?.length ?? 0) + 1}`, propertyId, studioId, kind: 'license', from: play.date.year, until: play.date.year + years, films, made: [] }];
};

/** Say yes or no to a rival who wants a work of ours: for one film, when we may still use it ourselves, or for good. */
export function answerRightsOffer(db: Database, src: PlaySave, id: string, yes: boolean): PlaySave {
  const o = src.rightsOffers?.find((x) => x.id === id);
  if (!o) throw new Error('That offer is gone.');
  const play: PlaySave = { ...src, rightsOffers: src.rightsOffers!.filter((x) => x !== o) };
  if (yes && o.buy) { changeOwner(db, play, o.propertyId, o.studioId, 'you'); pay(play, -o.fee); }
  else if (yes) { license(play, o.propertyId, o.studioId, 1, 3); pay(play, -o.fee); }
  return play;
}

/** A rival's film that is really about a known character: settled when it starts shooting, so its title says so from then on. */
export interface RivalUse { filmId: string; propertyId: string; characterId: string; as: string; title: string; rushed?: true }

/** The rights-holding studio's film as it is known once the character is in it. */
const dressed = (rec: FilmRecord, u: RivalUse): FilmRecord => (rec.title === u.title ? rec : { ...rec, title: u.title });
export const withRivalUses = <T extends { record: FilmRecord }>(slate: T[], uses: readonly RivalUse[] | undefined): T[] => {
  if (!uses?.length) return slate;
  const by = new Map(uses.map((u) => [u.filmId, u]));
  return slate.map((f) => { const u = by.get(f.record.id); return u ? { ...f, record: dressed(f.record, u) } : f; });
};

/**
 * A rival starts shooting. With rights to something that fits, the film becomes one about that character, title and all.
 * Only a film the game made up can become something else: a planned film is already about what it is about. Changes `play`.
 */
export function planRivalUse(ctx: SimContext, play: PlaySave, rec: FilmRecord, leadId: string, world: Films): RivalUse | undefined {
  if (!rightsMarketOn(ctx, play) || rec.studioId === play.studioId || ctx.db.planned_films[rec.id] || play.rivalUses?.some((u) => u.filmId === rec.id)) return undefined;
  const c = ctx.cfg.rights.rivals, y = play.date.year, dice = new Rng(`${play.saveSeed}:rightsuse:${rec.id}`), roll = dice.next();
  const actor = ctx.db.actors[leadId];
  const works = Object.values(ctx.db.properties).filter((p) => p.characters.length && !isPublic(ctx, play, p)).flatMap((property) => {
    const own = property.holderId === rec.studioId;
    const g = filmGrants(ctx, play, property.id).filter((x) => x.studioId === rec.studioId)[0];
    if (!own && !g) return [];
    const end = g && !own ? grantEnd(ctx, play, g) : undefined, last = !!end && end.year <= y;
    // In the last year any film will do; otherwise it has to be the right kind.
    return last || (property.genres[rec.genre] ?? 0) > 0 ? [{ property, g, last }] : [];
  }).sort((a, b) => Number(b.last) - Number(a.last) || a.property.id.localeCompare(b.property.id));
  const pick = works.find((w) => w.last || roll < c.useChance);
  if (!pick) return undefined;
  const people = pick.property.characters.flatMap((id) => { const x = ctx.db.characters[id]; return x && x.startState.status !== 'dead' && (!x.gender || !actor || actor.gender === x.gender || (actor.gender !== 'male' && actor.gender !== 'female')) ? [x] : []; });
  const who = people.sort((a, b) => b.popularity - a.popularity)[0];
  if (!who) return undefined;
  if (pick.g?.films !== undefined) play.rivalGrants = (play.rivalGrants ?? []).map((g) => (g.key === pick.g!.key ? { ...g, made: [...g.made, rec.id] } : g));
  else if (pick.g?.useItOrLoseItYears) play.rightsUsed = { ...play.rightsUsed, [pick.g.key]: y };
  const about = { kind: lastFilmWith(ctx, play, world, [who.id]) ? 'sequel' as const : 'solo' as const, characters: [who.id] };
  const title = titleIdeas(ctx, play, world, about).find((t) => !play.rivalUses?.some((u) => u.title === t)) ?? who.name;
  const use: RivalUse = { filmId: rec.id, propertyId: pick.property.id, characterId: who.id, as: who.name, title, ...(pick.last ? { rushed: true } : {}) };
  play.rivalUses = [...(play.rivalUses ?? []), use].slice(-200);
  return use;
}

/** A rival's film opens: if it was made about a known character, its lead plays them. */
export function rivalUse(ctx: SimContext, play: PlaySave, rec: FilmRecord): { rec: FilmRecord; property?: Property; rushed?: boolean } {
  const u = play.rivalUses?.find((x) => x.filmId === rec.id), property = u && ctx.db.properties[u.propertyId];
  const lead = rec.credits.findIndex((c) => c.role === 'lead' || c.role === 'voice');
  if (!u || !property || lead < 0 || rec.credits.some((c) => c.characterId)) return { rec };
  return { rec: { ...dressed(rec, u), credits: rec.credits.map((x, i) => (i === lead ? { ...x, characterId: u.characterId, as: u.as } : x)) }, property, ...(u.rushed ? { rushed: true } : {}) };
}

/**
 * Saves from before the fix: a rival's planned film was handed one of its studio's characters when it opened (a comedy with a
 * pirate captain in it). Takes those out again. Characters the plan itself has in it stay.
 */
export function untangle(db: Pick<Database, 'planned_films'>, films: readonly FilmRecord[]): FilmRecord[] {
  return films.map((f) => {
    const plan = f.source === 'background' ? db.planned_films[f.id] : undefined;
    if (!plan || !f.credits.some((c) => c.characterId)) return f;
    const real = new Set(plan.credits.flatMap((c) => c.characterId ?? []));
    if (f.credits.every((c) => !c.characterId || real.has(c.characterId))) return f;
    return { ...f, credits: f.credits.map((c) => { if (!c.characterId || real.has(c.characterId)) return c; const { characterId: _c, as: _a, ...rest } = c; return rest; }) };
  });
}

export interface MarketNews { title?: string; body?: string; attention?: boolean; headline?: { key: string; vars: Record<string, string> } }
/** This week: bids that close, rivals who sign, and one who wants something of ours. Changes `play`. `ask` prices one film. */
export function rightsMarketWeek(ctx: SimContext, play: PlaySave, ask: (p: Property, buy: boolean) => number, win: (a: Auction) => void, popularity: (p: Property) => number): MarketNews[] {
  if (!rightsMarketOn(ctx, play)) return [];
  const c = ctx.cfg.rights.rivals, now = absWeek(play.date), dice = new Rng(`${play.saveSeed}:rightsmarket:${now}`), out: MarketNews[] = [];
  const studio = (id: string) => ctx.db.studios[id]?.name ?? 'A rival', signed = (p: Property, by: string) => ({ headline: { key: 'rights_signed', vars: { property: p.name, studio: studio(by), holder: ctx.db.rights_holders[p.holderId]?.name ?? studio(p.holderId) } } });
  for (const a of (play.auctions ?? []).filter((x) => x.closes <= now)) {
    const p = ctx.db.properties[a.propertyId]!;
    play.auctions = play.auctions!.filter((x) => x !== a);
    // Each rival makes up its own mind around the price we were asked.
    const best = a.rivals.map((id) => ({ id, bid: a.ask * Math.exp(dice.normal(c.bidMean, c.bidSd)) })).sort((x, y) => y.bid - x.bid)[0];
    if (isPublic(ctx, play, p)) continue;
    if (a.fee <= play.cash && (!best || a.fee >= best.bid)) { win(a); out.push({ title: `‘${p.name}’ is ours`, body: `Our ${moneyText(a.fee)} was the best bid.`, attention: true, ...signed(p, play.studioId) }); }
    else if (best) { license(play, p.id, best.id, a.films, a.years); out.push({ title: `We lost ‘${p.name}’`, body: a.fee > play.cash ? 'We no longer had the cash for our bid.' : `${studio(best.id)} bid more. It cost us nothing.`, attention: true, ...signed(p, best.id) }); }
  }
  if (play.rightsOffers?.some((o) => o.by <= now)) play.rightsOffers = play.rightsOffers.filter((o) => o.by > now);
  if (now % 13) return out;
  for (const p of Object.values(ctx.db.properties).sort((a, b) => a.id.localeCompare(b.id))) {
    if (p.firstYear > play.date.year || !p.characters.length || isPublic(ctx, play, p) || play.auctions?.some((a) => a.propertyId === p.id)) continue;
    const ours = p.holderId === play.studioId;
    if ((!ours && ctx.db.studios[p.holderId]) || filmGrants(ctx, play, p.id).some((g) => g.studioId !== p.holderId && !g.characters)) continue;
    const who = wanting(ctx, play, p).slice(0, 4);
    if (!who.length || !dice.chance((ours ? c.offerChance : c.buyChance) * popularity(p) / 100)) continue;
    const by = dice.pick(who);
    if (!ours) { license(play, p.id, by.id, dice.int(1, 2), dice.int(3, 5)); out.push(signed(p, by.id)); continue; }
    if (play.rightsOffers?.some((o) => o.propertyId === p.id)) continue;
    const buy = dice.chance(c.buyShare);
    const fee = Math.round(ask(p, buy) * Math.exp(dice.normal(c.bidMean, c.bidSd)) / 1e4) * 1e4;
    play.rightsOffers = [...(play.rightsOffers ?? []), { id: `o${now}.${p.id}`, propertyId: p.id, studioId: by.id, fee, by: now + c.answerWeeks, ...(buy ? { buy } : {}) }];
    out.push({ title: `${by.name} wants ‘${p.name}’`, body: buy ? `They offer ${moneyText(fee)} to own it. What we have already greenlit goes ahead; after that it is theirs. Answer on Industry, Rights, within ${c.answerWeeks} weeks.` : `They offer ${moneyText(fee)} to make one film from it within three years. We could still use it ourselves. Answer on Industry, Rights, within ${c.answerWeeks} weeks.`, attention: true });
  }
  return out;
}
