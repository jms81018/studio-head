const { chromium } = require('playwright');
// Browser check of contracts: talks, a signed deal, a held date and the Deals page. Contracts are off by default, so the check switches them on for itself.
// Needs the dev server (npm run dev).   node tools/dev/deals-check.cjs [url] [screenshot folder]
const url = process.argv[2] ?? 'http://localhost:5173/';
const out = (process.argv[3] ?? 'reports/screens') + '/';
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = [];
  const must = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) errors.push(what); };
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.route('**/config/balance.json*', async (route) => {
    const r = await route.fetch();
    const body = (await r.text()).replace(/(Deals for several films[\s\S]{0,700}?\\?"?enabled\\?"?:\s*)(false|!1)/, '$1true');
    await route.fulfill({ response: r, body });
  });
  await page.goto(url);
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.locator('.studio.pickable').first().click();
  await page.getByRole('button', { name: /^Run / }).click();
  await page.waitForSelector('.hub', { timeout: 120000 });
  await page.getByRole('button', { name: 'Talent', exact: true }).click();
  await page.locator('table.talent tbody tr').nth(20).locator('button.namelink, .namelink').first().click();
  const box = page.locator('.dealbox');
  await box.getByRole('button', { name: 'Offer several films' }).click();
  const fee = box.locator('label', { hasText: 'First film' }).locator('input');
  const start = Number(await fee.inputValue());
  await fee.fill(String(Math.round(start * 0.8)));
  await box.getByRole('button', { name: 'Make the offer' }).click();
  must(/Not at that price/.test(await box.innerText()), 'a low offer is turned down, with what would do');
  await page.screenshot({ path: out + 'deals-1-talks.png' });
  await box.getByRole('button', { name: /^Use / }).click();
  await box.getByRole('button', { name: 'Make the offer' }).click();
  must(/signs for 3 films/.test(await box.innerText()), 'the asking price signs');
  await box.getByRole('button', { name: 'Hold', exact: true }).click();
  must(/Holding from/.test(await box.innerText()), 'a start date is held');
  await page.screenshot({ path: out + 'deals-2-signed.png' });
  await page.getByRole('button', { name: 'Talent', exact: true }).click();
  await page.getByRole('button', { name: /^Deals/ }).click();
  must(await page.locator('.h-page tbody tr').count() === 1, 'the Deals page lists it');
  await page.screenshot({ path: out + 'deals-3-page.png' });
  console.log(errors.length ? errors.join('\n') : 'no errors');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
