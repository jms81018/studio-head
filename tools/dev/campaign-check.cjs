const { chromium } = require('playwright');
// Step 8c in a browser: greenlight with an early trailer, open the campaign desk, change the spend, the date
// and the tour, confirm, then sim to the opening and check that the trailer and the tour happened.
//   node tools/dev/campaign-check.cjs [url] [screenshot folder]
const url = process.argv[2] ?? 'http://localhost:5173/';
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
  await btn(/Into production/).click(); await btn(/Plan the release/).click();
  const cals = page.locator('.cal');
  for (let i = 0; i < await cals.count(); i++) { await cals.nth(i).click(); if (await btn(/^Greenlight$/).isEnabled()) break; }
  await page.locator('label', { hasText: 'Early' }).locator('input').check();
  await btn(/^Greenlight$/).click();
  await page.waitForSelector('.hub');

  const card = page.locator('.ourfilms tr.film', { has: page.locator('.h-sched') }).first();
  const note = `hype ${await card.locator('td').nth(5).innerText()}`;
  await card.click();
  await page.waitForSelector('.hype');
  if (!(await page.locator('label', { hasText: 'Early' }).locator('input').isChecked())) errors.push('the early trailer was not kept');
  await page.locator('section', { hasText: 'Press tour' }).locator('table.tour input:enabled').first().check();
  await page.getByLabel('Campaign spend').press('ArrowRight');
  const date = page.getByLabel('Release date');
  const opts = await date.locator('option').evaluateAll((o) => o.map((x) => x.value));
  const cur = await date.inputValue();
  await date.selectOption(opts[opts.indexOf(cur) + 1]);
  await page.screenshot({ path: out + 'campaign-1-desk.png', fullPage: true });
  await btn('Confirm changes').click();
  if (await date.inputValue() === cur) errors.push('the date did not move');
  if (!(await btn('Confirm changes').isDisabled())) errors.push('changes still pending after confirming');
  await btn('Back to the office').click();

  let mid = '';
  for (let i = 0; i < 90 && !(await btn('Open the books').count()); i++) {
    if (await page.locator('.ev').count()) { await btn('Back to the office').click().catch(() => {}); }
    // The film's desk each week from week 6 until it opens; the last look has the trailer and the tour on it.
    const live = page.locator('.ourfilms tr.film', { has: page.locator('.h-sched') });
    if (i >= 6 && await live.count()) {
      await live.first().click(); await page.waitForSelector('.hype');
      mid = await page.locator('.h-greenlight').innerText();
      await page.screenshot({ path: out + 'campaign-2-week.png', fullPage: true });
      await btn('Back to the office').click();
    }
    await btn(/Next week/).click().catch(() => {});
    await page.waitForTimeout(40);
  }
  if (!/trailer (played|met)/.test(mid)) errors.push('no trailer reaction on the desk');
  if (!/(couch|tour|interviewer|ending|secret)/.test(mid)) errors.push('no tour outcome on the desk');
  if (await page.locator('.item.results').count()) await page.locator('.item.results').first().click();
  if (!(await btn('Open the books').count())) errors.push('books never closed');
  console.log(`card: ${note}; desk lines: ${(mid.match(/moves the opening/g) ?? []).length}`);
  console.log(`errors: ${errors.length ? errors.join(' | ') : 'none'}`);
  if (errors.length) process.exitCode = 1;
  await browser.close();
})();
