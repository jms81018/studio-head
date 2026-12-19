/** Layered procedural portraits. See portrait.js. */
export interface PortraitPerson {
  id?: string;
  name?: string;
  gender?: string;
  birthYear?: number;
  /** Pinned parts (style, beard, hair, skin, mouth, glasses...); the seed picks the rest. */
  look?: Record<string, unknown>;
}
export interface PortraitOptions {
  year?: number;
  era?: number;
  backdrop?: boolean;
  treatment?: boolean;
  only?: string[];
}
export function svg(person: PortraitPerson, opts?: PortraitOptions): string;
export function parts(person: PortraitPerson): Record<string, unknown>;
export const ORDER: string[];
export function rng(seed: string): () => number;
export function hash(s: string): number;
export function mix(a: string, b: string, t: number): string;
