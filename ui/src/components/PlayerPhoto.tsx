import type { Actor, Director, Executive } from '../../../engine';
import { Photo } from '../design/art';
import { toPortrait } from '../platform/pictures';

/** Somebody's picture: one the player chose, the pack's own, a drawn face, or initials. */
export function AnyPhoto({ name, src, person, year = 1985 }: { name: string; src?: string | undefined; person?: Actor | Director | Executive | undefined; year?: number }) {
  if (src) return <img className="photo" src={src} alt={name} />;
  if (person) return <Photo person={person} year={year} />;
  return <span className="photo none" role="img" aria-label={name}>{name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('')}</span>;
}

/** Ask for a picture and crop it like every other portrait. Undefined if nothing was chosen. */
export function pickPhoto(): Promise<string | undefined> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/png,image/jpeg,image/webp';
    input.oncancel = () => resolve(undefined);
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return resolve(undefined);
      try {
        const bytes = await toPortrait(await createImageBitmap(f));
        const url = `data:image/jpeg;base64,${btoa(bytes.reduce((s, b) => s + String.fromCharCode(b), ''))}`;
        if (url.length > 400_000) throw new Error('too big');
        resolve(url);
      } catch { reject(new Error("That isn't a picture this game can read. Use PNG, JPEG or WebP.")); }
    };
    input.click();
  });
}
