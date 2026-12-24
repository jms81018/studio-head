const { chromium } = require('playwright');
// Browser check of what stories leave behind: promises and relationships on the Characters page, and bringing someone back from the dead.
// Needs the dev server (npm run dev).   node tools/dev/canon-check.cjs [url] [screenshot folder]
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
  page.on('dialog', (d) => d.accept());
  await page.goto(url);
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.locator('input[name=rights]').nth(1).check();
  await page.locator('.studio.pickable').first().click();
  await page.getByRole('button', { name: /^Run / }).click();
  await page.waitForSelector('.hub', { timeout: 120000 });
  // A history: Jack Harrow died in an earlier film that left a door open.
  await page.evaluate(async () => {
    const src = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/game\/store\.ts/.test(n));
    const { useGame } = await import(src);
    const s = useGame.getState(), week = s.save.date.year * 52;
    const [a, b] = ['base:character.jack_harrow', 'base:character.mara_voss'];
    useGame.setState({ save: { ...s.save,
      characters: { made: [], next: 1, events: [{ characterId: a, status: 'dead', week, filmId: 'p1', title: 'The Long Fall' }] },
      canon: { bonds: [{ a, b, kind: 'enemy', week, title: 'The Long Fall' }], promises: [{ id: 'p1', filmId: 'p1', title: 'The Long Fall', text: 'The door is left wide open', characters: [a, b], made: week, due: week + 208, state: 'open' }] } } });
    useGame.getState().setView({ kind: 'characters', characterId: a });
  });
  const text = await page.locator('.charpage').innerText();
  must(/dead since ‘The Long Fall’/.test(text), 'who died, and where');
  must(/Enemy of\s+Mara Voss/.test(text), 'where they stand with others');
  must(/Promises to audiences/i.test(text) && /door is left wide open/.test(text), 'the open promise');
  await page.screenshot({ path: out + 'canon-1-character.png' });
  await page.getByRole('button', { name: 'Greenlight a film' }).first().click();
  await page.locator('.pitch, .pitchcard, table.pick tbody tr, .offer').first().click();
  await page.getByRole('button', { name: /→/ }).last().click();
  await page.locator('table.pick tbody tr:not(.dim)').first().click();
  await page.locator('.next button.primary').click();
  await page.getByRole('button', { name: 'Change character' }).click();
  await page.locator('.charpick tbody tr', { hasText: 'Jack Harrow' }).getByRole('button').first().click();
  await page.getByRole('button', { name: 'Cast the rest', exact: true }).click();
  await page.locator('.part').first().click();
  await page.screenshot({ path: out + 'canon-0-cast.png' });
  must(/Fans are|Fans love/.test(await page.locator('.fansline').innerText()), 'fans on who plays a known character');
  must(/Continues\s+‘The Long Fall’/.test(await page.locator('body').innerText()), 'the sheet says it keeps the promise');
  await page.getByRole('button', { name: /^Keep all/ }).click();
  await page.locator('.next button.primary').click();
  await page.locator('.next button.primary').click();
  await page.waitForSelector('.st-card');
  const next = page.locator('.next button.primary');
  must(await next.isDisabled(), 'the dead can’t just turn up');
  await page.screenshot({ path: out + 'canon-2-dead.png' });
  await page.getByRole('button', { name: 'Bring them back' }).click();
  must(!(await next.isDisabled()), 'one press brings them back');
  must(/Jack Harrow walks back in/.test(await page.locator('.st-card').innerText()), 'and the story says how');
  await page.screenshot({ path: out + 'canon-3-back.png' });
  console.log(errors.length ? errors.join('\n') : 'no errors');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
