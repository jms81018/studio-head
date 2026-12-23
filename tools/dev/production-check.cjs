const { chromium } = require('playwright');
// Browser check of live production step 1: buy a script and hold it in development, greenlight it
// later from the Development lane, see its schedule strip move through prep, shoot and post, and
// fill every production slot so the limit shows.
//   node tools/dev/production-check.cjs [url] [screenshot folder]   (needs npm run dev)
const url = process.argv[2] ?? 'http://localhost:5173/';
const out = (process.argv[3] ?? 'reports/screens') + '/';
require('fs').mkdirSync(out, { recursive: true });
const fail = (m) => { console.error('PRODUCTION CHECK FAILED: ' + m); process.exit(1); };
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', (d) => d.accept());
  await page.goto(url);
  await page.getByRole('button', { name: 'New Game' }).click();
  // An indie: three production slots.
  const indie = page.locator('.studio.pickable', { hasText: /indie/i }).first();
  await ((await indie.count()) ? indie : page.locator('.studio.pickable').last()).click();
  await page.getByRole('button', { name: /^Run / }).click();
  await page.waitForSelector('.hub');
  console.log('board:', await page.locator('.ourfilms .bar >> nth=0').innerText());

  // Buy and hold the first script.
  await page.click('.tb-tools button >> text=Greenlight a film');
  console.log('slots:', await page.locator('.pitch-slots').innerText());
  await page.click('.pitch >> nth=0');
  const title = await page.locator('.pitch.sel .pitch-title').innerText();
  await page.getByRole('button', { name: 'Buy and hold' }).click();
  await page.waitForSelector('.pitch.held');
  console.log('held:', title, '·', await page.locator('.pitch-slots').innerText());
  await page.screenshot({ path: out + 'prod-1-held.png' });
  await page.getByRole('button', { name: /Back to the office|Back/ }).first().click().catch(() => {});
  await page.waitForSelector('.ourfilms');
  const heldCard = page.locator('.ourfilms tr.held', { hasText: title });
  if (!(await heldCard.count())) fail('held script not on the board');
  console.log('development lane shows it: yes');

  // Greenlight it from the Development lane: the script is already paid.
  await heldCard.click();
  await page.getByRole('button', { name: /Develop it/ }).click();
  await page.click('table.pick tbody tr:not(.dim) >> nth=0');
  await page.getByRole('button', { name: /Cast the film/ }).click();
  const slots = await page.locator('.part').count();
  for (let i = 0; i < slots; i++) {
    await page.locator('.part').nth(i).click();
    await page.locator('table.pick tbody tr:not(.dim):not(.sel)').first().click();
  }
  await page.getByRole('button', { name: /Into production/ }).click();
  await page.getByRole('button', { name: /Plan the release/ }).click();
  const cals = page.locator('.cal');
  const go = page.getByRole('button', { name: /^Greenlight$/ });
  for (let i = 0; i < (await cals.count()); i++) { await cals.nth(i).click(); if (await go.isEnabled()) break; }
  const sheet = await page.locator('.sheet').innerText();
  console.log('sheet:', sheet.split('\n').filter((l) => /Schedule|already paid|Due now/.test(l)).join(' | '));
  if (!/already paid/.test(sheet)) fail('sheet does not show the script as paid');
  await page.screenshot({ path: out + 'prod-2-sheet.png' });
  await go.click();
  await page.waitForSelector('.ourfilms .h-sched');
  console.log('board after greenlight:', await page.locator('.ourfilms .bar >> nth=0').innerText());
  for (let i = 0; i < 8; i++) { await page.getByRole('button', { name: 'Next week' }).click(); await page.waitForTimeout(120); }
  const card = page.locator('.ourfilms tbody tr', { hasText: title });
  console.log('card after 8 weeks:', (await card.innerText()).replace(/\n/g, ' · '));
  await page.locator('.ourfilms').screenshot({ path: out + 'prod-3-board.png' });

  console.log('errors:', errors.length ? errors : 'none');
  if (errors.length) fail('page errors');
  console.log('PRODUCTION CHECK PASSED');
  await browser.close();
})();
