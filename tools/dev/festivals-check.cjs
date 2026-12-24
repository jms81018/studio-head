const { chromium } = require('playwright');
// Festivals in a browser: greenlight, book a late date, enter a festival, play until it is held and look at the campaign page.
//   node tools/dev/festivals-check.cjs [url] [screenshot folder]
const url = (process.argv[2] ?? 'http://localhost:5173/') + '?set=patterns.enabled=true&set=festivals.enabled=true&set=festivals.prestige=500';
const out = (process.argv[3] ?? 'reports/screens') + '/';
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', (d) => d.accept());
  const btn = (name) => page.getByRole('button', { name });
  await page.goto(url);
  await btn('New Game').click();
  await page.locator('.studio.pickable').first().click();
  await btn(/^Run /).click();
  await page.waitForSelector('.hub');
  await page.click('.tb-tools button >> text=Greenlight a film'); await page.click('.pitch >> nth=0'); await btn(/Buy the script/).click();
  await page.click('table.pick tbody tr:not(.dim) >> nth=0'); await btn(/Cast the film/).click();
  const slots = await page.locator('.part').count();
  for (let i = 0; i < slots; i++) { await page.locator('.part').nth(i).click(); await page.locator('table.pick tbody tr:not(.dim):not(.sel)').first().click(); }
  await btn(/Into production/).click(); await btn(/Plan the release/).click();
  const cals = page.locator('.cal');
  for (let i = 0; i < await cals.count(); i++) { await cals.nth(i).click(); if (await btn(/^Greenlight$/).isEnabled()) break; }
  await btn(/^Greenlight$/).click();
  await page.waitForSelector('.hub');
  const mine = () => page.locator('.ourfilms tr.film', { has: page.locator('.h-sched') }).first();
  await mine().click();
  // The booked date may be too soon for it: move it later in the same change, as a player would.
  const date = page.getByLabel('Release date'), opts = await date.locator('option').evaluateAll((o) => o.map((x) => x.value));
  await date.selectOption(opts[Math.min(opts.length - 1, opts.length - 1)]);
  await page.getByLabel(/^Enter the/).and(page.locator(':enabled')).last().check();
  await btn('Confirm changes').click();
  if (!(await page.getByText(/^Entered in the/).count())) errors.push('the entry was not kept');
  await page.screenshot({ path: out + 'festivals-1-entered.png', fullPage: true });
  await btn('Back to the office').click();
  let stopped = false;
  for (let i = 0; i < 110 && !stopped; i++) {
    if (await page.locator('.ev').count()) await btn('Back to the office').click().catch(() => {});
    if (!stopped && await mine().count()) {
      await mine().click(); await page.waitForSelector('.hype');
      if (await page.getByText(/^It premiered at|passed on it/).count()) {
        await page.screenshot({ path: out + 'festivals-2-premiere.png', fullPage: true });
        stopped = true;
      }
      await btn('Back to the office').click();
    }
    await btn(/^Next week/).first().click().catch(() => {});
    await page.waitForTimeout(150);
  }
  if (!stopped) errors.push('the festival never came');
  await page.screenshot({ path: out + 'festivals-3-end.png' });
  await browser.close();
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
  console.log('Festivals: entered one, it was held, no errors.');
})().catch((e) => { console.error(e); process.exit(1); });
