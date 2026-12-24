const { chromium } = require('playwright');
// Follow the guide through a first film, then stop it.
//   node tools/dev/guide-check.cjs [url] [screenshot folder]
const url = process.argv[2] ?? 'http://localhost:5173/', out = (process.argv[3] ?? 'reports/screens') + '/';
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch(), page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(), errors = [];
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', (d) => d.accept());
  const guide = page.locator('.guide'), says = async (re, where) => { const t = await guide.innerText().catch(() => ''); if (!re.test(t)) errors.push(`${where}: the guide says "${t.slice(0, 60)}"`); };
  const btn = (name) => page.getByRole('button', { name });
  await page.goto(url);
  await page.click('.mm-btn >> text=New Game'); await page.locator('.studio.pickable').nth(2).click(); await btn(/^Run /).click(); await page.waitForSelector('.hub');
  await says(/Start here/, 'office'); await page.screenshot({ path: out + 'guide-1-start.png' });
  await guide.getByRole('button', { name: 'Greenlight a film' }).click();
  await says(/Pick a script/, 'pitch'); await page.screenshot({ path: out + 'guide-2-pitch.png' });
  await page.locator('.pitch').first().click(); await page.locator('.next button.primary').click();
  await says(/Hire a director/, 'director');
  await page.locator('table.pick tbody tr:not(.dim)').first().click(); await btn(/Cast the film/).click();
  await says(/Cast it/, 'cast');
  await page.locator('.part').first().click(); await page.locator('table.pick tbody tr:not(.dim):not(.sel)').first().click();
  await btn('Cast the rest').first().click(); await page.waitForTimeout(500);
  await btn(/^Keep (all|this|the)/).first().click();
  await page.screenshot({ path: out + 'guide-3-cast.png' });
  await btn(/Into production/).click(); await says(/Set the budget/, 'production');
  await btn(/Book the story/).click(); await says(/Shape the story/, 'story'); await btn(/Plan the release/).click();
  await says(/Pick a weekend/, 'release');
  const cals = page.locator('.cal');
  for (let i = 0; i < await cals.count(); i++) { await cals.nth(i).click(); if (await btn(/^Greenlight$/).isEnabled()) break; }
  await btn(/^Greenlight$/).click(); await page.waitForSelector('.hub');
  await says(/board has goals|in production/, 'after the greenlight'); await page.screenshot({ path: out + 'guide-4-after.png' });
  await guide.getByRole('button', { name: 'Stop the guide' }).click();
  if (await guide.count()) errors.push('the guide did not stop');
  await page.reload(); await page.waitForSelector('.main-menu'); await page.click('.mm-btn >> text=Options');
  if (await page.getByLabel(/Talk me through/).isChecked()) errors.push('stopping was not kept');
  await browser.close();
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
  console.log('Guide: followed through a first film and stopped, no errors.');
})().catch((e) => { console.error(e); process.exit(1); });
