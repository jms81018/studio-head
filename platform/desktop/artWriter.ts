import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { ArtCredits, ART_IMAGE_RE, artManifest, creditsText, isArtPack, MY_PICTURES, type ArtCredit } from '../../engine/content/art';
import type { PackManifest } from '../../engine';
import { insideRoot } from './modsSource';

export const MAX_ART_BYTES = 5 * 1024 * 1024;

/**
 * Adds pictures to an art pack in the mods folder. Like the editor's writer it is narrow: only into a new folder or one marked as an art
 * pack, only pictures of people, posters and logos, and their credits. A `null` credit forgets the entry. A new picture replaces the person's old one.
 */
export async function writeArt(modsRoot: string, dir: string, manifest: PackManifest, images: Record<string, Uint8Array>, credits: Record<string, ArtCredit | null>, remove: readonly string[] = []): Promise<void> {
  if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(dir)) throw new Error(`"${dir}" is not a usable mod folder name`);
  for (const [p, bytes] of Object.entries(images)) {
    if (!ART_IMAGE_RE.test(p)) throw new Error(`pictures must be PNG, JPEG or WebP under images/people/, images/posters/ or images/logos/: ${p}`);
    if (bytes.byteLength > MAX_ART_BYTES) throw new Error(`${p} is larger than 5 MB`);
  }
  if (!isArtPack(manifest)) throw new Error('pack.json must mark the pack as an art pack');
  const folder = insideRoot(modsRoot, dir);
  const json = async (f: string): Promise<unknown> => { try { return JSON.parse(await readFile(insideRoot(folder, f), 'utf8')); } catch { return undefined; } };
  const existing = await readdir(folder).catch(() => [] as string[]);
  if (existing.length && !isArtPack((await json('pack.json')) as { ext?: Record<string, unknown> } | undefined)) throw new Error(`Mods/${dir} holds a mod that isn't an art pack`);
  const put = async (rel: string, data: string | Uint8Array) => {
    const full = insideRoot(folder, rel);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(`${full}.tmp`, data);
    await rename(`${full}.tmp`, full);
  };
  const key = (f: string) => f.slice(f.lastIndexOf('/') + 1, f.lastIndexOf('.'));
  const gone = new Set(remove);
  const kinds = ['people', 'posters', 'logos'] as const;
  const old = (await Promise.all(kinds.map(async (k) => (await readdir(insideRoot(folder, `images/${k}`)).catch(() => [] as string[])).map((f) => `images/${k}/${f}`)))).flat();
  const fresh = new Set(Object.keys(images).map((p) => p.slice(0, p.lastIndexOf('.'))));
  for (const [p, bytes] of Object.entries(images)) await put(p, bytes);
  // A new picture replaces the old one of the same thing, whatever its type.
  for (const f of old) if (!images[f] && (fresh.has(f.slice(0, f.lastIndexOf('.'))) || gone.has(key(f)))) await rm(insideRoot(folder, f), { force: true });
  const have = ArtCredits.safeParse(await json('credits.json'));
  const next: ArtCredits = have.success ? have.data : {};
  for (const [k, c] of Object.entries(credits)) if (c) next[k] = c; else delete next[k];
  await put('credits.json', `${JSON.stringify(next, null, 1)}\n`);
  await put('CREDITS.txt', creditsText(next));
  if (!existing.includes('pack.json')) await put('pack.json', `${JSON.stringify(manifest, null, 2)}\n`);
}

export const myPictures = () => artManifest('my_pictures', 'My pictures', 'Portraits you added in the game.', true);

export const writeMyPictures = (modsRoot: string, images: Record<string, Uint8Array>, credits: Record<string, ArtCredit | null>, remove: readonly string[] = []) =>
  writeArt(modsRoot, MY_PICTURES, myPictures(), images, credits, remove);
