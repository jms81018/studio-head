const { chromium } = require('playwright');
// Clicks through every Database view in a real browser and screenshots each. Needs npm run dev.
//   node tools/dev/database-check.cjs [url] [screenshot folder]
const url = process.argv[2] ?? 'http://localhost:5173/';
const out = (process.argv[3] ?? 'reports/screens') + '/';
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(url);
  // The browse views are in the game's Database tab (the main menu's entry is the editor).
  page.on('dialog', (d) => d.accept());
  await page.click('.mm-btn >> text=New Game');
  await page.locator('.studio.pickable').first().click();
  await page.getByRole('button', { name: /^Run / }).click();
  await page.waitForSelector('.h-paper');
  await page.click('.sidebar >> text=Database');
  await page.waitForSelector('.dbwrap');
  for (const v of ['Actors', 'Directors', 'Studios', 'Source material', 'Universes', 'Characters']) {
    await page.locator('.subnav button', { hasText: v }).click();
    await page.waitForTimeout(300);
    const file = `db-${v.toLowerCase().replace(/ /g, '-')}.png`;
    await page.screenshot({ path: out + file, fullPage: false });
    console.log(v, 'ok', await page.locator('table.dense tbody tr').count(), 'rows');
  }
  // A property with castings: the Gravedigger's Daughter (recast in 1983).
  await page.locator('.subnav button', { hasText: 'Source material' }).click();
  await page.locator('tr', { hasText: "The Gravedigger's Daughter" }).first().click();
  await page.screenshot({ path: out + 'db-property.png' });
  console.log(errors.length ? errors.join('\n') : 'no errors');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
