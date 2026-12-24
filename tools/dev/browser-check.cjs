const { chromium } = require('playwright');
// Browser walkthrough of the weekly hub: start a studio, greenlight a film, sim to the opening event,
// open the books, view records, reload and continue. Needs the dev server running (npm run dev).
//   node tools/dev/browser-check.cjs [url] [screenshot folder]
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
  await page.screenshot({ path: out + 'hub-1-start.png', fullPage: true });

  // Back and Next stay in view at the top of every greenlight step, without scrolling.
  const pinned = async (step) => {
    await page.evaluate(() => scrollTo(0, 0));
    const b = await page.locator('.next').boundingBox();
    if (!b || b.y < 0 || b.y + b.height > 1001) errors.push(`${step}: Back and Next are out of view (${JSON.stringify(b)})`);
    await page.screenshot({ path: out + `green-${step}.png` });
  };
  // Greenlight a film from the slate board.
  await page.click('.tb-tools button >> text=Greenlight a film');
  await page.click('.pitch >> nth=0');
  await pinned('pitch');
  await page.getByRole('button', { name: /Buy the script/ }).click();
  await page.click('table.pick tbody tr:not(.dim) >> nth=0');
  await pinned('director');
  await page.getByRole('button', { name: /Cast the film/ }).click();
  const slots = await page.locator('.part').count();
  for (let i = 0; i < slots; i++) {
    await page.locator('.part').nth(i).click();
    await page.locator('table.pick tbody tr:not(.dim):not(.sel)').first().click();
  }
  await pinned('cast');
  if (await page.locator('.sofar button.sofar-who').count() !== slots) errors.push('the cast so far is missing someone');
  await page.getByRole('button', { name: /Into production/ }).click();
  await pinned('production');
  await page.getByRole('button', { name: /Plan the release/ }).click();
  await pinned('release');
  const cals = page.locator('.cal');
  const n = await cals.count();
  const go = page.getByRole('button', { name: /^Greenlight$/ });
  for (let i = 0; i < n; i++) { await cals.nth(i).click(); if (await go.isEnabled()) break; }
  await page.screenshot({ path: out + 'hub-2-greenlight.png' });
  await go.click();
  await page.waitForSelector('.hub');
  await page.screenshot({ path: out + 'hub-3-slate.png', fullPage: true });

  // Sim until the opening; may need several stops.
  for (let i = 0; i < 12 && !(await page.locator('.ev').count()); i++) {
    // Take a look at the paper a couple of weeks before opening.
    if (await page.locator('.h-bout').count() && !(await page.locator('[data-shot]').count())) {
      await page.screenshot({ path: out + 'hub-4-main-event.png', fullPage: true });
      await page.evaluate(() => document.body.setAttribute('data-shot', '1'));
    }
    await page.getByRole('button', { name: /Sim until/ }).click();
    await page.waitForTimeout(150);
  }
  if (await page.locator('.ev').count()) {
    await page.screenshot({ path: out + 'hub-5-event-start.png' });
    // Four stages: skip each reveal, look, go on to the next.
    for (let i = 0; i < 4; i++) {
      await page.click('.ev-in', { position: { x: 5, y: 5 } });
      await page.waitForTimeout(900);
      if (await page.locator('.ev .wait').count()) errors.push(`opening stage ${i + 1} still hides something after skipping`);
      await page.screenshot({ path: out + `hub-6-event-${i + 1}.png` });
      if (i < 3) await page.locator('.ev-actions button').last().click();
    }
    await page.getByRole('button', { name: 'Back to the office' }).click();
  } else errors.push('no opening event reached');

  // Play out until the books close. How often something else needs attention first differs from game to game.
  for (let i = 0; i < 20 && !(await page.getByRole('button', { name: 'Open the books' }).count()); i++) {
    await page.getByRole('button', { name: /Sim until/ }).click();
    await page.waitForTimeout(150);
    if (await page.locator('.ev').count()) await page.getByRole('button', { name: 'Back to the office' }).click().catch(() => {});
  }
  if (await page.locator('.item.results').count()) await page.locator('.item.results').first().click();
  if (await page.getByRole('button', { name: 'Open the books' }).count()) {
    await page.getByRole('button', { name: 'Open the books' }).first().click();
    await page.waitForTimeout(1400);
    await page.screenshot({ path: out + 'hub-7-results.png', fullPage: true });
    await page.getByRole('button', { name: 'Back to the office' }).click();
  } else errors.push('books never closed');

  await page.locator('.cmd nav button', { hasText: 'History' }).click();
  await page.waitForTimeout(900);
  await page.screenshot({ path: out + 'hub-8-records.png', fullPage: true });

  const before = await page.locator('.tb-line').innerText().catch(() => '');
  await page.waitForTimeout(500);
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.waitForSelector('.hub');
  const after = await page.locator('.tb-line').innerText();
  console.log('ledger before reload:', before.replace(/\n/g, ' '));
  console.log('ledger after reload: ', after.replace(/\n/g, ' '));
  console.log('errors:', errors.length ? errors : 'none');
  if (errors.length || before !== after) process.exitCode = 1;
  await browser.close();
})();
