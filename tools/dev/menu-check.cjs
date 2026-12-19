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
  console.log('menu:', items.join(' | '));
  await page.screenshot({ path: out + 'menu-1-main.png' });
  for (const [btn, sel, shot] of [['Options', '.options', 'menu-2-options'], ['Credits', '.credits', 'menu-3-credits'], ['Mods', 'text=Load order', 'menu-4-mods'], ['Load Game', 'text=Load game', 'menu-5-load']]) {
    await page.click(`.mm-btn >> text=${btn}`);
    await page.waitForSelector(sel);
    await page.screenshot({ path: out + shot + '.png' });
    await page.click(btn === 'Options' ? 'text=Done' : 'text=Back to the menu');
  }
  await page.click('.mm-btn >> text=New Game');
  await page.screenshot({ path: out + 'menu-6-new.png' });
  await page.locator('.studio.pickable').nth(2).click();
  await page.getByRole('button', { name: /^Run / }).click();
  await page.waitForSelector('.h-paper');
  await page.getByRole('button', { name: /Sim until/ }).click();
  await page.waitForTimeout(400);
  const ledger = await page.locator('.h-ledger').innerText();
  await page.keyboard.press('Escape');
  await page.waitForSelector('.game-menu');
  await page.screenshot({ path: out + 'menu-7-ingame.png' });
  await page.click('.game-menu >> text=Main menu');
  await page.waitForSelector('.main-menu');
  const card = await page.locator('.mm-card').innerText();
  console.log('continue card:', card.replace(/\n/g, ' · '));
  await page.click('.mm-btn >> text=Continue');
  await page.waitForSelector('.h-paper');
  const after = await page.locator('.h-ledger').innerText();
  console.log('same ledger after Main menu → Continue:', ledger === after);
  console.log(errors.length ? errors.join('\n') : 'no errors');
  if (errors.length || ledger !== after) process.exitCode = 1;
  await browser.close();
})();
