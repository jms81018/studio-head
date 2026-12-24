import { z } from 'zod';
import { AwardBody } from '../../engine';

/** Importer/awards.json: award bodies in the pack format (docs/content-packs.md), written by you. Past winners are never invented for them. */
export function readAwards(text: string): z.infer<typeof AwardBody>[] {
  const list = z.array(AwardBody).safeParse(JSON.parse(text.replace(/^\uFEFF/, '')));
  if (!list.success) throw new Error(`awards.json has a mistake: ${list.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  return list.data.map((a) => ({ ...a, past: false }));
}
