const { chromium } = require('playwright');
// Browser check of the database editor: edit a base actor, see the "changed" marker, reset one
// field to base, save as a mod (kept in the browser's storage), reload, and find the edits; add a
// new actor; the mod shows on the Mods screen and its change reaches the in-game database.
//   node tools/dev/editor-check.cjs [url] [screenshot folder]   (needs npm run dev)
const url = process.argv[2] ?? 'http://localhost:5173/';
const out = (process.argv[3] ?? 'reports/screens') + '/';
require('fs').mkdirSync(out, { recursive: true });
const fail = (m) => { console.error('EDITOR CHECK FAILED: ' + m); process.exit(1); };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', (d) => d.accept());
  /** Answer the game's own text dialog (window.prompt isn't used: the desktop build lacks it). */
  const answer = async (text) => { await page.fill('.ask input', text); await page.click('.ask button[type=submit]'); };

  await page.goto(url);
  await page.waitForSelector('.main-menu');
  await page.click('.mm-btn >> text=Database editor');
  await page.waitForSelector('.editor .ed-list');
  await page.fill('.ed-list input[type=search]', 'Cole');
  await page.click('.ed-list li button >> text=Cole Brannigan');
  await page.waitForSelector('.ed-form-head');
  const field = (label) => page.locator('.ed-field', { has: page.locator(`.ed-label:text-is("${label}")`) }).or(page.locator('.ed-field', { has: page.locator('.ed-label', { hasText: new RegExp('^' + label) }) })).first();
  const charisma = field('charisma').locator('input');
  const before = await charisma.inputValue();
  await charisma.fill('97');
  await field('bio').locator('textarea').fill('Edited in the browser check.');
  const marks = await page.locator('.ed-dot').count();
  console.log('charisma', before, '→ 97; changed markers:', marks);
  if (marks !== 2) fail('expected 2 changed markers');
  await page.screenshot({ path: out + 'editor-1-changed.png' });
  // Reset charisma to base, then change it again.
  await field('charisma').locator('.ed-reset').click();
  if ((await charisma.inputValue()) !== before) fail('reset did not restore charisma');
  if ((await page.locator('.ed-dot').count()) !== 1) fail('marker stayed after reset');
  console.log('reset to base restored', before);
  await charisma.fill('97');
  // Hidden stats stay folded until asked.
  if (await page.locator('.hidden-stats input').count()) fail('hidden stats shown without asking');
  await page.click('text=Show hidden values');
  console.log('hidden inputs after asking:', await page.locator('.hidden-stats input').count());
  // A bad value blocks saving.
  await charisma.fill('140');
  if (!(await page.locator('button:has-text("Save mod")').isDisabled())) fail('save allowed with an invalid value');
  console.log('invalid value blocks save:', (await page.locator('.ed-field.bad .ed-err').first().innerText()));
  await charisma.fill('97');
  // A new actor.
  await page.click('.ed-list-actions >> text=New');
  await answer('Juniper Okafor');
  await page.waitForSelector('.ed-badge');
  await field('draw').locator('input').fill('12');
  // Save: the first save asks for a name.
  await page.click('button:has-text("Save mod")');
  await page.screenshot({ path: out + 'editor-2-name.png' });
  await answer('Check Edits');
  await page.waitForSelector('.ed-note');
  console.log('note:', await page.locator('.ed-note').innerText());
  await page.screenshot({ path: out + 'editor-3-saved.png' });

  // Reload the whole page: the mod loads from the browser's storage.
  await page.reload();
  await page.waitForSelector('.main-menu');
  await page.click('.mm-btn >> text=Database editor');
  await page.waitForSelector('.editor .ed-list');
  const picked = await page.locator('.ed-bar select option:checked').innerText();
  console.log('editing after reload:', picked);
  if (!/Check Edits/.test(picked)) fail('saved mod not selected after reload');
  await page.fill('.ed-list input[type=search]', 'Cole');
  await page.click('.ed-list li button >> text=Cole Brannigan');
  if ((await charisma.inputValue()) !== '97') fail('edit not kept after reload');
  console.log('Cole charisma after reload:', await charisma.inputValue(), '· markers:', await page.locator('.ed-dot').count());
  await page.fill('.ed-list input[type=search]', 'Juniper');
  const newRow = await page.locator('.ed-list li button').first().innerText();
  console.log('new actor row:', newRow.replace(/\n/g, ' '));
  if (!/Juniper Okafor/.test(newRow)) fail('new actor missing');
  const dl = page.waitForEvent('download');
  await page.click('text=Download as zip');
  const file = await dl;
  const zipPath = out + 'check-edits.zip';
  await file.saveAs(zipPath);
  console.log('zip:', file.suggestedFilename(), require('fs').statSync(zipPath).size, 'bytes');
  await page.click('text=Back to the menu');

  // The Mods screen lists it, and a new game's database has the change.
  await page.click('.mm-btn >> text=Mods');
  const mods = await page.locator('.panel').first().innerText();
  console.log('mods screen lists it:', /Check Edits/.test(mods));
  if (!/Check Edits/.test(mods)) fail('mod not on the Mods screen');
  await page.click('text=Back to the menu');
  await page.click('.mm-btn >> text=New Game');
  await page.locator('.studio.pickable').nth(2).click();
  await page.getByRole('button', { name: /^Run / }).click();
  await page.waitForSelector('.h-paper');
  await page.click('.sidebar >> text=Database');
  await page.waitForSelector('.dbwrap');
  const hasJuniper = await page.locator('text=Juniper Okafor').count();
  console.log('in-game database shows the new actor:', hasJuniper > 0);
  if (!hasJuniper) fail('new actor not in the game');

  console.log('errors:', errors.length ? errors : 'none');
  if (errors.length) fail('page errors');
  console.log('EDITOR CHECK PASSED');
  await browser.close();
})();
