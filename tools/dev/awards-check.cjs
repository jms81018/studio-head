const { chromium } = require('playwright');
// Awards: the page has a past, a night with our films in it opens by itself, and winners reach the record.
//   node tools/dev/awards-check.cjs [url] [screenshot folder]
const url = process.argv[2] ?? 'http://localhost:5173/', out = (process.argv[3] ?? 'reports/screens') + '/';
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = [];
  page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', (d) => d.accept());
  const btn = (name) => page.getByRole('button', { name });
  const fits = async (sel, what) => { const b = await page.locator(sel).last().boundingBox(); if (!b || b.y + b.height > 721 || b.x + b.width > 1281) errors.push(`${what} is off the screen: ${JSON.stringify(b)}`); };
  await page.goto(url);
  await btn('New Game').click();
  await page.locator('.studio.pickable', { hasText: 'Silver Harbor' }).first().click();
  await btn(/^Run /).click(); await page.waitForSelector('.hub');
  await fits('.cmd .go', 'the week bar');
  await page.keyboard.press('-'); await page.waitForSelector('.awards');
  await btn('Past winners').click();
  if ((await page.locator('.awards tbody tr').count()) < 50) errors.push('no past winners');
  await page.fill('.awards input[type=search]', '1980'); await page.screenshot({ path: out + 'awards-1-past.png' });
  await btn('Most honoured').click(); await page.screenshot({ path: out + 'awards-2-most.png' });
  await page.locator('.awards .aw-grid .namelink').first().click(); await page.waitForSelector('.rec-badges');
  await page.screenshot({ path: out + 'awards-3-person.png' });
  // The first night is for films from before our time: it waits in the in-tray instead of taking the screen.
  await btn('Back to the office').first().click().catch(() => {}); await page.keyboard.press('1');
  let night = false;
  for (let i = 0; i < 6 && !night; i++) {
    await page.locator('.cmd .week').click(); await page.waitForTimeout(300);
    if (await page.locator('.aw-night').count()) errors.push('the first night took over the screen');
    const memo = page.locator('.hub').getByText(/at the Meridians/).first();
    if (await memo.count()) { await memo.click().catch(() => {}); if (await btn('Watch the night').count()) { await btn('Watch the night').first().click(); night = true; } }
  }
  if (!night) errors.push('no memo offered the first night');
  else {
    await page.waitForTimeout(300); await page.screenshot({ path: out + 'awards-4-night.png' });
    await fits('.aw-five figcaption', 'a nominee'); await fits('.ev-actions .go', 'the envelope button');
    await btn('Open the envelope').click(); if (!(await page.locator('.aw-five .won').count())) errors.push('the envelope was empty');
    await page.screenshot({ path: out + 'awards-5-winner.png' });
    await btn('All the results').click(); await page.waitForSelector('.aw-end'); await page.screenshot({ path: out + 'awards-6-after.png' });
    await btn('Open Awards').click(); await page.waitForSelector('.aw-won'); await page.screenshot({ path: out + 'awards-7-season.png' });
  }
  console.log(errors.length ? errors.join('\n') : 'Awards: the page, the night and the record, no errors.');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
