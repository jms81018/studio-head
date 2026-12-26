const { chromium } = require('playwright');
// The command bar in a browser: every built page by click and by number key, Back and Forward, Projects with a
// film on it, Talent sorting, filters and shortlist, a person's page, and the shortlist after a reload.
//   node tools/dev/pages-check.cjs [url] [screenshot folder]
const url = process.argv[2] ?? 'http://localhost:5173/';
const out = (process.argv[3] ?? 'reports/screens') + '/';
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', (d) => d.accept());
  const btn = (name) => page.getByRole('button', { name });
  const must = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) errors.push(what); };
  const title = () => page.locator('.h-sheet h1').first().textContent();
  const side = (t) => page.locator('.cmd nav button', { hasText: t });
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await page.goto(url);
  await btn('New Game').click();
  await page.locator('.studio.pickable').first().click();
  await btn(/^Run /).click();
  await page.waitForSelector('.hub');
  // Greenlight a film so Projects has something to show.
  await side('Projects').click(); await btn('Greenlight a film').first().click();
  await page.click('.pitch >> nth=0'); await btn(/Buy the script/).click();
  await page.click('table.pick tbody tr:not(.dim) >> nth=0'); await btn(/Cast the film/).click();
  const slots = await page.locator('.part').count();
  for (let i = 0; i < slots; i++) { await page.locator('.part').nth(i).click(); await page.locator('table.pick tbody tr:not(.dim):not(.sel)').first().click(); }
  await btn(/Into production/).click(); await btn(/Plan the release/).click();
  const cals = page.locator('.cal');
  for (let i = 0; i < await cals.count(); i++) { await cals.nth(i).click(); if (await btn(/^Greenlight$/).isEnabled()) break; }
  await btn(/^Greenlight$/).click();
  await page.keyboard.press('3');
  must((await title()) === 'Projects', 'number key 3 opens Projects');
  must(await page.locator('.h-sched').count() === 1, 'the film has a schedule row');
  await page.screenshot({ path: out + 'page-projects.png' });
  must(await overflow() <= 0, 'Projects fits at 1440');
  await page.locator('.h-table .namelink').first().click();
  must(await page.locator('.person').count() === 1, 'a name opens the person');
  await btn('Back').click();
  must((await title()) === 'Projects', 'Back returns to Projects');
  await btn('Forward').click();
  must(await page.locator('.person').count() === 1, 'Forward goes to the person again');
  await page.keyboard.press('7');
  must((await title()) === 'Calendar', 'number key 7 opens the Calendar');
  must(await page.locator('.calweek').count() === 52, 'the Calendar lists 52 weekends');
  must(await page.locator('.calrow .span').count() >= 3, 'our film is drawn across the year');
  must(await page.locator('.calweek .ours.opening').count() === 1, 'our opening is marked');
  await page.screenshot({ path: out + 'page-calendar.png', fullPage: true });
  must(await overflow() <= 0, 'the Calendar fits at 1440');
  must(await page.locator('.calweek .ours.shoot').first().evaluate((e) => getComputedStyle(e).backgroundColor) === 'rgba(0, 0, 0, 0)', 'the shoot line is readable');
  must(await page.evaluate(() => document.documentElement.scrollHeight - document.querySelector('.calpage').getBoundingClientRect().bottom - scrollY) < 200, 'no empty screen under the page');
  await page.getByLabel('Year after').click();
  must(await page.locator('.calweek').count() === 52, 'next year opens');
  await side('Talent').click();
  await page.locator('.ig-tabs button', { hasText: 'Actors' }).click();
  const draws = await page.locator('.talent tbody tr td:nth-child(5) .stat').evaluateAll((x) => x.map((e) => Number(e.textContent)));
  must(draws.length > 200 && draws.every((v, i) => !i || draws[i - 1] >= v), `${draws.length} actors, biggest draw first`);
  await page.locator('.talent .starbtn').first().click();
  await page.screenshot({ path: out + 'page-talent.png' });
  must(await overflow() <= 0, 'Talent fits at 1440');
  const box = () => page.evaluate(() => { const b = document.querySelector('.h-scrollbox'); return b.scrollWidth - b.clientWidth; });
  console.log('     talent table scrolls sideways by', await box(), 'px at 1440');
  await page.locator('.h-filters label', { hasText: 'Shortlist' }).locator('input').check();
  must(await page.locator('.talent tbody tr').count() === 1, 'the shortlist filter shows one');
  await page.locator('.h-filters label', { hasText: 'Shortlist' }).locator('input').uncheck();
  await page.getByLabel('Free now').check();
  must(await page.locator('.talent tbody .st .bad').count() === 0, 'Free now hides busy people');
  await page.getByLabel('Find a name').fill('zzz');
  must(await page.locator('.talent tbody tr').count() === 0, 'search filters');
  await page.getByLabel('Find a name').fill('');
  await page.locator('.ig-tabs button', { hasText: 'Directors' }).click();
  // "Free now" is still on, so how many there are depends on the game.
  must(await page.locator('.talent tbody tr').count() > 5, 'directors listed');
  await page.locator('.ig-tabs button', { hasText: 'Actors' }).click();
  await page.locator('.talent tbody tr').first().click();
  await page.screenshot({ path: out + 'page-person.png' });
  must(await overflow() <= 0, 'the person page fits at 1440');
  for (const [k, sel] of [['9', '.ig-tabs'], ['0', '.dbbar'], ['1', '.hub']]) { await page.keyboard.press(k); must(await page.locator(sel).count() > 0, `key ${k}`); }
  await page.screenshot({ path: out + 'page-studio.png' });
  await btn('Next week').click();
  await page.keyboard.press('Escape'); await page.locator('.game-menu .mm-btn', { hasText: /^Save$/ }).click(); await page.waitForTimeout(600);
  await page.reload(); await btn(/^Continue/).click(); await page.waitForSelector('.hub');
  must((await page.locator('.tb-tools').textContent()).includes('Shortlist (1)'), 'the shortlist survives a reload');
  await page.setViewportSize({ width: 1100, height: 800 }); await page.keyboard.press('2');
  await page.screenshot({ path: out + 'page-talent-1100.png' });
  must(await overflow() <= 0, 'Talent fits at 1100');
  console.log('errors:', errors.length ? errors : 'none');
  await browser.close();
  if (errors.length) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
