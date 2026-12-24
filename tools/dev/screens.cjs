const { chromium, _electron } = require('playwright');
const fs = require('fs');
const path = require('path');
const repo = path.resolve(__dirname, '..', '..');
const home = process.env.STUDIO_HEAD_HOME;
const only = process.env.SIZE; // e.g. 1440: just that width
// Every screen at two window sizes: takes a picture of each, and checks that nothing runs off the side, that the
// command bar is on screen, that the hub fits without scrolling, and that nothing banned from the look has crept in.
//   node tools/dev/screens.cjs [url] [screenshot folder] [scale] [weeks]     (needs npm run dev)
// With STUDIO_HEAD_HOME=<folder with Mods/> it drives the built desktop app instead, in the last universe listed on
// the New Game screen, so a private mod can be looked at without going near the repo. STUDIO=<name> picks the studio.
const url = process.argv[2] ?? 'http://localhost:5173/';
const out = (process.argv[3] ?? 'reports/screens') + '/';
const scale = Number(process.argv[4] ?? 1);
const weeks = Number(process.argv[5] ?? 26);
fs.mkdirSync(out, { recursive: true });

/** Runs in the page: what's wrong with this screen. */
const audit = (hub) => {
  const bad = new Set();
  const W = innerWidth, H = innerHeight;
  for (const el of document.querySelectorAll('.app *')) {
    if (el.closest('.h-poster, svg, .h-wire')) continue;
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    if (!r.width || s.visibility === 'hidden') continue;
    const name = el.tagName.toLowerCase() + '.' + String(el.className).trim().replace(/\s+/g, '.');
    if (s.boxShadow !== 'none' || s.textShadow !== 'none') bad.add(`shadow ${name}`);
    if (/gradient/.test(s.backgroundImage)) bad.add(`gradient ${name}`);
    if (parseFloat(s.borderRadius) > 0 && s.appearance === 'none') bad.add(`rounded ${name}`);
    if (!el.closest('.fill') && (s.rotate !== 'none' || /matrix\((?!1, 0, 0, 1)/.test(s.transform))) bad.add(`tilt ${name}`);
    if (r.right > W + 2 && !el.closest('.tablewrap, .well, .scroll, .h-scrollbox')) bad.add(`off the side ${name} ${Math.round(r.right - W)}px`);
  }
  // Names from the data files (leakRisk, action_hero) mean nothing to a player. Editor ids and file paths sit in <code>.
  const texts = document.createTreeWalker(document.querySelector('.app'), NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const el = texts.currentNode.parentElement, raw = /\b[a-z]{2,}(?:_[a-z]+)+\b|\b[a-z]{3,}[A-Z][a-z]{2,}/.exec(texts.currentNode.nodeValue);
    if (raw && !el.closest('code, script, style, svg') && el.getBoundingClientRect().width) bad.add(`internal label "${raw[0]}"`);
  }
  const cmd = document.querySelector('.cmd');
  if (cmd) {
    if (cmd.getBoundingClientRect().bottom > H + 1) bad.add('command bar off screen');
    for (const b of cmd.querySelectorAll('button')) if (b.scrollWidth > b.clientWidth + 2) bad.add(`button cut short: ${b.innerText}`);
  }
  const wire = document.querySelector('.h-wire'), tools = document.querySelector('.tb-tools nav');
  if (wire && tools && wire.getBoundingClientRect().right > tools.getBoundingClientRect().left + 1) bad.add('headline runs under the toolbar');
  const main = document.querySelector('.app main');
  for (const t of document.querySelectorAll('.tablewrap')) if (t.scrollWidth > t.clientWidth + 2) bad.add(`table wider than its panel: ${t.scrollWidth - t.clientWidth}px`);
  if (hub && main.scrollHeight > main.clientHeight + 2) bad.add(`has to scroll: ${main.scrollHeight - main.clientHeight}px`);
  return [...bad].slice(0, 12);
};

(async () => {
  const browser = home ? null : await chromium.launch();
  let wrong = 0;
  const walk = async (w, h, part) => {
    let app, page;
    if (home) {
      // Its own home, so two walks don't share saves; the mods are the real ones.
      const own = fs.mkdtempSync(path.join(require('os').tmpdir(), 'studio-head-screens-'));
      fs.symlinkSync(path.join(home, 'Mods'), path.join(own, 'Mods'));
      app = await _electron.launch({ executablePath: require(path.join(repo, 'node_modules', 'electron')), args: [repo, '--no-sandbox', `--force-device-scale-factor=${scale}`], cwd: repo, env: { ...process.env, STUDIO_HEAD_HOME: own } });
      page = await app.firstWindow(); await page.setViewportSize({ width: w, height: h });
    } else page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale })).newPage();
    const close = () => (app ? app.close() : page.context().close());
    page.setDefaultTimeout(20000);
    const log = (t) => { wrong++; console.log(`${w}: ${t}`); };
    page.on('pageerror', (e) => log(`error ${e.message}`));
    page.on('dialog', (d) => d.accept());
    const look = async (name, fits = false) => {
      await page.mouse.move(0, 0); await page.waitForTimeout(250);
      await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect.getTiming().iterations === Infinity), null, { timeout: 4000 }).catch(() => {});
      await page.screenshot({ path: `${out}${w}-${name}.png` });
      const bad = await page.evaluate(audit, fits);
      if (bad.length) log(`${name}: ${bad.join('; ')}`);
    };
    const step = async (name, fn, fits) => { try { await fn(); await look(name, fits); } catch (e) { log(`${name}: ${e.message.split('\n').slice(0, 3).join(' ')}`); } };
    const btn = (name) => page.getByRole('button', { name }).first();
    const go = (t) => page.locator('.cmd nav button', { hasText: t }).click();
    const tool = (t) => page.locator('.tb-tools nav button', { hasText: t }).click();
    const menu = (t) => page.click(`.mm-btn >> text=${t}`);
    const back = () => page.click('text=Back to the menu');
    if (!home) await page.goto(url);
    await page.waitForSelector('.main-menu', { timeout: 60000 });
    if (part === 'menus') {
    await look('menu');
    for (const [n, t, close] of [['mods', 'Mods'], ['options', 'Options', 'Done'], ['load', 'Load Game'], ['credits', 'Credits'], ['pictures', 'Pictures'], ['editor', 'Database']]) {
      await step(n, async () => { await menu(t); if (n === 'editor') { await page.waitForSelector('.ed-list li button'); await page.locator('.ed-list li button').first().click(); } });
      if (close) await page.click(`text=${close}`); else await back();
    }
      await close(); return;
    }
    await step('new-game', () => menu('New Game'));
    if (home) { await page.locator('.ng-step').first().locator('input[type=radio]').last().click(); await page.waitForTimeout(1500); }
    await (process.env.STUDIO ? page.locator('.studio.pickable', { hasText: process.env.STUDIO }).first() : page.locator('.studio.pickable').nth(3)).click();
    await look('new-game-picked'); await btn(/^Run /).click();
    await page.waitForSelector('.hub', { timeout: 90000 });
    await step('hub-first', async () => {}, true);
    await tool('Greenlight');
    await step('greenlight-1-script', () => page.click('.pitch >> nth=0'));
    await step('greenlight-2-director', async () => { await btn(/Buy the script|Develop it/).click(); await page.click('table.pick tbody tr:not(.dim) >> nth=0'); });
    await step('greenlight-3-cast', async () => {
      await btn(/Cast the film/).click();
      for (let i = 0; i < await page.locator('.part').count(); i++) { await page.locator('.part').nth(i).click(); await page.locator('table.pick tbody tr:not(.dim):not(.sel)').first().click(); }
    });
    await step('greenlight-4-production', async () => { await btn(/Into production/).click(); });
    await step('greenlight-4b-story', async () => { await btn(/Book the story/).click(); await btn('Shocking').click(); });
    await step('greenlight-5-release', async () => { await btn(/Plan the release/).click(); await page.locator('.cal').nth(2).click(); });
    await step('hub-greenlit', async () => { await page.locator('.next').getByRole('button', { name: /Greenlight/ }).click(); await page.waitForSelector('.hub'); }, true);
    let campaign = false, openings = 0;
    const isOpening = () => page.locator('.ev').count();
    for (let i = 0; i < weeks && !openings; i++) {
      await page.locator('.cmd .week').click(); await page.waitForTimeout(150);
      openings += await isOpening();
      if (!campaign && i === 6) { campaign = true; await step('hub-week-6', async () => {}, true); await step('campaign', async () => { await page.locator('.ourfilms tr.film').first().locator('td').first().click(); await page.waitForSelector('.hype'); }); await go('Studio'); }
    }
    if (openings) {
      for (const [i, n] of ['friday', 'reviews', 'weekend', 'fallout'].entries()) {
        const skip = page.locator('.ev-actions button', { hasText: 'Skip ahead' });
        await step(`opening-${i + 1}-${n}`, async () => { if (await skip.count()) await skip.click(); else if (i === 3) await page.waitForTimeout(1800); });
        if (i < 3) await page.locator('.ev-actions .go').click();
      }
      await btn('Back to the office').click();
      await step('hub-opened', async () => {}, true);
      await step('hub-takeover', async () => { await page.evaluate(() => localStorage.removeItem('studio-head:seen-openings')); await page.reload(); await btn(/^Continue/).click(); await page.waitForSelector('.fight'); }, true);
      await page.locator('.fight button', { hasText: 'Close' }).click();
    } else log('no film opened');
    for (const [n, t] of [['talent', 'Talent'], ['projects', 'Projects'], ['industry', 'Industry'], ['finances', 'Finances'], ['board', 'Board'], ['calendar', 'Calendar'], ['news', 'News'], ['records', 'History'], ['database', 'Database']]) await step(n, () => go(t));
    await step('news-gossip', async () => { await go('News'); await page.locator('.ig-tabs button').nth(1).click(); });
    await step('news-sources', () => page.locator('.ig-tabs button').nth(2).click());
    await step('records-people', async () => { await go('History'); await page.locator('.ig-tabs button', { hasText: 'People' }).click(); });
    await step('records-earners', async () => { await go('History'); await page.locator('.ig-tabs button', { hasText: 'earners' }).click(); await page.getByRole('button', { name: 'Year before' }).click(); });
    await step('records-lineage', async () => { await go('History'); await page.locator('.ig-tabs button', { hasText: 'lineage' }).click(); });
    await step('studio-page', async () => { await go('Industry'); await page.locator('.industry .namelink').first().click(); });
    await step('talent-directors', async () => { await go('Talent'); await page.locator('.ig-tabs button', { hasText: 'Directors' }).click(); });
    await step('person', async () => { await page.locator('.ig-tabs button', { hasText: 'Actors' }).click(); await page.locator('.talent .namelink').first().click(); }, true);
    await step('agents', () => tool('Agents'));
    await step('commission', () => tool('Commission'));
    await step('game-menu', () => tool('Menu')); await page.keyboard.press('Escape');
    await step('results', async () => {
      await go('Studio');
      for (let i = 0; i < 24 && !(await page.locator('.ourfilms tr.done.link').count()); i++) { await page.locator('.cmd .week').click(); await page.waitForTimeout(150); if (await isOpening()) await btn('Back to the office').click(); }
      await page.locator('.ourfilms tr.done.link').first().click(); await page.waitForSelector('.ig-grid');
    });
    await close();
  };
  const sizes = [[1440, 900], [1280, 720]].filter(([w]) => !only || String(w) === only);
  await Promise.all(sizes.flatMap(([w, h]) => ['menus', 'game'].map((part) => walk(w, h, part))));
  console.log(wrong ? `${wrong} things to look at` : 'every screen is fine');
  if (wrong) process.exitCode = 1;
  await browser?.close();
})();
