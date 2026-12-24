const { chromium } = require('playwright');
// Browser check of the gossip column: start a studio, play some weeks, open the source cards.
//   node tools/dev/gossip-check.cjs [url] [screenshot folder]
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
  for (let i = 0; i < 12; i++) await page.getByRole('button', { name: /^Next week$/i }).click();
  await page.locator('.tabs', { hasText: 'Headlines' }).locator('button').nth(1).click();
  await page.waitForSelector('.h-gossip');
  const items = await page.locator('.h-gossip > p').count();
  await page.click('.sources summary');
  const cards = await page.locator('.h-source').count();
  await page.locator('.h-gossip').screenshot({ path: out + 'gossip-column.png' });
  console.log(`column items: ${items}, source cards: ${cards}`);
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
  process.exit(errors.length || !items || cards !== 6 ? 1 : 0);
})();
