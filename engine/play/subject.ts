/**
 * What a commissioned script is about: someone the studio may film, alone, again, afresh, or with others.
 * It decides who is in the script and what it is called. The script itself is as good or bad as any other.
 */
import { list } from '../model/pack';
import type { Script } from '../model/production';
import type { SaveWorld } from '../save/save';
import type { SimContext } from '../sim/quality';
import { scriptParts } from '../sim/parts';
import { characterLock, characterProfile, poolCharacter, type PartPicks } from './characters';
import type { PlaySave, Subject, SubjectKind } from './state';

export const SUBJECT_KINDS: Record<SubjectKind, { name: string; note: string }> = {
  solo: { name: 'Solo film', note: 'One character carries it.' },
  sequel: { name: 'Sequel', note: 'Carries on from the last film. Audiences expect the same faces.' },
  reboot: { name: 'Reboot', note: 'Starts over. Nobody needs to have seen the old ones.' },
  team_up: { name: 'Team up', note: 'Several characters from the same world share it.' },
  crossover: { name: 'Crossover', note: 'Characters from different worlds meet.' },
};
/** More than this and nobody has a part worth playing. */
export const MOST_CHARACTERS = 6;

type Films = Pick<SaveWorld, 'films'>;
const world = (ctx: SimContext, play: PlaySave, id: string) => poolCharacter(ctx, play, id)?.source?.id ?? id;
/** Films these characters have been in, oldest first. */
const filmsWith = (ctx: SimContext, play: PlaySave, w: Films, ids: readonly string[]) =>
  [...new Map(ids.flatMap((id) => characterProfile(ctx, play, w, id)?.films.filter((f) => f.role !== 'cameo') ?? []).map((f) => [f.film.id, f.film])).values()].sort((a, b) => a.year - b.year || (a.week ?? 0) - (b.week ?? 0));
export const lastFilmWith = (ctx: SimContext, play: PlaySave, w: Films, ids: readonly string[]) => filmsWith(ctx, play, w, ids.slice(0, 1)).at(-1);

/** The kinds of film these characters could be in, the likeliest first. */
export function subjectKinds(ctx: SimContext, play: PlaySave, w: Films, characters: readonly string[]): SubjectKind[] {
  if (!characters.length) return [];
  const crossed = new Set(characters.map((id) => world(ctx, play, id))).size > 1;
  const first: SubjectKind = characters.length === 1 ? 'solo' : crossed ? 'crossover' : 'team_up';
  return [first, ...(lastFilmWith(ctx, play, w, characters) ? ['sequel' as const, 'reboot' as const] : [])];
}

/** Why this can't be what the script is about (empty = it can). */
export function subjectProblems(ctx: SimContext, play: PlaySave, s: Subject): string[] {
  const out: string[] = [];
  if (!s.characters.length) out.push('Pick who it is about.');
  if (s.characters.length > MOST_CHARACTERS) out.push(`At most ${MOST_CHARACTERS} known characters in one script.`);
  if (new Set(s.characters).size < s.characters.length) out.push('Somebody is in it twice.');
  for (const id of s.characters) {
    const c = poolCharacter(ctx, play, id), lock = c && characterLock(ctx, play, id);
    if (!c) out.push('That character no longer exists.');
    else if (lock) out.push(`We can't film ${c.name} yet: ${lock}.`);
  }
  return out;
}

const plain = (t: string) => t.toLowerCase().replace(/^(the|a|an) /, '');
/** "Iron Harbor 2" → "Iron Harbor", 2. */
const numbered = (t: string): { base: string; n: number } => {
  const m = /^(.*?)\s+(\d{1,2}|II|III|IV|V|VI|VII|VIII|IX)$/.exec(t), roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];
  return m ? { base: m[1]!, n: /^\d/.test(m[2]!) ? Number(m[2]) : roman.indexOf(m[2]!) + 1 } : { base: t, n: 1 };
};

/** Titles that suit it and that no film has, best first. No dice: the same film gets the same ideas. */
export function titleIdeas(ctx: SimContext, play: PlaySave, w: Films, s: Subject): string[] {
  const names = s.characters.flatMap((id) => poolCharacter(ctx, play, id)?.name ?? []);
  if (!names.length) return [];
  const used = new Set([
    ...Object.values(ctx.db.films).map((f) => f.title), ...w.films.map((f) => f.title), ...play.slate.map((p) => p.pitch.script.title), ...play.development.map((h) => h.pitch.script.title),
    ...(play.commissions ?? []).flatMap((c) => c.title ?? []), ...(play.planned ? Object.values(ctx.db.planned_films).filter((f) => !play.taken?.includes(f.id)).map((f) => f.title) : []),
  ].map(plain));
  const last = s.kind === 'sequel' ? lastFilmWith(ctx, play, w, s.characters) : undefined;
  const follow: string[] = [];
  if (last) { const { base, n } = numbered(last.title.split(': ')[0]!); for (let k = n + 1; k < n + 5; k++) follow.push(`${base} ${k}`); }
  const fill = (t: string) => t.replaceAll('{a}', names[0]!).replaceAll('{b}', names[1] ?? names[0]!).replaceAll('{world}', poolCharacter(ctx, play, s.characters[0]!)?.source?.name ?? names[0]!);
  const kind = s.characters.length > 1 && s.kind !== 'crossover' ? 'team_up' : s.kind;
  // Nobody returns, or is alone again, before their first film.
  const before = s.characters.length > 1 || !!lastFilmWith(ctx, play, w, s.characters);
  const ideas = [...follow, ...list(ctx.db, `titles.about.${kind}`).map(fill), `${names[0]} Returns`].map((t) => t.replace(/\b(The|A) (The|A) /g, '$1 ')).filter((t) => before || !/\b(returns?|again|rises|last|final)\b/i.test(t));
  if (!before) ideas.unshift(names[0]!);
  return [...new Set(ideas)].filter((t) => !used.has(plain(t)));
}

/** One line for the script reader's note. */
export function subjectLine(ctx: SimContext, play: PlaySave, s: Subject, seed: string): string {
  const names = s.characters.flatMap((id) => poolCharacter(ctx, play, id)?.name ?? []);
  const lines = list(ctx.db, `loglines.about.${s.characters.length > 1 && s.kind !== 'crossover' ? 'team_up' : s.kind}`);
  const all = names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  if (!lines.length) return `A film about ${all}.`;
  const at = [...seed].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % lines.length;
  return lines[at]!.replaceAll('{a}', names[0]!).replaceAll('{b}', names[1] ?? names[0]!).replaceAll('{names}', all);
}

/** Who plays what: the first leads, villains get the villain's part, everyone else the biggest part left. */
export function subjectParts(ctx: SimContext, play: PlaySave, script: Pick<Script, 'id' | 'genre' | 'scope' | 'world'>, characters: readonly string[]): PartPicks {
  const parts = scriptParts(ctx, script), picks: PartPicks = {};
  characters.forEach((id, i) => {
    const free = parts.filter((p) => !picks[p.id]);
    const villain = i > 0 && poolCharacter(ctx, play, id)?.archetype === 'villain';
    const part = (villain ? free.find((p) => p.character.villain) : free.find((p) => !p.character.villain)) ?? free[0];
    if (part) picks[part.id] = id;
  });
  return picks;
}
