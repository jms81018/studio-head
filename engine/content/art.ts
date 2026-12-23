/**
 * Art packs: portraits kept apart from the people they show. Any pack may hold images/people/<key>.jpg (or .png, .webp), where the key is
 *  - the person's source id (ext.source, e.g. "q123"), the same in every pack that has them, or
 *  - their record id with ":" written "__", e.g. "base__actor.dana_whitlock".
 * The loader matches them by key once all packs are in, so one art pack serves every era pack, and rebuilding a
 * database never touches its pictures. Later packs win; the player's own pictures load last.
 * Pure: no file system.
 */
import { z } from 'zod';
import type { Actor, Director } from '../model/entities';
import { PACK_FORMAT_VERSION, PackManifest, type Database } from '../model/pack';

type Person = Actor | Director;

export const ART_IMAGE_RE = /^images\/people\/[a-z0-9_.-]+\.(png|jpe?g|webp)$/;
export const MY_PICTURES = 'my-pictures';

/** credits.json in an art pack: who made each picture and on what terms. `hidden` turns down another pack's picture. */
export const ArtCredit = z.object({
  name: z.string().optional(), author: z.string().optional(), license: z.string().optional(), licenseUrl: z.string().optional(),
  source: z.string().optional(), changes: z.string().optional(), hidden: z.boolean().optional(),
});
export type ArtCredit = z.infer<typeof ArtCredit>;
export const ArtCredits = z.record(z.string(), ArtCredit);
export type ArtCredits = z.infer<typeof ArtCredits>;

export const isArtPack = (m: { ext?: Record<string, unknown> } | undefined) => m?.ext?.art === true;

export function artManifest(id: string, name: string, description: string, mine = false): PackManifest {
  return PackManifest.parse({ id, name, version: '1.0.0', formatVersion: PACK_FORMAT_VERSION, author: mine ? 'me' : 'importer', description, ext: { art: true, ...(mine ? { mine: true } : {}) } });
}

/** The key a person's picture is saved under. */
export function artKey(p: Person): string {
  const s = p.ext?.source;
  return typeof s === 'string' && /^[a-z0-9_-]+$/i.test(s) ? s.toLowerCase() : p.id.toLowerCase().replace(':', '__');
}
const keysOf = (p: Person) => [p.id.toLowerCase().replace(':', '__'), artKey(p)];

const keyOfPath = (path: string) => path.slice(path.lastIndexOf('/') + 1, path.lastIndexOf('.')).toLowerCase();

/** Give everyone the picture an art pack has for them. One a data pack set itself stays, unless the player chose another. */
export function applyArt(db: Database, packs: readonly { dir: string; files: readonly string[]; credits: ArtCredits; mine?: boolean }[]): number {
  const art = new Map<string, { path?: string; credit?: ArtCredit | undefined; mine: boolean }>();
  for (const p of packs) {
    for (const [k, c] of Object.entries(p.credits)) if (c.hidden) art.set(k.toLowerCase(), { mine: !!p.mine });
    for (const f of p.files) if (ART_IMAGE_RE.test(f)) art.set(keyOfPath(f), { path: `${p.dir}/${f}`, credit: p.credits[keyOfPath(f)], mine: !!p.mine });
  }
  if (!art.size) return 0;
  let n = 0;
  for (const p of [...Object.values(db.actors), ...Object.values(db.directors)] as Person[]) {
    const a = keysOf(p).map((k) => art.get(k)).find((x) => x);
    if (!a || (p.portrait && !a.mine)) continue;
    if (!a.path) { delete p.portrait; continue; }
    p.portrait = a.path;
    if (a.credit) p.ext = { ...p.ext, photo: creditLine(a.credit) };
    n++;
  }
  return n;
}

/** "Photo: Ada Quill, CC BY-SA 4.0". */
export function creditLine(c: ArtCredit): string {
  return `Photo: ${[c.author, c.license].filter(Boolean).join(', ') || 'yours'}`;
}

/** Words of a name, without accents, dots or capitals. */
const words = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
const NOISE = new Set(['photo', 'portrait', 'headshot', 'image', 'img', 'pic', 'picture', 'copy', 'final', 'crop', 'cropped', 'actor', 'actress', 'director', 'the']);

export const fullName = (p: Person) => p.name.billing ?? `${p.name.first} ${p.name.last}`.trim();

export interface ArtMatch { file: string; key?: string; name?: string; why?: string }

/**
 * Who each dropped file shows, from its name: "Ada Quill.jpg", "quill_ada (2).png", "q123.webp" and "ada-quill-headshot-1987.jpg" all find Ada
 * Quill. Someone who acts and directs is one person. Nothing is guessed: a file that fits nobody, or two people, says so.
 */
export function matchArt(files: readonly string[], people: readonly Person[]): ArtMatch[] {
  const byKey = new Map<string, string>();
  const byName = new Map<string, Map<string, string>>();
  const id = (w: readonly string[]) => [...w].sort().join(' ');
  for (const p of people) {
    for (const k of keysOf(p)) byKey.set(k, artKey(p));
    for (const n of new Set([id(words(fullName(p))), id(words(`${p.name.first} ${p.name.last}`))])) byName.set(n, (byName.get(n) ?? new Map<string, string>()).set(artKey(p), fullName(p)));
  }
  const nameOf = new Map(people.map((p) => [artKey(p), fullName(p)]));
  const taken = new Map<string, string>();
  return files.map((path) => {
    const file = path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1);
    const stem = file.replace(/\.[^.]+$/, '');
    if (!/\.(png|jpe?g|webp)$/i.test(file)) return { file, why: 'not a PNG, JPEG or WebP picture' };
    let key = byKey.get(stem.toLowerCase());
    if (!key) {
      const w = words(stem);
      const tries = [w, w.filter((x) => !/^\d+$/.test(x)), w.filter((x) => !/^\d+$/.test(x) && !NOISE.has(x))];
      const hit = tries.map((t) => byName.get(id(t))).find((x) => x);
      if (!hit) return { file, why: 'nobody here has that name' };
      if (hit.size > 1) return { file, why: `${hit.size} people have that name` };
      key = [...hit.keys()][0]!;
    }
    if (taken.has(key)) return { file, name: nameOf.get(key)!, why: `another file already matched them (${taken.get(key)})` };
    taken.set(key, file);
    return { file, key, name: nameOf.get(key)! };
  });
}

/** The credits as text, to go with the pictures. */
export function creditsText(credits: ArtCredits): string {
  const rows = Object.entries(credits).filter(([, c]) => !c.hidden && c.license).sort(([, a], [, b]) => (a.name ?? '').localeCompare(b.name ?? ''));
  return ['Photo credits', '', ...rows.map(([k, c]) => [`${c.name ?? k}`, `  ${c.author ?? 'unknown author'}, ${c.license}${c.licenseUrl ? ` (${c.licenseUrl})` : ''}`, `  ${c.source ?? ''}${c.changes ? ` (${c.changes})` : ''}`].join('\n')), ''].join('\n');
}
