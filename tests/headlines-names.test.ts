import { describe, expect, it } from 'vitest';
import { Rng, freshHeadline, loadPacks } from '../engine';
import { fsPackSource } from '../platform/node/fsPackSource';

describe('headlines without a name to print', () => {
  it('skip every template that needs the missing name, and there is always another one', async () => {
    const { db } = await loadPacks(fsPackSource('packs'));
    const cases: [string, string[]][] = [
      ...['number_one', 'number_one_new', 'big_opening', 'legs', 'milestone', 'bomb', 'record_opening', 'record_domestic', 'history_week', 'history_week_record'].map((k): [string, string[]] => [k, ['star']]),
      ['rival_cast', ['director']], ['rival_cast_star', ['director']],
    ];
    for (const [key, missing] of cases) {
      const list = db!.lists[`headlines.${key}`]!;
      const vars: Record<string, string> = {};
      for (const t of list) for (const m of t.matchAll(/\{(\w+)\}/g)) vars[m[1]!] = `<${m[1]}>`;
      for (const m of missing) vars[m] = '';
      expect(list.some((t) => missing.every((m) => !t.includes(`{${m}}`))), key).toBe(true);
      for (let i = 0; i < 40; i++) {
        const text = freshHeadline(db!, new Rng(`${key}${i}`), key, vars, new Set());
        const t = list.find((x) => x.replace(/\{(\w+)\}/g, (_, v: string) => vars[v]!) === text)!;
        for (const m of missing) expect(t, key).not.toContain(`{${m}}`);
      }
    }
  });
});
