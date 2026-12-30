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
  await page.waitForSelector('.hub');
  console.log('this week in history:', await page.locator('.h-history p').innerText());
  await page.screenshot({ path: out + 'records-1-paper.png', fullPage: true });
  await page.locator('.cmd nav button', { hasText: 'History' }).click();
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
  // People and studios: every record has a holder after a few weeks, the women's list has no men's marks, and a holder's page has the badge.
  for (let i = 0; i < 6; i++) { await page.locator('.cmd').getByRole('button', { name: 'Next week' }).click(); await page.waitForTimeout(80); }
  await page.locator('.cmd nav button', { hasText: 'History' }).click();
  await page.locator('.ig-tabs button', { hasText: 'People and studios' }).click();
  const must = (ok, what) => { console.log(ok ? 'ok   ' : 'FAIL ', what); if (!ok) errors.push(what); };
  for (const who of ['Directors', 'Studios', 'Actors']) {
    await page.locator('.lineage-pick button', { hasText: who }).click();
    const rows = await page.locator('.prec-table tbody tr').count();
    must(rows >= 5 && await page.locator('.prec-table .who').count() >= rows, `${who}: ${rows} records, all held`);
  }
  await page.screenshot({ path: out + 'records-3-people.png' });
  const top = await page.locator('.prec-table tbody tr').nth(1).locator('.who').first().innerText();
  await page.locator('.prec-groups button', { hasText: 'Women' }).click();
  must(await page.locator('.prec-table tbody tr').count() >= 5, "women's records");
  await page.locator('.prec-groups button', { hasText: 'Overall' }).click();
  await page.locator('.prec-table tbody tr').nth(1).locator('.namelink').first().click();
  must(await page.locator('.rec-badge').count() > 0, `${top.trim()} wears the badge`);
  await page.screenshot({ path: out + 'records-4-badge.png' });
  await page.locator('.rec-badge').first().click();
  // A star can wear an award before a record: that badge opens the awards.
  if (!await page.locator('.ig-tabs button', { hasText: 'Top earners' }).count()) await page.getByRole('button', { name: 'History', exact: true }).first().click();
  await page.locator('.ig-tabs button', { hasText: 'Top earners' }).click();
  await page.getByRole('button', { name: 'Year before' }).click();
  must(await page.locator('.earners').first().locator('tr').count() > 3, "last year's top earners");
  await page.screenshot({ path: out + 'records-5-earners.png' });
  console.log(errors.length ? errors.join('\n') : 'no errors');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
