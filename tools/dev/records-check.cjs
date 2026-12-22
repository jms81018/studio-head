const { chromium } = require('playwright');
// Browser check of record histories: "this week in history" on the paper, then every record
// lineage on the records screen. Needs the dev server running (npm run dev).
//   node tools/dev/records-check.cjs [url] [screenshot folder]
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
  await page.waitForSelector('.h-paper');
  console.log('this week in history:', await page.locator('.h-history p').innerText());
  await page.screenshot({ path: out + 'records-1-paper.png', fullPage: true });
  await page.locator('.sidebar nav button', { hasText: 'History' }).click();
  await page.getByRole('button', { name: /Record lineage/ }).click();
  await page.waitForSelector('.lineage-list li');
  const kinds = await page.locator('.lineage-pick select').first().locator('option').allInnerTexts();
  for (let i = 0; i < kinds.length; i++) {
    await page.locator('.lineage-pick select').first().selectOption({ index: i });
    const n = await page.locator('.lineage-list li').count();
    const top = await page.locator('.lineage-list li').first().innerText();
    console.log(`${kinds[i]}: ${n} holders; standing: ${top.replace(/\s+/g, ' ')}`);
  }
  await page.locator('.lineage-pick select').first().selectOption({ index: 0 });
  await page.locator('.lineage-pick select').nth(1).selectOption({ label: 'Horror' });
  console.log('horror opening holders:', await page.locator('.lineage-list li').count());
  await page.locator('.lineage-pick select').nth(1).selectOption({ index: 0 });
  await page.screenshot({ path: out + 'records-2-lineage.png', fullPage: true });
  console.log(errors.length ? errors.join('\n') : 'no errors');
  await browser.close();
})();
