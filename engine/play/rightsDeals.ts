/**
 * Buying rights (docs/proposals/rights.md, R3): a license for some films or a work outright, from the holder who owns it; what each
 * holder thinks of us; and what a known character is worth on opening weekend (character-pool.md, section 5).
 * Both on in the base game (owner): rights.deals.enabled and characters.pull.enabled.
 */
import { absWeek } from '../ai/bots';
import type { PlannedFilm, Property, RightsHolder } from '../model/entities';
import type { CastSlot } from '../model/production';
import type { FilmResult } from '../sim/film';
import type { SimContext } from '../sim/quality';
import { ownsPlanned } from '../sim/background';
import { budgetNeeded } from '../sim/quality';
import { clamp } from '../sim/util';
import type { SaveWorld } from '../save/save';
import { characterLock, characterProfile, characterRights, poolCharacter, popularityNow } from './characters';
import { pay } from './contracts';
import { filmGrants, showGrants, isPublic, propertyFreeYear, publicYear, rightsOn } from './rights';
import { changeOwner } from './owners';
import { grantsNow, type Grant } from './rights';
import { interestedIn, rightsMarketOn, rightsMarketWeek, studioLends, type MarketNews } from './rightsMarket';
import type { PlaySave, Production } from './state';
import { moneyText } from './text';

/** Rights bought in this game. A grant like the pack's, with a number of films. */
export interface BoughtGrant {
  key: string; propertyId: string; kind: 'license' | 'owned' | 'loan' | 'shared' | 'coproduction'; from: number; until?: number;
  /** A loan: this character only, in a smaller part. Shared: the other side's part of what the film earns. */
  characters?: string[]; share?: number; with?: string;
  /** A license for a show, not a film. `films` then counts shows. */ media?: 'television';
  /** Films it covers, and the ones greenlit under it. Owned: as many as we like. */
  films?: number; made: string[];
  paid: number;
}
/** What a holder thinks of us, and why. */
export interface HolderView { score: number; notes: { week: number; by: number; text: string }[] }
export interface RightsTalks { propertyId: string; rounds: number; week: number; coolUntil?: number }

export const rightsDealsOn = (ctx: SimContext, play: PlaySave) => ctx.cfg.rights.deals.enabled && rightsOn(play);

// ─── Holders ────────────────────────────────────────────────────────────────

export const holderView = (ctx: SimContext, play: PlaySave, holderId: string): HolderView => play.holders?.[holderId] ?? { score: ctx.cfg.rights.deals.attitude.start, notes: [] };
export function holderWord(score: number): string { return score >= 75 ? 'Delighted with us' : score >= 60 ? 'Warm' : score >= 40 ? 'Neutral' : score >= 20 ? 'Wary' : 'Won’t deal with us'; }
/** Move what a holder thinks. Changes `play`. */
function move(ctx: SimContext, play: PlaySave, holderId: string, by: number, text: string): void {
  const was = holderView(ctx, play, holderId), score = clamp(Math.round(was.score + by), 0, 100);
  play.holders = { ...play.holders, [holderId]: { score, notes: [{ week: absWeek(play.date), by: score - was.score, text }, ...was.notes].slice(0, 8) } };
}
const holdersIn = (ctx: SimContext, play: PlaySave, cast: readonly CastSlot[]): RightsHolder[] =>
  [...new Set(cast.flatMap((c) => { const p = ctx.db.properties[ctx.db.characters[c.characterId ?? '']?.propertyId ?? '']; return p && !isPublic(ctx, play, p) ? [p.holderId] : []; }))].flatMap((id) => ctx.db.rights_holders[id] ?? []);

/** Opening day: the holders of everyone in it take a view. Changes `play`. */
export function noteHolders(ctx: SimContext, play: PlaySave, p: Production, r: Pick<FilmResult, 'audienceScore' | 'profit'>): void {
  if (!rightsDealsOn(ctx, play)) return;
  const a = ctx.cfg.rights.deals.attitude, title = p.pitch.script.title;
  for (const h of holdersIn(ctx, play, p.cast)) {
    const cares = a.cares[h.temperament];
    const fans = (r.audienceScore >= a.likedAt ? a.liked : r.audienceScore <= a.dislikedAt ? -a.disliked : 0) * cares.fans;
    const money = (r.profit > 0 ? a.profit : -a.profit) * cares.money;
    move(ctx, play, h.id, fans + money, `‘${title}’ ${fans > 0 ? 'pleased the fans' : fans < 0 ? 'let the fans down' : 'left the fans unmoved'} and ${money > 0 ? 'made money' : 'lost money'}`);
  }
}

