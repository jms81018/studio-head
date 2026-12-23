const { chromium } = require('playwright');
// Genre skills in a browser: every genre column on the director and casting screens, sorting, and the profile list.
//   node tools/dev/skills-check.cjs [url] [screenshot folder]
const url = process.argv[2] ?? 'http://localhost:5173/';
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
  await page.click('.tb-tools button >> text=Greenlight a film'); await page.click('.pitch >> nth=0'); await btn(/Buy the script/).click();
  const col = async (n) => (await page.locator('table.pick tbody tr').evaluateAll((rows, i) => rows.map((r) => Number(r.children[i].querySelector('.stat')?.textContent)), n));
  const check = async (what, file) => {
    const heads = await page.locator('th.gcell').count();
    const first = await page.locator('table.pick tbody tr').first().locator('td.gcell').count();
    const marks = [await page.locator('.gmark.strength').count(), await page.locator('.gmark.weakness').count()];
    await page.locator('th.gcell button').nth(3).click();
    const at = await page.locator('th.gcell').nth(3).evaluate((th) => [...th.parentElement.children].indexOf(th));
    const v = await col(at);
    const wide = await page.evaluate(() => { const w = document.querySelector('.tablewrap'); return Math.max(document.documentElement.scrollWidth - innerWidth, w.scrollWidth - w.clientWidth); });
    console.log(`${what}: ${heads} genre columns, ${first} cells a row, ${marks[0]} strengths, ${marks[1]} weaknesses, sorted: ${v.every((x, i) => !i || v[i - 1] >= x)}, overflow ${wide}px`);
    await page.screenshot({ path: out + file });
  };
  await check('directors', 'skills-directors.png');
  await page.click('table.pick tbody tr:not(.dim) >> nth=0'); await btn(/Cast the film/).click();
  await check('casting', 'skills-casting.png');
  await page.setViewportSize({ width: 1280, height: 800 });
  console.log('at 1280 wide: page overflow', await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'px, table scrolls by', await page.evaluate(() => { const w = document.querySelector('.tablewrap'); return w.scrollWidth - w.clientWidth; }), 'px');
  await page.screenshot({ path: out + 'skills-1280.png' });
  console.log('errors:', errors.length ? errors : 'none');
  await browser.close();
  if (errors.length) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
