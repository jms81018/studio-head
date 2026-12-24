const { chromium } = require('playwright');
// Co-financing in a browser: share a film with another studio, then buy into a rival's.
//   node tools/dev/cofinance-check.cjs [url] [screenshot folder]
const url = (process.argv[2] ?? 'http://localhost:5173/') + '?set=cofinance.enabled=true&set=cofinance.sell.interest=1&set=cofinance.sell.refuseBelow=-9';
const out = (process.argv[3] ?? 'reports/screens') + '/';
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 1 });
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
  await btn(/Into production/).click();
  await btn(/Plan the release/).click();
  const cals = page.locator('.cal');
  for (let i = 0; i < await cals.count(); i++) { await cals.nth(i).click(); if (await btn(/^Greenlight$/).isEnabled()) break; }
  if (!(await page.locator('input[name="partner"]').nth(1).count())) errors.push('nobody offered to share the film');
  else {
    await page.locator('input[name="partner"]').nth(1).check();
    await page.locator('input[type="range"]').first().press('ArrowRight'); await page.waitForTimeout(200);
    if (await page.getByText(/terms have changed/).count()) errors.push('the terms went stale when the plan changed');
    if (!(await page.locator('td', { hasText: /^Partner$/ }).count())) errors.push('the partner is not on the sheet');
  }
  await page.screenshot({ path: out + 'cofinance-1-partner.png' });
  await btn(/^Greenlight$/).click();
  await page.waitForSelector('.hub');

  await btn('Industry').first().click(); await page.getByRole('tab', { name: 'Shares in films' }).click();
  for (let i = 0; i < 12 && !(await btn('Buy in').count()); i++) {
    await btn(/^Next week/).first().click(); await page.waitForTimeout(150);
    await btn('Industry').first().click(); await page.getByRole('tab', { name: 'Shares in films' }).click();
  }
  await btn('Buy in').first().click();
  if (!(await page.getByText('Not open yet').count())) errors.push('the share was not kept');
  await page.screenshot({ path: out + 'cofinance-2-shares.png' });
  await browser.close();
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
  console.log('Co-financing: a film shared and a share bought, no errors.');
})().catch((e) => { console.error(e); process.exit(1); });