// ─── Prices ─────────────────────────────────────────────────────────────────

/** How loved a work is now: its best-known character. */
export const workPopularity = (ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>, p: Property): number => Math.max(0, ...p.characters.map((id) => popularityNow(ctx, play, world, id)));
/** A normal budget for the kind of film it would be. */
function normalBudget(ctx: SimContext, play: PlaySave, p: Property): number {
  const best = Object.entries(p.genres).filter(([g]) => ctx.db.genres[g]).sort((a, b) => b[1] - a[1])[0]?.[0];
  const genres = best ? [ctx.db.genres[best]!] : Object.values(ctx.db.genres);
  return genres.reduce((s, g) => s + budgetNeeded(ctx, g, 1, play.date.year), 0) / genres.length;
}
export interface RightsTerms { kind: BoughtGrant['kind'] | 'television'; /** Who a loan is for. */ characterId?: string; films: number; years: number; fee: number }
/** What the holder wants for it today. */
export function rightsAsk(ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>, p: Property, t: Omit<RightsTerms, 'fee'>): number {
  const c = ctx.cfg.rights.deals, love = workPopularity(ctx, play, world, p) / 100;
  const one = normalBudget(ctx, play, p) * (c.share[0]! + (c.share[1]! - c.share[0]!) * love) * c.scale;
  // Rights that will soon be anybody's are worth less.
  const free = propertyFreeYear(ctx, p), left = play.settings?.publicDomain === 'freeze' || free === undefined ? Infinity : free - play.date.year;
  const s = ctx.cfg.rights.sharing;
  const size = t.kind === 'loan' ? s.loan : t.kind === 'television' ? ctx.cfg.rights.television.fee * (1 + c.extraYear * Math.max(0, t.years - ctx.cfg.rights.television.years)) : t.kind === 'coproduction' ? ctx.cfg.rights.coproduction.fee : t.kind === 'shared' ? s.fee * (1 + c.extraFilm * (t.films - 1)) : t.kind === 'owned' ? c.ownedFilms * clamp(left / 20, 0.1, 1) : (1 + c.extraFilm * (t.films - 1)) * (1 + c.extraYear * Math.max(0, t.years - 2 * t.films));
  const feel = 1 + c.attitude.price * (50 - holderView(ctx, play, p.holderId).score) / 50;
  const lends = ctx.db.studios[p.holderId] && p.holderId !== play.studioId ? studioLends(ctx, play, world, p) : undefined;
  // Someone else's hit costs more to borrow from than an idle work.
  const hot = lends && 'no' in lends ? ctx.cfg.rights.rivals.markup : 1;
  const raw = one * (lends && 'factor' in lends ? lends.factor : 1) * hot * size * feel, unit = Math.pow(10, Math.max(0, Math.floor(Math.log10(Math.max(1, raw))) - 1));
  return Math.ceil(raw / unit) * unit;
}

