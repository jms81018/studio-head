/**
 * Check packs for errors and show the load order and mod conflicts.
 *   npm run validate-pack                 # all packs in ./packs
 *   npm run validate-pack -- path/to/packs
 *   npm run validate-pack -- packs path/to/my-mods   # check mods against the base pack
 *   npm run validate-pack -- --only base,my-mod
 *   npm run validate-pack -- packs path/to/Mods --universe my_world   # a replacement universe
 * Exits with code 1 if any error was found.
 */
import { resolve } from 'node:path';
import { combinePackSources, loadPacks, COLLECTION_NAMES } from '../engine';
import { fsPackSource } from '../platform/node/fsPackSource';

const args = process.argv.slice(2);
const onlyIdx = args.indexOf('--only');
const only = onlyIdx >= 0 ? args[onlyIdx + 1]?.split(',') : undefined;
const uniIdx = args.indexOf('--universe');
const universe = uniIdx >= 0 ? args[uniIdx + 1] : undefined;
const rootArgs = args.filter((a, i) => !a.startsWith('--') && (onlyIdx < 0 || i !== onlyIdx + 1) && (uniIdx < 0 || i !== uniIdx + 1));
const roots = (rootArgs.length ? rootArgs : ['packs']).map((r) => resolve(r));

const res = await loadPacks(combinePackSources(...roots.map(fsPackSource)), { enabled: only, universe });

console.log(`\nPacks in ${roots.join(' + ')}\n`);
for (const p of [...res.packs].sort((a, b) => (a.order < 0 ? 999 : a.order) - (b.order < 0 ? 999 : b.order))) {
  const counts = COLLECTION_NAMES.filter((c) => p.recordCounts[c]).map((c) => `${p.recordCounts[c]} ${c}`).join(', ');
  const status = p.status === 'loaded' ? `#${p.order + 1}` : `SKIPPED (${p.skipReason})`;
  console.log(`  ${status.padEnd(5)} ${p.manifest.id}@${p.manifest.version}  "${p.manifest.name}"`);
  console.log(`        ${counts || 'no records'}${p.patchCount ? `, ${p.patchCount} patches` : ''}${p.imageFiles.length ? `, ${p.imageFiles.length} images` : ''}`);
}

const totals = COLLECTION_NAMES.map((c) => `${Object.keys(res.db[c]).length} ${c}`).join(', ');
console.log(`\nMerged database: ${totals}`);

if (res.conflicts.length) {
  console.log(`\nMod changes and conflicts (${res.conflicts.filter((c) => c.contested).length} contested):`);
  for (const c of res.conflicts) console.log(`  ${c.contested ? '⚠ CONFLICT' : '· override'}  ${c.message}`);
}

const order = { error: 0, warning: 1, info: 2 } as const;
const shown = res.issues.filter((i) => i.severity !== 'info').sort((a, b) => order[a.severity] - order[b.severity]);
if (shown.length) {
  console.log(`\nIssues:`);
  for (const i of shown) {
    const where = [i.pack, i.file, i.path].filter(Boolean).join(' › ');
    console.log(`  ${i.severity.toUpperCase().padEnd(7)} ${where}: ${i.message}`);
  }
}
const errors = res.issues.filter((i) => i.severity === 'error').length;
const warnings = res.issues.filter((i) => i.severity === 'warning').length;
console.log(`\n${errors} errors, ${warnings} warnings\n`);
process.exit(errors ? 1 : 0);
