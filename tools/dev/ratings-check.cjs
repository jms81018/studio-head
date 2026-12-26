const { chromium } = require('playwright');
// Step 8b in a browser: the content panel at greenlight shows the usual rating, raising content to R
// shows its effects, the greenlight sheet and the results screen carry the rating.
//   node tools/dev/ratings-check.cjs [url] [screenshot folder]
const url = process.argv[2] ?? 'http://localhost:5173/';
const out = (process.argv[3] ?? 'reports/screens') + '/';
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', (d) => d.accept());
  await page.goto(url);
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.locator('.studio.pickable').first().click();
  await page.getByRole('button', { name: /^Run / }).click();
  await page.waitForSelector('.hub');

  // Greenlight a film from the slate board.
  await page.click('.tb-tools button >> text=Greenlight a film');
  await page.click('.pitch >> nth=0');
  await page.getByRole('button', { name: /Buy the script/ }).click();
  await page.click('table.pick tbody tr:not(.dim) >> nth=0');
  await page.getByRole('button', { name: /Cast the film/ }).click();
  const slots = await page.locator('.part').count();
  for (let i = 0; i < slots; i++) {
    await page.locator('.part').nth(i).click();
    await page.locator('table.pick tbody tr:not(.dim):not(.sel)').first().click();
  }
  await page.getByRole('button', { name: /Into production/ }).click();
  const badge = page.locator('.rating-badge');
  const usual = (await badge.innerText()).trim();
  const raise = async (row, name) => page.locator('.content-panel tr', { hasText: row }).getByRole('button', { name, exact: true }).click();
  await raise('violence', 'graphic violence');
  await raise('language', 'strong language');
  const rated = (await badge.innerText()).trim();
  const fx = await page.locator('.rating-fx').innerText();
  await page.locator('.content-panel').last().screenshot({ path: out + 'rating-1-panel.png' });
  await page.getByRole('button', { name: /Plan the release/ }).click();
  const cals = page.locator('.cal');
  const n = await cals.count();
  const go = page.getByRole('button', { name: /^Greenlight$/ });
  for (let i = 0; i < n; i++) { await cals.nth(i).click(); if (await go.isEnabled()) break; }
  const sheet = await page.locator('.sheet').innerText();
  await go.click();
  await page.waitForSelector('.hub');
  for (let i = 0; i < 30 && !(await page.getByRole('button', { name: 'Open the books' }).count()); i++) {
    if (await page.locator('.ev').count()) { await page.click('.ev'); await page.waitForTimeout(200); await page.getByRole('button', { name: 'Back to the office' }).click().catch(() => {}); }
    await page.getByRole('button', { name: /Sim until/ }).click().catch(() => {});
    await page.waitForTimeout(150);
  }
  let results = '';
  if (await page.locator('.item.results').count()) await page.locator('.item.results').first().click();
  if (await page.getByRole('button', { name: 'Open the books' }).count()) {
    await page.getByRole('button', { name: 'Open the books' }).first().click();
    await page.waitForTimeout(1400);
    results = await page.locator('body').innerText();
    await page.screenshot({ path: out + 'rating-2-results.png', fullPage: true });
  } else errors.push('books never closed');
  console.log('usual:', usual, '| after raising:', rated, '| effects:', fx.replace(/\n/g, ' / '));
  console.log('sheet has rating R:', /Rating\s+R\b/.test(sheet), '| results say rated R:', results.includes('rated R'));
  if (rated !== 'R' || !/Rating\s+R\b/.test(sheet) || !results.includes('rated R')) errors.push('rating not carried through');
  console.log('errors:', errors.length ? errors : 'none');
  if (errors.length) process.exitCode = 1;
  await browser.close();
})();
