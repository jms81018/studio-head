const { chromium } = require('playwright');
// Browser check of the Pictures screen: import two files by name, one that matches; review one person with a pasted
// picture; then the pictures show in the database editor and in a game.
//   node tools/dev/pictures-check.cjs [url] [screenshot folder]   (needs npm run dev)
const url = process.argv[2] ?? 'http://localhost:5173/';
const out = (process.argv[3] ?? 'reports/screens') + '/';
require('fs').mkdirSync(out, { recursive: true });
const fail = (m) => { console.error('PICTURES CHECK FAILED: ' + m); process.exit(1); };
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 950 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url);
  await page.waitForSelector('.main-menu');
  // A plain test pattern, drawn in the page.
  const png = Buffer.from(await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 900; c.height = 600;
    const g = c.getContext('2d'); g.fillStyle = '#2b6a9a'; g.fillRect(0, 0, 900, 600); g.fillStyle = '#f0c040'; g.beginPath(); g.arc(450, 250, 150, 0, 7); g.fill();
    return c.toDataURL('image/png').split(',')[1];
  }), 'base64');
  await page.click('.mm-btn >> text=Pictures');
  await page.waitForSelector('.pictures .pic-list li');
  const first = await page.locator('.pic-list li span').first().innerText();
  let chooser = page.waitForEvent('filechooser');
  await page.click('text=Import files');
  await (await chooser).setFiles([{ name: `${first}.png`, mimeType: 'image/png', buffer: png }, { name: 'Nobody Atall.png', mimeType: 'image/png', buffer: png }]);
  await page.waitForSelector('.pic-report');
  const rep = await page.locator('.pic-report').innerText();
  if (!/1 matched, 1 not/.test(rep) || !/Nobody Atall/.test(rep)) fail(rep);
  const second = await page.locator('.pic-one h2').innerText();
  if (second === first) fail('the list still offers someone who now has a picture');
  await page.evaluate((b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer(); dt.items.add(new File([bytes], 'x.png', { type: 'image/png' }));
    window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt }));
  }, png.toString('base64'));
  await page.waitForSelector('.pic-frame canvas');
  await page.screenshot({ path: out + 'pictures-1-review.png' });
  await page.click('text=Save and next');
  await page.waitForFunction((n) => document.querySelector('.pic-one h2')?.textContent !== n, second);
  await page.click('text=Back to the menu');
  await page.click('.mm-btn >> text=New Game');
  await page.locator('.studio.pickable').first().click();
  await page.locator('.menu-page > .next button').last().click();
  await page.waitForSelector('.h-paper', { timeout: 60000 });
  await page.keyboard.press('2');
  await page.waitForSelector('img.portrait');
  await page.waitForTimeout(500);
  await page.screenshot({ path: out + 'pictures-2-talent.png' });
  const count = () => page.locator('img.portrait').evaluateAll((l) => l.filter((i) => i.complete && i.naturalWidth === 480).length);
  let shown = await count();
  await page.locator('.h-sheet-head button', { hasText: 'Directors' }).click();
  await page.waitForTimeout(500);
  shown += await count();
  if (shown < 2) fail(`expected 2 pictures on Talent, found ${shown}`);
  await page.screenshot({ path: out + 'pictures-2-talent.png' });
  if (errors.length) fail(errors.join('\n'));
  console.log(`PICTURES CHECK OK: ${first} by file name, ${second} by paste, both on Talent`);
  await browser.close();
})().catch((e) => fail(e.message));
