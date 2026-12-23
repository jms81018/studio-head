/** Turning any picture into a portrait: a 4:5 JPEG, 480 × 600. */
export const PORTRAIT_W = 480;
export const PORTRAIT_H = 600;

/** What part of the picture to keep: zoom 1 = as much as fits; x and y from 0 (left, top) to 1. */
export interface Crop { zoom: number; x: number; y: number }

/** Faces sit near the top of most photos, so a tall picture is cut from the bottom and a wide one evenly from the sides. */
export const DEFAULT_CROP: Crop = { zoom: 1, x: 0.5, y: 0.1 };

export function cropBox(w: number, h: number, c: Crop) {
  const scale = Math.min(w / PORTRAIT_W, h / PORTRAIT_H) / Math.max(1, c.zoom);
  const sw = PORTRAIT_W * scale;
  const sh = PORTRAIT_H * scale;
  return { sx: (w - sw) * c.x, sy: (h - sh) * c.y, sw, sh };
}

export function draw(canvas: HTMLCanvasElement, img: ImageBitmap, c: Crop) {
  canvas.width = PORTRAIT_W;
  canvas.height = PORTRAIT_H;
  const g = canvas.getContext('2d')!;
  const b = cropBox(img.width, img.height, c);
  g.imageSmoothingQuality = 'high';
  g.fillStyle = '#fff';
  g.fillRect(0, 0, PORTRAIT_W, PORTRAIT_H);
  g.drawImage(img, b.sx, b.sy, b.sw, b.sh, 0, 0, PORTRAIT_W, PORTRAIT_H);
}

export async function toPortrait(img: ImageBitmap, c: Crop = DEFAULT_CROP): Promise<Uint8Array> {
  const canvas = document.createElement('canvas');
  draw(canvas, img, c);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.88));
  if (!blob) throw new Error('the picture could not be saved');
  return new Uint8Array(await blob.arrayBuffer());
}
