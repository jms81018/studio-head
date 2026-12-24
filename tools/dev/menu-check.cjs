const { chromium } = require('playwright');
// Browser check of the main menu: every menu screen opens, New Game starts a studio, the in-game
// menu saves and returns to the menu, and Continue brings the game back. Needs npm run dev.
//   node tools/dev/menu-check.cjs [url] [screenshot folder]
const url = process.argv[2] ?? 'http://localhost:5173/';
const out = (process.argv[3] ?? 'reports/screens') + '/';
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', (d) => d.accept());
  await page.goto(url);
  await page.waitForSelector('.main-menu');
  const items = await page.locator('.mm-btn').allInnerTexts();
  const small = async (tag) => { await page.setViewportSize({ width: 1280, height: 720 }); const r = await page.evaluate(() => [...document.querySelectorAll('.mm-btn, .mm-name, .marquee')].filter((e) => { const b = e.getBoundingClientRect(); return b.bottom > innerHeight || b.right > innerWidth || !b.width; }).length); if (r) errors.push(tag + ': ' + r + ' menu parts off screen at 1280x720'); await page.screenshot({ path: out + 'menu-small-' + tag + '.png' }); await page.setViewportSize({ width: 1440, height: 950 }); };
  await small('new');
  console.log('menu:', items.join(' | '));
  await page.screenshot({ path: out + 'menu-1-main.png' });
  for (const [btn, sel, shot] of [['Options', '.options', 'menu-2-options'], ['Credits', '.credits', 'menu-3-credits'], ['Mods', 'text=Load order', 'menu-4-mods'], ['Load Game', 'text=Load game', 'menu-5-load']]) {
    await page.click(`.mm-btn >> text=${btn}`);
    await page.waitForSelector(sel);
    await page.screenshot({ path: out + shot + '.png' });
    if (btn === 'Options') {
      await page.getByLabel(/High contrast/).check(); await page.getByLabel(/Before one of our films opens/).selectOption('2');
      if ((await page.evaluate(() => document.documentElement.dataset.contrast)) !== 'high') errors.push('high contrast did nothing');
      await page.screenshot({ path: out + 'menu-2b-contrast.png', fullPage: true });
      await page.getByLabel(/High contrast/).uncheck(); await page.getByLabel(/Before one of our films opens/).selectOption('0');
      if (!(await page.getByLabel(/Decisions on a film/).isChecked())) errors.push('decisions on a film do not stop the sim by default');
    }
    await page.click(btn === 'Options' ? 'text=Done' : 'text=Back to the menu');
  }
  await page.click('.mm-btn >> text=New Game');
  await page.screenshot({ path: out + 'menu-6-new.png' });
  await page.locator('.studio.pickable').nth(2).click();
  await page.getByRole('button', { name: /^Run / }).click();
  await page.waitForSelector('.hub');
  const when = () => page.locator('.tb-top, header').first().innerText(), before = await when();
  await page.keyboard.press('n'); await page.waitForTimeout(400);
  if ((await when()) === before) errors.push('the N key did not play a week');
  await page.getByRole('button', { name: /Sim until/ }).click();
  await page.waitForTimeout(400);
  const ledger = await page.locator('.tb-line').innerText();
  await page.keyboard.press('Escape');
  await page.waitForSelector('.game-menu');
  await page.screenshot({ path: out + 'menu-7-ingame.png' });
  await page.click('.game-menu >> text=Main menu');
  await page.waitForSelector('.main-menu');
  const card = await page.locator('.mm-card').innerText();
  console.log('continue card:', card.replace(/\n/g, ' · '));
  await small('continue');
  await page.screenshot({ path: out + 'menu-9-continue.png' });
  await page.click('.mm-btn >> text=Continue');
  await page.waitForSelector('.hub');
  const after = await page.locator('.tb-line').innerText();
  console.log('same ledger after Main menu → Continue:', ledger === after);
  // Save slots: several weeks of play keep three autosaves; a named save; a second game.
  for (let i = 0; i < 5; i++) { await page.getByRole('button', { name: 'Next week' }).click(); await page.waitForTimeout(250); }
  await page.keyboard.press('Escape');
  await page.click('.game-menu >> text=Save as…');
  await page.fill('.ask input', 'Before the big one');
  await page.click('.ask button[type=submit]');
  await page.waitForTimeout(600);
  await page.keyboard.press('Escape');
  await page.click('.game-menu >> text=Main menu');
  await page.click('.mm-btn >> text=New Game');
  await page.locator('.studio.pickable').nth(4).click();
  await page.getByRole('button', { name: /^Run / }).click();
  await page.waitForSelector('.hub');
  await page.keyboard.press('Escape');
  await page.click('.game-menu >> text=Load Game');
  await page.waitForSelector('.load-game');
  await page.waitForTimeout(400);
  const groups = await page.locator('.load-game').evaluateAll((els) => els.map((e) => ({
    game: e.querySelector('h2').innerText, rows: [...e.querySelectorAll('tbody tr')].map((r) => [...r.querySelectorAll('td')].slice(0, 5).map((c) => c.innerText).join(' | ')),
  })));
  for (const gr of groups) console.log(gr.game + ':\n  ' + gr.rows.join('\n  '));
  const first = groups.find((x) => /Lanternlight/i.test(x.game));
  const autos = first ? first.rows.filter((r) => r.startsWith('Autosave')).length : 0;
  const named = first ? first.rows.some((r) => r.startsWith('Before the big one')) : false;
  console.log('games listed:', groups.length, '| autosaves kept for the first game:', autos, '| named save:', named);
  await page.locator('.load-game tbody tr').first().click();
  await page.screenshot({ path: out + 'menu-8-load.png' });
  // Delete the named save.
  await page.locator('.load-game tr', { hasText: 'Before the big one' }).getByRole('button', { name: 'Delete' }).click();
  await page.waitForTimeout(300);
  const stillThere = await page.locator('.load-game tr', { hasText: 'Before the big one' }).count();
  console.log('named save deleted:', stillThere === 0);
  // Load the first game's newest autosave.
  await page.locator('.load-game', { hasText: 'Lanternlight' }).getByRole('button', { name: 'Load' }).first().click();
  await page.waitForSelector('.hub');
  console.log('loaded back into:', (await page.locator('.tb-studio').innerText()));
  const ok = groups.length === 2 && autos === 3 && named && stillThere === 0;
  await page.keyboard.press('Escape');
  await page.click('.game-menu >> text=Main menu');
  await page.waitForSelector('.mm-others button');
  await page.screenshot({ path: out + 'menu-10-two-games.png' });
  console.log(errors.length ? errors.join('\n') : 'no errors');
  if (errors.length || ledger !== after || !ok) process.exitCode = 1;
  await browser.close();
})();
