const { chromium } = require('playwright');
// Browser check of links between shows and films (T2): characters in a pilot, a season's moments, the Universe page. TV and links are off by default; the check switches them on for itself.
// Needs the dev server (npm run dev).   node tools/dev/universe-check.cjs [url] [screenshot folder]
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
  await page.goto(url + '?set=tv.enabled=true&set=tv.links.enabled=true');
  await btn('New Game').click();
  await page.locator('.studio.pickable').first().click();
  await btn(/^Run /).click();
  await page.waitForSelector('.hub', { timeout: 120000 });
  await btn('Shows').click();
  await btn('Make a pilot').click();
  for (let i = 0; i < 3; i++) await page.locator('.pilotcast tbody tr').nth(i).click();
  // Characters we may use; without any, make one.
  let plays = page.getByLabel(/ plays /);
  if (await plays.first().locator('option').count() < 2) {
    await btn('Characters').click();
    await btn('Create').first().click();
    await page.locator('.charpage input[type=text], .charpage .mid input').first().fill('Checka Person');
    await page.locator('.charpage .mid button').last().click();
    await btn('Shows').click(); await btn('Make a pilot').click();
    for (let i = 0; i < 3; i++) await page.locator('.pilotcast tbody tr').nth(i).click();
    plays = page.getByLabel(/ plays /);
  }
  await plays.nth(1).selectOption({ index: 1 });
  await page.screenshot({ path: out + 'universe-1-pilot.png' });
  must((await btn('Shoot the pilot').boundingBox()).y < 690, 'the main action is on screen');
  await btn('Shoot the pilot').click();
  must(/ as /.test(await page.locator('.showcard').innerText()), 'the show says who plays whom');
  await page.evaluate(async () => {
    const src = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/game\/store\.ts/.test(n));
    const { useGame } = await import(src), s = useGame.getState().save, x = s.tv.shows[0];
    useGame.setState({ save: { ...s, tv: { ...s.tv, shows: [{ ...x, state: 'ordered', seasons: [{ ...x.seasons[0], order: 5, start: s.date.year * 52 + s.date.week - 1 }] }] } } });
  });
  const pick = page.getByLabel(/^Book a moment in/);
  await pick.selectOption({ label: 'End the season on an open question' });
  await btn('Book it').click();
  must(/Cliffhanger/.test(await page.locator('.moments').innerText()), 'a moment is booked');
  await pick.selectOption(await pick.locator('option', { hasText: / dies$/ }).first().getAttribute('value'));
  await btn('Book it').click();
  await page.screenshot({ path: out + 'universe-2-moments.png' });
  for (let i = 0; i < 7; i++) { await btn(/^Next week$/i).click(); await page.waitForTimeout(250); }
  await btn('Universe').click();
  const text = await page.locator('.universepage').innerText();
  must(/season 1/.test(text) && await page.locator('.unisplit tbody tr').count() > 1, 'films and seasons share one timeline');
  must(/open question/.test(text), 'the cliffhanger is waiting for an answer');
  must(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing runs off the side');
  await page.screenshot({ path: out + 'universe-3-page.png' });
  // Join two worlds, plan a phase.
  await btn('Join worlds').click();
  await page.getByLabel('Name of the universe').fill('Checked Universe');
  const boxes = page.locator('.joinlist input');
  must(await boxes.count() >= 2, 'there are worlds to join');
  await boxes.nth(0).check(); await boxes.nth(1).check();
  await btn('Join them').click();
  await page.getByLabel('Universe', { exact: true }).selectOption({ label: 'Checked Universe' });
  await btn('Start phase 1').click();
  await page.getByLabel('Working title').fill('The First One');
  await btn('Plan it').click();
  must(/The First One/.test(await page.locator('.phase').innerText()) && /an idea/.test(await page.locator('.phase').innerText()), 'a phase can be planned');
  await page.screenshot({ path: out + 'universe-4-phases.png' });
  await btn('Split off').first().click();
  must(await page.locator('.worldlist li').count() === 1, 'a world can go its own way');
  console.log(errors.length ? errors.join('\n') : 'no errors');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
