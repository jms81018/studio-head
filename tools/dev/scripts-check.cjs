const { chromium } = require('playwright');
// Browser check of script supply: a new game with submissions off has an empty desk; commission a
// script, see it being written, sim until it arrives in development; Options shows the setting.
//   node tools/dev/scripts-check.cjs [url] [screenshot folder]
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
  await page.locator('.studio.pickable').nth(1).click();
  await page.locator('input[name="subs"]').nth(2).check();
  await page.screenshot({ path: out + 'scripts-1-newgame.png', fullPage: true });
  await page.getByRole('button', { name: /^Run / }).click();
  await page.waitForSelector('.ourfilms');
  const offNote = await page.locator('.ourfilms', { hasText: 'Submissions are off' }).count();
  await page.locator('.tb-tools button', { hasText: 'Commission a script' }).click();
  await page.waitForSelector('text=How big');
  await page.screenshot({ path: out + 'scripts-2a.png' });
  await page.locator('input[name="about"]').nth(1).check();
  await page.locator('.subjects tbody tr').first().click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: out + 'scripts-2b-known.png' });
  await page.locator('input[name="about"]').nth(0).check();
  await page.getByLabel('Title').fill('The Long Way Round');
  await page.locator('input[name="rush"]').nth(1).check();
  await page.locator('input[name="scope"]').nth(2).check();
  await page.screenshot({ path: out + 'scripts-2-commission.png' });
  await page.getByRole('button', { name: 'Commission it' }).click();
  await page.waitForSelector('text=is being written');
  await page.screenshot({ path: out + 'scripts-2c-ordered.png' });
  await page.getByRole('button', { name: 'Back to the office' }).click();
  await page.waitForSelector('.ourfilms tr.writing', { hasText: 'The Long Way Round' });
  await page.screenshot({ path: out + 'scripts-3-writing.png' });
  let arrived = 0;
  for (let i = 0; i < 25 && !arrived; i++) {
    await page.getByRole('button', { name: /^Next week/ }).click();
    await page.waitForTimeout(150);
    arrived = await page.locator('.ourfilms tr.held', { hasText: 'Commissioned' }).count();
  }
  await page.screenshot({ path: out + 'scripts-4-arrived.png' });
  const writersRoom = await page.locator('text=Writers\' room').count();
  console.log(`off note: ${offNote}, arrived: ${arrived}, writers' room memo: ${writersRoom}`);
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
  process.exit(errors.length || !offNote || !arrived ? 1 : 0);
})();
