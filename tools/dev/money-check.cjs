const { chromium } = require('playwright');
// Finances and Board in a browser: a new game, a goal struck on the Board page, three years played, then every tab.
//   node tools/dev/money-check.cjs [url] [screenshot folder]
const url = process.argv[2] ?? 'http://localhost:5173/';
const out = (process.argv[3] ?? 'reports/screens') + '/';
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', (d) => d.accept());
  const btn = (name) => page.getByRole('button', { name });
  const must = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) errors.push(what); };
  const title = () => page.locator('.h-sheet h1').first().textContent();
  const fits = async (what) => must(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, `${what} fits`);
  await page.goto(url);
  await btn('New Game').click();
  await page.locator('.studio.pickable').first().click();
  await btn(/^Run /).click();
  await page.waitForSelector('.h-paper');
  await page.keyboard.press('5');
  must((await title()) === 'Finances', 'number key 5 opens Finances');
  await fits('Finances on day one');
  await page.keyboard.press('6');
  must((await title()) === 'Board', 'number key 6 opens the Board');
  must(await btn('Strike this one').count() === 4, 'four goals to choose from');
  await page.screenshot({ path: out + 'page-board-open.png' });
  await btn('Strike this one').first().click();
  must(await page.locator('.goals tbody tr').count() === 3, 'three goals after striking one');
  // One film, then play on; with money only going out the books still have to add up.
  await page.keyboard.press('3'); await btn('Greenlight a film').click();
  await page.click('.pitch >> nth=0'); await btn(/Buy the script/).click();
  await page.click('table.pick tbody tr:not(.dim) >> nth=0'); await btn(/Cast the film/).click();
  const slots = await page.locator('.part').count();
  for (let i = 0; i < slots; i++) { await page.locator('.part').nth(i).click(); await page.locator('table.pick tbody tr:not(.dim):not(.sel)').first().click(); }
  await btn(/Into production/).click(); await btn(/Plan the release/).click();
  const cals = page.locator('.cal');
  for (let i = 0; i < await cals.count(); i++) { await cals.nth(i).click(); if (await btn(/^Greenlight$/).isEnabled()) break; }
  await btn(/^Greenlight$/).click();
  await page.keyboard.press('1');
  let owed = false;
  for (let i = 0; i < 110; i++) {
    const next = btn('Next week');
    if (!(await next.isEnabled())) break;
    await next.click();
    if (await page.locator('.h-paper').count() === 0) await page.keyboard.press('1');
    if (!owed && i > 20 && i % 4 === 0) {
      await page.keyboard.press('5');
      if (await page.locator('.finpage tfoot').count() === 2 || (await page.locator('.finpage tfoot').count() === 1 && (await page.locator('.finpage').textContent()).includes('No campaigns waiting'))) { owed = true; await page.screenshot({ path: out + 'page-finances-owed.png', fullPage: true }); }
      await page.keyboard.press('1');
    }
  }
  must(owed, 'money owed is listed by film once it opens');
  await page.keyboard.press('5');
  must(await page.locator('.h-line .line').count() === 1, 'the cash line is drawn');
  await page.screenshot({ path: out + 'page-finances.png', fullPage: true });
  await fits('Finances');
  await btn('By week').click();
  must(await page.locator('.books thead th').count() === 9, 'eight weeks of books');
  await page.screenshot({ path: out + 'page-finances-weeks.png' });
  await fits('the weekly books');
  await btn('By lead').click(); await btn('By director').click();
  await page.keyboard.press('6');
  must(await page.locator('.past-goal').count() >= 3, 'past verdicts are listed');
  await page.screenshot({ path: out + 'page-board.png', fullPage: true });
  await fits('the Board');
  await page.setViewportSize({ width: 1100, height: 800 });
  await fits('the Board at 1100'); await page.keyboard.press('5'); await fits('Finances at 1100');
  console.log('errors:', errors.length ? errors : 'none');
  await browser.close();
  if (errors.length) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
