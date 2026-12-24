const { chromium } = require('playwright');
// Browser check of television (T1): a pilot, the show's card, the networks and the books. TV is off by default, so the check switches it on for itself.
// Needs the dev server (npm run dev).   node tools/dev/shows-check.cjs [url] [screenshot folder]
const url = process.argv[2] ?? 'http://localhost:5173/';
const out = (process.argv[3] ?? 'reports/screens') + '/';
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = [];
  const must = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) errors.push(what); };
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const btn = (name) => page.getByRole('button', { name });
  await page.goto(url + '?set=tv.enabled=true');
  await btn('New Game').click();
  await page.locator('.studio.pickable').first().click();
  await btn(/^Run /).click();
  await page.waitForSelector('.hub', { timeout: 120000 });
  await btn('Shows').click();
  must(await page.locator('.showspage .h-table tbody tr').count() >= 6, 'the networks on the air are listed');
  await btn('Make a pilot').click();
  must(await btn('Shoot the pilot').isDisabled(), 'a pilot needs its regulars');
  for (let i = 0; i < 3; i++) await page.locator('.pilotcast tbody tr').nth(i).click();
  await page.getByLabel('Showrunner').selectOption({ index: 1 });
  await page.screenshot({ path: out + 'shows-1-pilot.png' });
  must(await btn('Shoot the pilot').isVisible() && (await btn('Shoot the pilot').boundingBox()).y < 660, 'the main action is on screen');
  await btn('Shoot the pilot').click();
  must(/waiting for an answer/.test(await page.locator('.showcard').innerText()), 'the pilot waits for its network');
  // Put it on the air, then watch three episodes.
  await page.evaluate(async () => {
    const src = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/game\/store\.ts/.test(n));
    const { useGame } = await import(src), s = useGame.getState().save, x = s.tv.shows[0];
    useGame.setState({ save: { ...s, tv: { ...s.tv, shows: [{ ...x, state: 'ordered', seasons: [{ ...x.seasons[0], order: 13, start: s.date.year * 52 + s.date.week - 1 }] }] } } });
  });
  for (let i = 0; i < 4; i++) { await btn(/^Next week$/i).click(); await page.waitForTimeout(250); }
  await btn('Shows').click();
  must(/M watching/.test(await page.locator('.showcard').innerText()) && await page.locator('.tvline rect').count() >= 3, 'viewers show week by week');
  await btn('Make it the last season').click();
  must(await btn('Carry on after all').count() === 1, 'the end can be planned');
  await page.screenshot({ path: out + 'shows-2-air.png' });
  // End it, bring it back, and order its film.
  await page.evaluate(async () => {
    const src = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/game\/store\.ts/.test(n));
    const { useGame } = await import(src), s = useGame.getState().save, x = s.tv.shows[0];
    useGame.setState({ save: { ...s, bookings: s.bookings.filter((b) => b.filmId !== x.id), tv: { ...s.tv, shows: [{ ...x, state: 'over', why: 'cancelled' }] } } });
  });
  await page.locator('.showsplit .namelink').first().click();
  await page.screenshot({ path: out + 'shows-4-past.png' });
  await btn(/^Order the film/).click();
  must(await btn(/^Order the film/).count() === 0, 'the film is ordered once');
  await page.getByLabel(/^Bring .* back on$/).selectOption({ index: 1 });
  await btn('Bring it back').click();
  must(await page.locator('.showcard').count() === 1, 'a dead show can come back');
  await btn('Finances').click();
  must(/Making shows/.test(await page.locator('body').innerText()), 'the books have lines for television');
  await page.screenshot({ path: out + 'shows-3-books.png' });
  // Everyone else's television: the ratings, May and the hub's chart.
  await btn('Shows').click();
  await page.getByRole('tab', { name: 'Ratings' }).click();
  must(await page.locator('.ratings .tvchart tbody tr').count() >= 5 && await page.locator('.ratings .h-table tbody tr').count() >= 20, 'rivals have shows and a chart');
  await page.screenshot({ path: out + 'shows-5-ratings.png' });
  await page.getByRole('tab', { name: 'May' }).click();
  must(await page.locator('.maytable tbody tr').count() >= 3 && await page.locator('.maytable .gone b').count() >= 1, 'May shows what each network decided');
  await page.screenshot({ path: out + 'shows-6-may.png' });
  await btn('Studio').first().click();
  await page.getByRole('tab', { name: 'Television' }).click();
  must(await page.locator('.hub-r .tvchart tbody tr').count() >= 5, 'the hub has the ratings beside the box office');
  await page.screenshot({ path: out + 'shows-7-hub.png' });
  console.log(errors.length ? errors.join('\n') : 'no errors');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
