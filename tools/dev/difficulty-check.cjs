const { chromium } = require('playwright');
// Browser check of step 8a: pick Hard with job security in New Game, start, see Options name it.
//   node tools/dev/difficulty-check.cjs [url] [screenshot folder]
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
  await page.locator('.ng-diff button', { hasText: 'Hard' }).click();
  await page.locator('.ng-diff summary').click();
  await page.locator('.ng-diff label', { hasText: 'Job security' }).locator('input').check();
  await page.locator('.ng-diff').scrollIntoViewIfNeeded(); await page.screenshot({ path: out + 'difficulty-1-newgame.png', fullPage: true });
  await page.getByRole('button', { name: /^Run / }).click();
  await page.waitForSelector('.ourfilms');
  await page.getByRole('button', { name: 'Next week' }).click();
  await page.getByRole('button', { name: 'Menu' }).first().click();
  await page.getByRole('button', { name: 'Options' }).click();
  const label = await page.locator('.opt-row', { hasText: 'Difficulty' }).innerText();
  await page.screenshot({ path: out + 'difficulty-2-options.png' });
  console.log('options:', label.replace(/\s+/g, ' '));
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
  process.exit(errors.length || !/Hard/.test(label) || !/job security/.test(label) ? 1 : 0);
})();
