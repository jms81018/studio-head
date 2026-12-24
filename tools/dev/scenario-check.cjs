const { chromium } = require('playwright');
// Make a scenario in the database editor, save it, and start a game from it.
//   node tools/dev/scenario-check.cjs [url] [screenshot folder]
const url = process.argv[2] ?? 'http://localhost:5173/', out = (process.argv[3] ?? 'reports/screens') + '/';
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch(), page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), errors = [];
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', (d) => d.accept());
  const answer = async (t) => { await page.fill('.ask input', t); await page.click('.ask button[type=submit]'); };
  const btn = (name) => page.getByRole('button', { name, exact: true });
  await page.goto(url);
  await page.click('.mm-btn >> text=Database editor'); await page.waitForSelector('.editor .ed-list');
  // Every tab opens and shows a record.
  for (const tab of ['Rights holders', 'Franchises', 'Critics', 'Gossip', 'Scenarios']) {
    await btn(tab).click(); await page.locator('.ed-list li button').first().click(); await page.waitForSelector('.ed-form-head');
    if (tab === 'Critics') await page.screenshot({ path: out + 'scenario-0-critic.png' });
  }
  await page.locator('.ed-list-actions >> text=New').click(); await answer('A different hunter');
  if (!(await btn('Save mod').isDisabled())) errors.push('an empty scenario could be saved');
  await btn('+ add a change').click();
  const pick = async (label, text) => { const i = page.getByLabel(label, { exact: true }).last(); await i.fill(text); await i.blur(); };
  await pick('Film', 'The Extreme Hunter (' + (await page.locator('datalist option[value^="The Extreme Hunter ("]').first().getAttribute('value')).split('(')[1]);
  const who = await page.locator('datalist option[value^="Buck Stoddard ("]').first().getAttribute('value');
  await pick('New actor', who);
  await btn('+ add a change').click();
  await page.getByLabel('What changes').last().selectOption('owner');
  await page.waitForTimeout(300);
  const said = await page.locator('.sc-said').innerText();
  if (!/Buck Stoddard/.test(said)) errors.push('the preview does not name the new lead: ' + said);
  await page.screenshot({ path: out + 'scenario-1-editor.png' });
  await btn('Where is it used?').click();
  if (!(await page.locator('.ed-uses').count())) errors.push('no answer to where it is used');
  await btn('Check my mod').click(); await page.waitForSelector('.ed-checked');
  await btn('Save mod').click(); await answer('Other worlds'); await page.locator('.ed-note', { hasText: 'Saved' }).waitFor();
  await page.click('text=Back to the menu'); await page.click('.mm-btn >> text=New Game');
  const row = page.locator('label.opt-row', { hasText: 'A different hunter' });
  await row.waitFor(); await row.locator('input').check();
  if (!/Buck Stoddard/.test(await row.innerText())) errors.push('New Game does not say what it changes');
  await row.scrollIntoViewIfNeeded(); await page.screenshot({ path: out + 'scenario-2-newgame.png' });
  await page.locator('.studio.pickable').nth(2).click(); await page.getByRole('button', { name: /^Run / }).click(); await page.waitForSelector('.hub');
  await btn('History').first().click(); await page.waitForTimeout(400);
  await browser.close();
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
  console.log('Scenario editor: made, saved and played, no errors.');
})().catch((e) => { console.error(e); process.exit(1); });
