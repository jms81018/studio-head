const { chromium } = require('playwright');
// Film length in a browser: pick a script, move the length slider, see what it does, and greenlight it.
//   node tools/dev/length-check.cjs [url] [screenshot folder]
const url = (process.argv[2] ?? 'http://localhost:5173/') + '?set=length.enabled=true';
const out = (process.argv[3] ?? 'reports/screens') + '/';
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: Number(process.env.SCALE ?? 1) });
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
  await page.click('.tb-tools button >> text=Greenlight a film'); await page.click('.pitch:not(.held) >> nth=0'); await btn(/Buy the script/).click();
  await page.click('table.pick tbody tr:not(.dim) >> nth=0'); await btn(/Cast the film/).click();
  const slots = await page.locator('.part').count();
  for (let i = 0; i < slots; i++) { await page.locator('.part').nth(i).click(); await page.locator('table.pick tbody tr:not(.dim):not(.sel)').first().click(); }
  await btn(/Into production/).click();
  const panel = page.locator('.length-panel'), slider = page.getByLabel('Length');
  if (!/nothing gained, nothing lost/.test(await panel.innerText())) errors.push('the usual length should cost nothing');
  const needs = async () => (await page.getByText(/that needs about/).innerText());
  const before = await needs();
  await slider.fill('180');
  const long = await panel.innerText();
  if (!/3h 00m/.test(long) || !/Budget needed \+/.test(long) || !/one more story moment/.test(long)) errors.push('three hours should say what they cost: ' + long);
  if ((await needs()) === before) errors.push('a longer film should need more money');
  await page.screenshot({ path: out + 'length-1-long.png' });
  await btn('Back to the usual').click();
  if ((await needs()) !== before) errors.push('back at the usual length the budget should be as it was');
  await slider.fill('180');
  await btn(/Book the story/).click(); await page.waitForTimeout(200);
  await page.screenshot({ path: out + 'length-2-story.png' });
  if (!(await page.locator('.sheet').getByText('3h 00m').count())) errors.push('the greenlight sheet should show the length');
  await btn(/Plan the release/).click();
  const cals = page.locator('.cal');
  for (let i = 0; i < await cals.count(); i++) { await cals.nth(i).click(); if (await btn(/^Greenlight$/).isEnabled()) break; }
  await btn(/^Greenlight$/).click();
  await page.waitForSelector('.hub');
  await browser.close();
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
  console.log('Film length: chosen, priced, undone, shown on the sheet and greenlit, no errors.');
})().catch((e) => { console.error(e); process.exit(1); });
