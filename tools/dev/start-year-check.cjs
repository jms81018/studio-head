const { chromium } = require('playwright');
// Browser check of a later start year: pick 2005, watch the world builder run, land in the hub,
// sim a few weeks, reload and continue. Needs the dev server running (npm run dev).
//   node tools/dev/start-year-check.cjs [url] [screenshot folder]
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
  await page.selectOption('select.year-pick', '2005');
  await page.locator('.studio.pickable').first().click();
  const t0 = Date.now();
  await page.getByRole('button', { name: /^Run / }).click();
  await page.waitForSelector('.building');
  await page.screenshot({ path: out + 'start-year-1-building.png' });
  await page.waitForSelector('.h-paper', { timeout: 120000 });
  console.log(`built and started in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  const date = await page.locator('body').innerText();
  console.log('mentions 2005:', /2005/.test(date));
  await page.screenshot({ path: out + 'start-year-2-hub.png', fullPage: true });
  await page.reload();
  await page.getByRole('button', { name: /^Continue$/ }).click();
  await page.waitForSelector('.h-paper');
  console.log('continued after reload:', /2005/.test(await page.locator('body').innerText()));
  console.log(errors.length ? errors.join('\n') : 'no errors');
  await browser.close();
})();
