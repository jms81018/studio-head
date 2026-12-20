const { chromium } = require('playwright');
// Browser check of board goals: a new studio gets four proposals, strike one, the strip shows three.
// Needs board.enabled true in config/balance.json (off by default until the owner switches it on).
//   node tools/dev/board-check.cjs [url] [screenshot folder]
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
  await page.waitForSelector('.h-board');
  const strikes = await page.locator('button', { hasText: /^Strike:/ }).count();
  await page.screenshot({ path: out + 'board-1-proposals.png' });
  await page.locator('button', { hasText: /^Strike:/ }).first().click();
  const goals = await page.locator('.h-board-goal').count();
  const decided = await page.locator('.h-decided', { hasText: 'Struck' }).count();
  await page.screenshot({ path: out + 'board-2-struck.png' });
  console.log(`strike buttons: ${strikes}, goals after strike: ${goals}, struck note: ${decided}`);
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
  process.exit(errors.length || strikes !== 4 || goals !== 3 ? 1 : 0);
})();
