const { chromium } = require('playwright');
// Browser check of live production step 2 (shoot problems), with the switch turned on for this session
// through the dev-only ?set= override: greenlight films, sim until a problem needs a decision, choose a
// fix on the memo, and see the board and the in-tray update.
//   node tools/dev/incidents-check.cjs [url] [screenshot folder]   (needs npm run dev)
const url = (process.argv[2] ?? 'http://localhost:5173/') + '?set=production.incidents.enabled=true';
const out = (process.argv[3] ?? 'reports/screens') + '/';
require('fs').mkdirSync(out, { recursive: true });
const fail = (m) => { console.error('INCIDENTS CHECK FAILED: ' + m); process.exit(1); };
async function greenlightOne(page) {
  await page.click('.tb-tools button >> text=Greenlight a film');
  const pitches = page.locator('.pitch:not(.held)');
  if (!(await pitches.count())) return false;
  await pitches.first().click();
  const dev = page.getByRole('button', { name: /Buy the script|Develop it/ });
  if (await dev.isDisabled()) return false;
  await dev.click();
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
  if (!(await go.isEnabled())) return false;
  await go.click();
  await page.waitForSelector('.ourfilms');
  return true;
}
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', (d) => d.accept());
  await page.goto(url);
  await page.getByRole('button', { name: 'New Game' }).click();
  const major = page.locator('.studio.pickable', { hasText: /major/i }).first();
  await ((await major.count()) ? major : page.locator('.studio.pickable').first()).click();
  await page.getByRole('button', { name: /^Run / }).click();
  await page.waitForSelector('.hub');
  let made = 0;
  for (let i = 0; i < 3; i++) if (await greenlightOne(page)) made++;
  console.log('films greenlit:', made);
  // Week by week until a memo offers choices (most films have at least one overrun).
  let found = false;
  for (let w = 0; w < 40 && !found; w++) {
    await page.getByRole('button', { name: 'Next week' }).click();
    await page.waitForTimeout(80);
    const problem = page.locator('.item.todo:not(.agent)').first();
    if (await problem.count()) await problem.click();
    // The board's January memo also offers choices; strike one and wait for a shoot problem.
    const strike = page.locator('.h-choices .h-stamp', { hasText: /^Strike:/i });
    if (await strike.count()) { await strike.first().click(); continue; }
    found = (await page.locator('.h-memo:not(.agent) .h-choices').count()) > 0;
  }
  if (!found) fail('no problem surfaced in 40 weeks');
  const memo = page.locator('.h-memo:not(.agent)', { has: page.locator('.h-choices') }).first();
  console.log('memo:', (await memo.locator('.subj').innerText()), '·', (await memo.locator('p').first().innerText()).slice(0, 90));
  const buttons = memo.locator('.h-choices .h-stamp');
  const labels = await buttons.allInnerTexts();
  console.log('choices:', labels.join(' | '));
  if (!(await page.locator('.ourfilms .h-alert').count())) fail('board shows no decision badge');
  await page.locator('.h-tray').screenshot({ path: out + 'incident-1-memo.png' });
  await buttons.nth(labels.length > 1 ? 1 : 0).click();
  await page.waitForTimeout(150);
  const decided = await page.locator('.h-memo .h-decided', { hasText: /Decided/ }).first().innerText({ timeout: 3000 }).catch(() => '');
  console.log('after choosing:', decided);
  if (!/Decided/.test(decided)) fail('memo did not record the decision');
  await page.locator('.h-tray').screenshot({ path: out + 'incident-2-decided.png' });
  console.log('errors:', errors.length ? errors : 'none');
  if (errors.length) fail('page errors');
  console.log('INCIDENTS CHECK PASSED');
  await browser.close();
})();
