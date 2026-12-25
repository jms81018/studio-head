const { chromium } = require('playwright');
// Asking for a number of episodes, the answer, another network, and a goodbye season, in a browser.
//   node tools/dev/episodes-check.cjs [url] [screenshot folder]
const url = (process.argv[2] ?? 'http://localhost:5173/') + '?set=tv.asks.enabled=true&set=tv.farewell.enabled=true&set=tv.backNine.enabled=true';
const out = (process.argv[3] ?? 'reports/screens') + '/';
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: Number(process.env.SCALE ?? 1) });
  page.setDefaultTimeout(10000);
  const errors = [], must = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) errors.push(what); };
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const btn = (name) => page.getByRole('button', { name }), card = page.locator('.showcard');
  /** Puts the only show in a given state. */
  const put = (kind) => page.evaluate(async (k) => {
    const src = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/game\/store\.ts/.test(n));
    const { useGame } = await import(src), s = useGame.getState().save, x = s.tv.shows[0], now = s.date.year * 52 + s.date.week - 1;
    const over = k === 'haggle' ? { state: 'ordered', ask: 10, seasons: [{ ...x.seasons[0], order: 13, full: 22, asked: 10, start: now + 20 }] }
      : { state: 'passed', trying: undefined, made: 66, farewell: { order: 11, week: now + 4 }, seasons: [1, 2, 3].map((n) => ({ ...x.seasons[0], n, order: 22, start: now - 60, level: [0.6], asked: undefined, full: undefined })) };
    useGame.setState({ save: { ...s, tv: { ...s.tv, shows: [{ ...x, ...over }] } } });
  }, kind);
  await page.goto(url);
  await btn('New Game').click();
  await page.locator('.studio.pickable').first().click();
  await btn(/^Run /).click();
  await page.waitForSelector('.hub', { timeout: 120000 });
  await btn('Shows').click();
  await btn('Make a pilot').click();
  for (let i = 0; i < 3; i++) await page.locator('.pilotcast tbody tr').nth(i).click();
  await page.getByLabel(/^Ask for/).selectOption('10');
  must(/an episode costs \+\d+%.*quality about \+/.test(await page.locator('.pilotform').innerText()), 'the form says what ten episodes would do');
  const shoot = btn('Shoot the pilot');
  const at = await shoot.boundingBox();
  must(at.y + at.height < 668, 'the main action is on screen');
  await page.screenshot({ path: out + 'episodes-1-ask.png' });
  await shoot.click();
  must(await card.getByLabel(/^Ask for/).inputValue() === '10', 'the show remembers what we asked for');
  await put('haggle');
  must(/We asked for 10, they ordered 13/.test(await card.innerText()), 'a different answer is spelled out');
  await page.screenshot({ path: out + 'episodes-2-answer.png' });
  await page.getByLabel(/^Ask another network about/).selectOption({ index: 1 });
  await btn('Ask for 10').click();
  must(/stands meanwhile/.test(await card.innerText()), 'their order stands while another network thinks');
  for (let i = 0; i < 3; i++) { await btn(/^Next week$/i).click(); await page.waitForTimeout(250); }
  await btn('Shows').click();
  must(!/turned down|cancelled/.test(await card.innerText()) && !/stands meanwhile/.test(await card.innerText()), 'whatever they say, the show goes on');
  await put('goodbye');
  await page.screenshot({ path: out + 'episodes-3-goodbye.png' });
  await btn(/^Take 11 last episodes/).click();
  must(await btn('Carry on after all').count() === 1 && /Season 4/.test(await card.innerText()), 'the goodbye season is ordered, and is the last');
  await browser.close();
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
  console.log('Episodes and goodbyes: asked, answered, taken elsewhere, ended, no errors.');
})().catch((e) => { console.error(e); process.exit(1); });