const talksOn = (play: PlaySave, id: string) => play.rightsTalks?.find((t) => t.propertyId === id);
/** A studio with rights of its own to this work that would share them: the owner, or whoever holds the film rights. */
export function sharer(ctx: SimContext, play: PlaySave, p: Property): string | undefined {
  if (!ctx.cfg.rights.sharing.enabled || !rightsMarketOn(ctx, play) || p.holderId === play.studioId) return undefined;
  return filmGrants(ctx, play, p.id).find((g) => !g.open && g.studioId !== play.studioId)?.studioId ?? (ctx.db.studios[p.holderId] ? p.holderId : undefined);
}
/** Another studio parts with a work of its own only after a flop, or when it has done nothing with it for a while. */
const wouldSell = (ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'> | undefined, p: Property): boolean => { const l = studioLends(ctx, play, world, p); return 'factor' in l && l.factor === ctx.cfg.rights.rivals.eager; };
/** What we could ask for now. */
export function dealKinds(ctx: SimContext, play: PlaySave, p: Property, world?: Pick<SaveWorld, 'films'>): RightsTerms['kind'][] {
  if (rightsProblem(ctx, play, p, world)) return [];
  const buy = !buyProblem(ctx, play, p, world), holder = ctx.db.rights_holders[p.holderId], loans = ctx.cfg.rights.sharing.enabled && rightsMarketOn(ctx, play);
  const other = sharer(ctx, play, p), together = other && ctx.cfg.rights.coproduction.enabled && ctx.cfg.cofinance.enabled && !ctx.db.studios[other]?.producer;
  return [...(buy ? ['license' as const] : []), ...(buy && (holder || wouldSell(ctx, play, world, p)) ? ['owned' as const] : []), ...(loans && (buy || other) ? ['loan' as const] : []), ...(other ? ['shared' as const] : []),
    ...(together ? ['coproduction' as const] : []), ...(showProblem(ctx, play, p, world) ? [] : ['television' as const])];
}
/** Why there is nothing to talk about. */
export function rightsProblem(ctx: SimContext, play: PlaySave, p: Property, world?: Pick<SaveWorld, 'films'>): string | undefined {
  const no = buyProblem(ctx, play, p, world);
  if (no && !showProblem(ctx, play, p, world)) return undefined;
  // What another studio won't sell, it may still lend or share.
  if (!no || !sharer(ctx, play, p) || !p.characters.length || isPublic(ctx, play, p, publicYear(play)) || (talksOn(play, p.id)?.coolUntil ?? 0) > absWeek(play.date) || play.auctions?.some((a) => a.propertyId === p.id)) return no;
  return play.grants?.some((g) => g.propertyId === p.id && g.kind === 'owned') ? no : undefined;
}
function buyProblem(ctx: SimContext, play: PlaySave, p: Property, world?: Pick<SaveWorld, 'films'>): string | undefined {
  const now = absWeek(play.date), holder = ctx.db.rights_holders[p.holderId];
  if (!rightsDealsOn(ctx, play)) return 'Rights aren’t for sale in this game.';
  if (isPublic(ctx, play, p, publicYear(play))) return 'It is public domain: anyone may film it.';
  if (p.holderId === play.studioId) return 'It is ours.';
  if (!holder) {
    if (!rightsMarketOn(ctx, play)) return 'Another studio owns it, and isn’t selling.';
    const lends = studioLends(ctx, play, world, p);
    if ('no' in lends) return lends.no;
  }
  if (play.auctions?.some((a) => a.propertyId === p.id)) return 'Our bid is in. We’ll hear soon.';
  if (!p.characters.length) return 'There is nobody in it to film yet.';
  const grants = filmGrants(ctx, play, p.id);
  if (grants.some((g) => g.studioId === play.studioId && g.kind === 'owned')) return 'We own the film rights.';
  const other = grants.find((g) => !g.open && g.studioId !== play.studioId && g.studioId !== p.holderId);
  if (other) return `${ctx.db.studios[other.studioId]?.name ?? 'Another studio'} has the film rights.`;
  if (holder && holderView(ctx, play, holder.id).score < ctx.cfg.rights.deals.attitude.refuse) return `${holder.name} won’t deal with us after the last ones.`;
  const cool = talksOn(play, p.id)?.coolUntil;
  if (cool !== undefined && cool > now) return `They won’t talk about it for ${cool - now} more weeks.`;
  return undefined;
}

/** A show needs rights of its own (R7). Off: film rights cover television, as before. */
export const showRightsOn = (ctx: SimContext, play: PlaySave) => ctx.cfg.rights.television.enabled && ctx.cfg.tv.enabled && rightsDealsOn(ctx, play);
/** Why we can't ask for the television rights. */
function showProblem(ctx: SimContext, play: PlaySave, p: Property, world?: Pick<SaveWorld, 'films'>): string | undefined {
  if (!showRightsOn(ctx, play)) return 'Television rights aren’t dealt in separately.';
  if (isPublic(ctx, play, p, publicYear(play)) || p.holderId === play.studioId || !p.characters.length) return 'There is nothing to ask for.';
  const held = showGrants(ctx, play, p.id)[0], holder = ctx.db.rights_holders[p.holderId];
  if (held) return held.studioId === play.studioId ? 'We have the television rights.' : `${ctx.db.studios[held.studioId]?.name ?? 'Another studio'} has the television rights.`;
  if (holder ? holderView(ctx, play, holder.id).score < ctx.cfg.rights.deals.attitude.refuse : !rightsMarketOn(ctx, play) || 'no' in studioLends(ctx, play, world, p)) return 'They won’t part with the television rights.';
  return (talksOn(play, p.id)?.coolUntil ?? 0) > absWeek(play.date) || play.auctions?.some((a) => a.propertyId === p.id) ? 'They won’t talk now.' : undefined;
}
/** Why a character can't be in one of our shows. */
export function showLock(ctx: SimContext, play: PlaySave, id: string): string | undefined {
  const w = ctx.db.properties[ctx.db.characters[id]?.propertyId ?? ''];
  if (!showRightsOn(ctx, play) || !w) return characterLock(ctx, play, id);
  if (w.holderId === play.studioId || characterRights(ctx, play, id).free || showGrants(ctx, play, w.id).some((g) => g.studioId === play.studioId && (!g.characters || g.characters.includes(id)))) return undefined;
  return 'We don’t have the television rights';
}
/** A pilot uses up the show licenses it needs. Changes `play`. */
export function useShowGrants(ctx: SimContext, play: PlaySave, showId: string, characters: readonly string[]): void {
  if (!showRightsOn(ctx, play)) return;
  const keys = new Set([...new Set(characters.map((id) => ctx.db.characters[id]?.propertyId))].flatMap((w) => (w ? showGrants(ctx, play, w).filter((g) => g.studioId === play.studioId).slice(0, 1).map((g) => g.key) : [])));
  if (keys.size && play.grants) play.grants = play.grants.map((g) => (keys.has(g.key) ? { ...g, made: [...g.made, showId] } : g));
}

export interface RightsAnswer { says: 'yes' | 'bidding' | 'price' | 'not_for_sale' | 'gone'; text: string; ask?: number; left: number }
/** Weeks before opening from which a rival's film is too far along to stop. */
const TOO_LATE = 45;
/** Rivals' planned films of a work that hasn't started shooting stop while its film rights are ours. */
export const stoodDown = (ctx: SimContext, play: PlaySave, propertyId: string, until?: number): PlannedFilm[] => {
  const now = absWeek(play.date), gone = new Set(play.taken ?? []);
  return !play.planned ? [] : Object.values(ctx.db.planned_films).filter((f) => f.propertyId === propertyId && !gone.has(f.id) && !ownsPlanned(ctx.db, play.studioId, f) && absWeek({ year: f.year, week: f.week }) > now + TOO_LATE && (until === undefined || f.year <= until));
};
function standDown(ctx: SimContext, play: PlaySave, propertyId: string, until?: number): void {
  const off = stoodDown(ctx, play, propertyId, until);
  if (!off.length) return;
  play.taken = [...(play.taken ?? []), ...off.map((f) => f.id)];
  play.decisions = [...(play.decisions ?? []), ...off.map((f) => ({ week: absWeek(play.date), by: 'you' as const, do: 'cancel' as const, filmId: f.id, title: f.title, was: ctx.db.studios[f.studioId]?.shortName ?? '' }))];
}
/** The rights change hands and the fee is paid. Changes `play`. */
function sign(ctx: SimContext, play: PlaySave, t: RightsTerms & { propertyId: string; share?: number; with?: string }): BoughtGrant {
  const grant: BoughtGrant = {
    key: `made:grant.${(play.grants?.length ?? 0) + 1}`, propertyId: t.propertyId, kind: t.kind === 'television' ? 'license' : t.kind, ...(t.kind === 'television' ? { media: 'television' as const } : {}), from: play.date.year, made: [], paid: t.fee,
    ...(t.kind !== 'owned' ? { until: play.date.year + t.years, films: t.films } : {}),
    ...(t.characterId ? { characters: [t.characterId] } : {}), ...(t.share ? { share: t.share } : {}), ...(t.with ? { with: t.with } : {}),
  };
  // Bought from a studio, the work itself changes hands.
  if (t.kind === 'owned' && ctx.db.studios[ctx.db.properties[t.propertyId]!.holderId]) changeOwner(ctx.db, play, t.propertyId, play.studioId, 'you');
  else play.grants = [...(play.grants ?? []), grant];
  if (t.kind === 'license' || t.kind === 'owned') standDown(ctx, play, t.propertyId, grant.until);
  pay(play, t.fee);
  return grant;
}
/** The week's dealings between rivals, holders and us. Changes `play`. */
export const marketWeek = (ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>): MarketNews[] =>
  rightsMarketWeek(ctx, play, (p, buy) => rightsAsk(ctx, play, world, p, buy ? { kind: 'owned', films: 1, years: 1 } : { kind: 'license', films: 1, years: 3 }), (a) => { sign(ctx, play, a); }, (p) => workPopularity(ctx, play, world, p));

/** Put an offer to a holder. A yes signs it and pays the fee. */
export function offerForRights(ctx: SimContext, src: PlaySave, world: Pick<SaveWorld, 'films'>, propertyId: string, terms: RightsTerms): { play: PlaySave; answer: RightsAnswer } {
  const p = ctx.db.properties[propertyId], problem = p ? rightsProblem(ctx, src, p, world) : 'No such work.';
  if (!p || problem) throw new Error(problem);
  const c = ctx.cfg.rights.deals, now = absWeek(src.date), holder = ctx.db.rights_holders[p.holderId], other = terms.kind === 'loan' || terms.kind === 'shared' || terms.kind === 'coproduction' ? sharer(ctx, src, p) : undefined, owner = ctx.db.studios[other ?? '']?.name ?? holder?.name ?? ctx.db.studios[p.holderId]!.name;
  const films = Math.round(clamp(terms.films, 1, c.films)), years = Math.round(clamp(terms.years, 1, c.years)), fee = Math.round(terms.fee);
  if (fee > src.cash) throw new Error('We don’t have the cash.');
  const play: PlaySave = { ...src, rightsTalks: (src.rightsTalks ?? []).filter((t) => t.propertyId !== propertyId && (t.coolUntil ?? t.week + 26) > now) };
  if (terms.kind === 'owned' && (holder ? c.neverSell.includes(holder.temperament) : !wouldSell(ctx, src, world, p))) return { play: src, answer: { says: 'not_for_sale', text: `${owner} won’t sell it outright. A license is another matter.`, left: c.rounds } };
  if (!dealKinds(ctx, src, p, world).includes(terms.kind)) throw new Error('They won’t agree to that kind of deal.');
  if (terms.kind === 'loan' && !p.characters.includes(terms.characterId ?? '')) throw new Error('Say who we want to borrow.');
  const one = ['loan', 'television', 'coproduction'].includes(terms.kind) ? 1 : films;
  const ask = rightsAsk(ctx, src, world, p, { kind: terms.kind, films: one, years });
  if (fee >= ask) {
    const rivals = terms.kind !== 'license' && terms.kind !== 'owned' ? [] : interestedIn(ctx, src, p, workPopularity(ctx, src, world, p));
    if (rivals.length) {
      const closes = now + ctx.cfg.rights.rivals.bidWeeks;
      play.auctions = [...(src.auctions ?? []), { propertyId, kind: terms.kind as 'license' | 'owned', films, years, fee, ask, closes, rivals }];
      return { play, answer: { says: 'bidding', left: 0, text: `${owner} likes it, but ${rivals.map((id) => ctx.db.studios[id]?.name ?? 'a rival').join(' and ')} ${rivals.length === 1 ? 'is' : 'are'} interested too. Sealed bids close in ${ctx.cfg.rights.rivals.bidWeeks} weeks, and ours is ${moneyText(fee)}.` } };
    }
    const was = src.grants?.find((g) => g.propertyId === propertyId && g.kind === 'license' && !g.media && (g.until ?? Infinity) >= src.date.year);
    const stopped = terms.kind === 'license' || terms.kind === 'owned' ? stoodDown(ctx, src, propertyId, terms.kind === 'owned' ? undefined : src.date.year + years) : [];
    const grant = sign(ctx, play, { propertyId, kind: terms.kind, films: one, years, fee, ...(terms.kind === 'loan' ? { characterId: terms.characterId! } : {}), ...(terms.kind === 'shared' ? { share: ctx.cfg.rights.sharing.share } : {}), ...(other ? { with: other } : {}) });
    const halted = stopped.length ? ` Nobody else can film it meanwhile: ${stopped.map((f) => `‘${f.title}’`).join(' and ')} ${stopped.length === 1 ? 'is' : 'are'} off.` : '';
    return { play, answer: { says: 'yes', text: (terms.kind === 'owned' ? `‘${p.name}’ is ours.` : terms.kind === 'television' ? `One show from ‘${p.name}’, for as long as it runs, with its pilot shot by the end of ${grant.until}.` : terms.kind === 'coproduction' ? `Agreed: one film of ‘${p.name}’ with ${owner}, greenlit by the end of ${grant.until}. They pay ${Math.round(ctx.cfg.rights.coproduction.share * 100)}% of what it costs and take the same of what it earns.` : terms.kind === 'loan' ? `${owner} lends us ${ctx.db.characters[terms.characterId!]?.name} for one film, in a smaller part, greenlit by the end of ${grant.until}.` : terms.kind === 'shared' ? `Agreed: ${films === 1 ? 'one film' : `${films} films`}, and ${owner} takes ${Math.round(ctx.cfg.rights.sharing.share * 100)}% of what we earn from ${films === 1 ? 'it' : 'them'}.` : `${was ? 'Added: ' : ''}${films === 1 ? 'one film' : `${films} films`} of ‘${p.name}’, greenlit by the end of ${grant.until}.`) + halted, left: 0 } };
  }
  const old = talksOn(src, propertyId), rounds = (old && now - old.week <= 13 && old.coolUntil === undefined ? old.rounds : 0) + (fee < ask * c.insult ? 2 : 1), left = Math.max(0, c.rounds - rounds);
  play.rightsTalks!.push({ propertyId, rounds, week: now, ...(left ? {} : { coolUntil: now + c.coolWeeks }) });
  return { play, answer: left ? { says: 'price', ask, left, text: `Not for that. ${owner} wants about ${moneyText(ask)}.` } : { says: 'gone', left, text: `${owner} has ended the talks. Try again in half a year.` } };
}

/** The bought grants a cast needs: a full license before a loan, the one that ends first. */
function grantsUsed(ctx: SimContext, play: PlaySave, cast: readonly (CastSlot | null)[]): Grant[] {
  const works = new Map<string, string[]>();
  for (const c of cast) { const id = c?.characterId, w = ctx.db.characters[id ?? '']?.propertyId; if (id && w) works.set(w, [...(works.get(w) ?? []), id]); }
  const used = new Map<string, Grant>();
  for (const [id, who] of works) {
    const work = ctx.db.properties[id];
    if (!work || work.holderId === play.studioId || isPublic(ctx, play, work)) continue;
    const ours = filmGrants(ctx, play, id).filter((g) => g.studioId === play.studioId).sort((a, b) => (a.until ?? 9999) - (b.until ?? 9999));
    // The pack's own grants, and what we own, cost nothing to use.
    if (ours.some((g) => g.films === undefined && !g.characters)) continue;
    const whole = ours.find((g) => !g.characters);
    if (whole) used.set(whole.key, whole);
    else for (const c of who) { const g = ours.find((x) => x.characters?.includes(c)); if (g?.films !== undefined) used.set(g.key, g); }
  }
  return [...used.values()];
}
/** The studio that makes this film with us because the work is theirs, and its share (R7). */
export function coProducer(ctx: SimContext, play: PlaySave, cast: readonly (CastSlot | null)[]): { studioId: string; share: number } | undefined {
  if (!play.grants?.some((g) => g.kind === 'coproduction')) return undefined;
  const key = grantsUsed(ctx, play, cast).find((g) => g.kind === 'coproduction')?.key, w = play.grants.find((g) => g.key === key)?.with;
  return w ? { studioId: w, share: ctx.cfg.rights.coproduction.share } : undefined;
}
/** What others take of a film's earnings: a partner's share, and a studio that alone may release a work. At most half. */
export function rightsCut(ctx: SimContext, play: PlaySave, cast: readonly (CastSlot | null)[]): number {
  const s = ctx.cfg.rights.sharing;
  if (!s.enabled || !rightsDealsOn(ctx, play)) return 0;
  const shares = grantsUsed(ctx, play, cast).map((g) => play.grants?.find((x) => x.key === g.key)?.share ?? 0);
  // Only a film that is theirs goes through them: a team film with a borrowed hero doesn't.
  const lead = cast.find((c) => c?.role === 'lead' || c?.role === 'voice'), work = ctx.db.properties[ctx.db.characters[lead?.characterId ?? '']?.propertyId ?? ''];
  const through = work && !isPublic(ctx, play, work) && grantsNow(ctx, play).some((g) => g.propertyId === work.id && g.kind === 'distribution' && g.media.includes('film') && g.studioId !== play.studioId && g.from <= play.date.year && (g.until ?? 9999) >= play.date.year);
  return Math.min(0.5, 1 - [...shares, through ? s.release : 0].reduce((a, x) => a * (1 - x), 1));
}
/** A borrowed character can't carry the film. */
export function loanProblems(ctx: SimContext, play: PlaySave, cast: readonly (CastSlot | null)[]): string[] {
  if (!play.grants?.some((g) => g.kind === 'loan')) return [];
  return cast.flatMap((c) => {
    const w = ctx.db.characters[c?.characterId ?? '']?.propertyId, work = ctx.db.properties[w ?? ''];
    if (!c || !work || !['lead', 'co_lead', 'voice'].includes(c.role) || work.holderId === play.studioId || isPublic(ctx, play, work)) return [];
    const ours = filmGrants(ctx, play, work.id).filter((g) => g.studioId === play.studioId && (!g.characters || g.characters.includes(c.characterId!)));
    return ours.length && ours.every((g) => g.kind === 'loan') ? [`${ctx.db.characters[c.characterId!]!.name} is only on loan: a supporting part or less.`] : [];
  });
}

/** A greenlight uses up one film of each license it needs. Changes `play`. */
export function useGrants(ctx: SimContext, play: PlaySave, p: Production): void {
  if (!rightsOn(play)) return;
  const cut = rightsCut(ctx, play, p.cast);
  if (cut) p.rightsCut = cut;
  for (const use of grantsUsed(ctx, play, p.cast)) {
    play.grants = (play.grants ?? []).map((g) => (g.key === use.key ? { ...g, made: [...g.made, p.id] } : g));
  }
}

/** Each January holders forget a little, and mind the films we never made. Changes `play`. */
export function holdersYear(ctx: SimContext, play: PlaySave): void {
  if (play.date.week !== 1 || !rightsDealsOn(ctx, play)) return;
  const a = ctx.cfg.rights.deals.attitude;
  if (play.holders) play.holders = Object.fromEntries(Object.entries(play.holders).map(([id, v]) => [id, { ...v, score: Math.round(v.score + (a.start - v.score) * a.drift) }]));
  for (const g of play.grants ?? []) if (g.films !== undefined && g.until === play.date.year - 1 && g.made.length < g.films) {
    const p = ctx.db.properties[g.propertyId];
    if (p) move(ctx, play, p.holderId, -a.unused, `We let ${g.media ? 'a show' : g.films - g.made.length === 1 ? 'a film' : `${g.films - g.made.length} films`} of ‘${p.name}’ lapse`);
  }
}

// ─── What a known character sells ───────────────────────────────────────────

/** Films with them, cameos aside, in the last `tiredYears`: people have just seen them. */
const seenLately = (ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>, id: string): number =>
  characterProfile(ctx, play, world, id)?.films.filter((x) => x.role !== 'cameo' && absWeek(play.date) - absWeek(x.film) < ctx.cfg.characters.pull.tiredYears * 52).length ?? 0;

/** 0–100: the best-known character, part by part, and some of everyone else's following. */
export function knownPull(ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>, cast: readonly (CastSlot | null)[]): number {
  const k = ctx.cfg.characters.pull;
  if (!k.enabled) return 0;
  const all = cast.flatMap((c) => (c?.characterId ? [{ from: poolCharacter(ctx, play, c.characterId)?.source?.id ?? c.characterId, pull: popularityNow(ctx, play, world, c.characterId) * (k.parts[c.role] ?? 0) / (1 + k.tired * seenLately(ctx, play, world, c.characterId)) }] : [])).sort((a, b) => b.pull - a.pull);
  const seen = new Set<string>();
  let sum = 0;
  all.forEach((x, i) => {
    // The best of each further world brings its own fans: a crossover.
    sum += x.pull * (i === 0 ? 1 : seen.has(x.from) ? k.others : k.crossover);
    seen.add(x.from);
  });
  return Math.min(100, Math.round(sum));
}
export const knownMultiplier = (ctx: SimContext, p: { known?: number }): number => (ctx.cfg.characters.pull.enabled && p.known ? 1 + ctx.cfg.characters.pull.strength * p.known / 100 : 1);
/** Films to come, with what their characters pull now. */
export function knownSlate(ctx: SimContext, play: PlaySave, world: Pick<SaveWorld, 'films'>): Production[] {
  if (!ctx.cfg.characters.pull.enabled) return play.slate;
  return play.slate.map((p) => {
    if (p.result) return p;
    const { known: was, ...rest } = p, known = knownPull(ctx, play, world, p.cast);
    return known === (was ?? 0) ? p : { ...rest, ...(known ? { known } : {}) };
  });
}
