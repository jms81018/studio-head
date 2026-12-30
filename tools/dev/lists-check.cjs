// Every long list can be read to its end: who to play as, casting, directors and the characters to commission.
// Usage: npm run dev, then: node tools/dev/lists-check.cjs http://localhost:5173/ [screenshot dir]
const { chromium } = require('playwright');
const [url = 'http://localhost:5173/', out = '/tmp/'] = process.argv.slice(2);
const errors = [];
const must = (ok, what) => { console.log(ok ? 'ok   ' : 'FAIL ', what); if (!ok) errors.push(what); };
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('dialog', (d) => d.accept());
  const btn = (name) => page.getByRole('button', { name });
  await page.goto(url);
  await btn('New Game').click();
  await btn('Play as someone').click();
  const total = parseInt(await page.locator('.who-find p.sub').first().innerText(), 10);
  const list = page.locator('.who-list');
  for (let i = 0; i < 40 && await page.locator('.who-list .morerows').count(); i++) { await list.evaluate((e) => { e.scrollTop = e.scrollHeight; }); await page.waitForTimeout(80); }
  const names = await page.locator('.who-list li button').count();
  must(total > 200 && names === total, `scrolling reaches everyone to play as: ${names} of ${total}`);
  await btn('Create my own').click();
  await page.locator('.studio.pickable', { hasText: /major/i }).first().click();
  await btn(/^Run /).click();
  await page.waitForSelector('.ourfilms');
  await btn('Commission a script').first().click();
  must(await page.locator('select[aria-label=Director] option').count() > 25, 'every free director can be asked for');
  await btn('Greenlight a film').first().click();
  await page.click('.pitch >> nth=0'); await btn(/Buy the script/).click();
  const rows = () => page.locator('table.pick tbody tr').count();
  await page.getByLabel('Find a director by name').fill('zzzz'); must(await rows() === 0, 'a director search that matches nobody');
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await page.click('table.pick tbody tr:not(.dim) >> nth=0'); await btn(/Cast the film/).click();
  await page.waitForSelector('.part');
  const all = await rows(); must(all > 100, `casting lists everyone: ${all}`);
  const name = (await page.locator('table.pick tbody tr td b').nth(40).innerText()).trim();
  await page.getByLabel('Find an actor by name').fill(name); must((await page.locator('table.pick tbody tr td b').allInnerTexts()).some((t) => t.trim() === name), 'an actor is found by name');
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await page.getByLabel('Free now').check(); must(await page.locator('table.pick tbody tr.busy').count() === 0, 'free now hides the booked');
  await page.getByLabel('Highest fee in millions').fill('0.5'); await page.getByLabel('Youngest').fill('30'); await page.getByLabel('Oldest').fill('40');
  const few = await rows(); must(few > 0 && few < all, `filters narrow the list: ${few} of ${all}`);
  await page.screenshot({ path: out + 'lists-casting.png' });
  await browser.close();
  console.log(errors.length ? 'FAILED\n' + errors.join('\n') : 'PASS');
  process.exit(errors.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
