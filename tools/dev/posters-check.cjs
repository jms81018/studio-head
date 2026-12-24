const { chromium } = require('playwright');
// Poster thumbnails: once any film in the universe has a poster of its own, every list shows a picture for every film.
// It uses the base pack and gives one invented film a test picture, so it needs no real poster.
//   node tools/dev/posters-check.cjs [url] [screenshot folder]
const url = process.argv[2] ?? 'http://localhost:5173/';
const out = (process.argv[3] ?? 'reports/screens') + '/';
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('dialog', (d) => d.accept());
  const btn = (name) => page.getByRole('button', { name });
  const must = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) errors.push(what); };
  await page.goto(url);
  await btn('New Game').click();
  await page.locator('.studio.pickable').first().click();
  // One film has a poster of its own (a missing file: the lists only need to know there is one).
  await page.evaluate(async () => {
    const src = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/game\/store\.ts/.test(n));
    const { useGame } = await import(src);
    Object.values(useGame.getState().base.db.films)[0].poster = 'test/none.png';
  });
  await btn(/^Run /).click();
  await page.waitForSelector('.hub');
  // Every thumbnail on the screen: a picture, or the drawn poster.
  const all = async (what, least = 1) => {
    await page.waitForTimeout(700);
    const n = await page.evaluate(() => {
      const seen = [...document.querySelectorAll('.pthumb')].filter((e) => { const b = e.getBoundingClientRect(), y = b.top + b.height / 2, x = b.left + b.width / 2; return b.width && e.contains(document.elementFromPoint(x, y)) || (b.width && document.elementFromPoint(x, y) === e); });
      return { seen: seen.length, blank: seen.filter((e) => e.tagName !== 'IMG' && !e.querySelector('svg')).length };
    });
    must(n.seen >= least && n.blank === 0, `${what}: ${n.seen} thumbnails, none blank`);
  };
  for (let i = 0; i < 4; i++) { await btn(/^Next week$/i).click(); await page.waitForTimeout(150); if (await page.locator('.hub').count() === 0) await page.keyboard.press('1'); }
  await all('Weekend box office', 3);
  // A film in the making and one released, made from a rival's opening so no wizard is needed.
  const made = await page.evaluate(async () => {
    const src = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/game\/store\.ts/.test(n));
    const { useGame } = await import(src), s = useGame.getState(), r = s.world.films.at(-1), lead = r.credits.find((c) => c.role === 'lead')?.personId ?? Object.keys(s.base.db.actors)[0];
    const film = { title: 'A Test of Thumbnails', genre: r.genre, release: { year: r.year, week: r.week }, leadIds: [lead], directorId: Object.keys(s.base.db.directors)[0], criticScore: 60, audienceScore: 60, openingWeekend: 1e6, worldwide: 3e6, cost: 1e6, profit: 1e6, roi: 2, verdict: 'Hit', legacy: 1 };
    useGame.setState({ save: { ...s.save, films: [film] } });
    return film.title;
  });
  await page.keyboard.press('3');
  must((await page.locator('.h-sheet').innerText()).includes(made), 'our film is listed');
  await all('Projects');
  const nav = (n) => page.locator('button').filter({ hasText: new RegExp(`^${n}`) }).last().click();
  await nav('Calendar'); await all('Calendar', 5);
  await page.screenshot({ path: out + 'posters-calendar.png' });
  await nav('History'); await page.locator('button', { hasText: 'Worldwide' }).first().click(); await all('History, Worldwide', 5);
  await page.locator('button', { hasText: 'Our films' }).first().click(); await all('History, Our films');
  await page.screenshot({ path: out + 'posters-history.png' });
  console.log(errors.length ? errors.join('\n') : 'no errors');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
