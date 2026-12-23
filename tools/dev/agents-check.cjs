const { chromium } = require('playwright');
// Browser check of the agents' inbox: play until agents write, say no to one, say yes to one, open the Agents page and the option.
//   node tools/dev/agents-check.cjs [url] [screenshot folder]
const url = process.argv[2] ?? 'http://localhost:5173/';
const out = (process.argv[3] ?? 'reports/screens') + '/';
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const errors = [];
  const need = (ok, what) => { if (!ok) errors.push('missing: ' + what); };
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', (d) => d.accept());
  await page.goto(url);
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.locator('.studio.pickable').first().click();
  await page.getByRole('button', { name: /^Run / }).click();
  await page.waitForSelector('.hub');
  const no = page.locator('.h-memo.agent').getByRole('button', { name: 'No, thank you' });
  const yes = page.locator('.h-memo.agent').getByRole('button', { name: /^(Cast |Buy it)/ });
  let passed = false, accepted = false;
  for (let i = 0; i < 60 && !(passed && accepted); i++) {
    await page.getByRole('button', { name: /^Next week$/i }).click();
    const letter = page.locator('.item.todo.agent').first();
    if (await letter.count()) await letter.click();
    if (!passed && await no.count()) {
      await page.locator('.h-memo.agent').first().screenshot({ path: out + 'agent-letter.png' });
      await no.first().click(); passed = true;
      need(await page.getByText('You said no. No hard feelings.').count(), 'the answer on the letter');
    } else if (passed && await yes.count() && await yes.first().isEnabled()) {
      await yes.first().click(); accepted = true;
      await page.waitForSelector('.castbar, .next', { timeout: 10000 });
      await page.screenshot({ path: out + 'agent-yes.png' });
      const bar = await page.locator('.h-greenlight .next').boundingBox();
      const cmd = await page.locator('.cmd').boundingBox();
      need(bar && cmd && bar.y + bar.height <= cmd.y + 1, 'the greenlight bar clear of the command bar');
    }
  }
  need(passed, 'a letter to turn down'); need(accepted, 'a letter to accept');
  await page.keyboard.press('2');
  await page.getByRole('button', { name: 'Agents', exact: true }).last().click();
  await page.waitForSelector('table.agents');
  need((await page.locator('table.agents tbody tr').count()) >= 6, 'agents in business');
  await page.locator('table.agents tbody tr td:first-child').first().click();
  await page.screenshot({ path: out + 'page-agents.png' });
  need(await page.getByText('Letters this past year').count(), 'the agent\'s letters');
  console.log(`passed: ${passed}, accepted: ${accepted}`);
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
