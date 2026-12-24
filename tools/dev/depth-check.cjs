const { chromium } = require('playwright');
// Deeper production in a browser: hold a script, have it read and rewritten, choose how a film is shot, watch its set, then decide the cut.
//   node tools/dev/depth-check.cjs [url] [screenshot folder]
const url = (process.argv[2] ?? 'http://localhost:5173/') + '?set=production.depth.scripts.enabled=true&set=production.depth.prep.enabled=true&set=production.depth.edit.enabled=true';
const out = (process.argv[3] ?? 'reports/screens') + '/';
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 1 });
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
  await page.click('.tb-tools button >> text=Greenlight a film'); await page.click('.pitch >> nth=1'); await btn('Buy and hold').click();
  await btn('Projects').first().click();
  await btn(/^Reader’s notes/).first().click();
  if (!(await page.getByText(/With a reader, back/).count())) errors.push('the script never went to the reader');
  await btn(/^Next week/).first().click(); await page.waitForTimeout(300);
  await btn('Projects').first().click();
  await btn(/^Rewrite/).first().click();
  if (!(await page.getByText(/Being rewritten, back/).count())) errors.push('the script never went to the writers');
  await page.screenshot({ path: out + 'depth-1-scripts.png' });
  await page.click('.tb-tools button >> text=Greenlight a film'); await page.click('.pitch:not(.held) >> nth=0'); await btn(/Buy the script/).click();
  await page.click('table.pick tbody tr:not(.dim) >> nth=0'); await btn(/Cast the film/).click();
  const slots = await page.locator('.part').count();
  for (let i = 0; i < slots; i++) { await page.locator('.part').nth(i).click(); await page.locator('table.pick tbody tr:not(.dim):not(.sel)').first().click(); }
  await btn(/Into production/).click();
  await btn('On location').click(); await btn('Two weeks').click();
  await page.screenshot({ path: out + 'depth-4-prep.png' });
  if (!(await page.getByText(/\+2 wk/).count())) errors.push('rehearsal never showed its price');
  await btn(/Plan the release/).click();
  const cals = page.locator('.cal');
  for (let i = 0; i < await cals.count(); i++) { await cals.nth(i).click(); if (await btn(/^Greenlight$/).isEnabled()) break; }
  await btn(/^Greenlight$/).click();
  await page.waitForSelector('.hub');

  let seen = false;
  for (let i = 0; i < 30 && !seen; i++) {
    if (await page.locator('.ev').count()) await btn('Back to the office').click().catch(() => {});
    await btn(/^Next week/).first().click().catch(() => {}); await page.waitForTimeout(150);
    await btn('Projects').first().click();
    seen = (await page.getByText(/the set is/).count()) > 0;
  }
  if (!seen) errors.push('no report from the set');
  await page.screenshot({ path: out + 'depth-2-report.png' });
  if (seen) { await page.locator('tr.link', { hasText: 'the set is' }).first().click(); if (await page.getByText('On set').count()) await page.screenshot({ path: out + 'depth-3-set.png' }); }
  let cut = false;
  for (let i = 0; i < 40 && !cut; i++) {
    if (await page.locator('.ev').count()) await btn('Back to the office').click().catch(() => {});
    await btn(/^Next week/).first().click().catch(() => {}); await page.waitForTimeout(150);
    await btn('Projects').first().click();
    const row = page.locator('tr.link', { hasText: /ready|post|set is/i }).first();
    if (await row.count()) { await row.click(); cut = (await btn('The studio’s cut').count()) > 0; }
  }
  if (!cut) errors.push('the edit never came up');
  else {
    await page.screenshot({ path: out + 'depth-5-edit.png' });
    await btn('The studio’s cut').click();
    if (!(await page.getByText('This is the one that opens.').count())) errors.push('the cut was not kept');
  }
  await browser.close();
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
  console.log('Deeper production: read, rewritten, prepared, reported and cut from the set, no errors.');
})().catch((e) => { console.error(e); process.exit(1); });
