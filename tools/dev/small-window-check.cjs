// At 1280x720: every in-tray message shows its buttons whole, and casting shows enough actors without scrolling.
// Usage: npm run dev, then: node tools/dev/small-window-check.cjs http://localhost:5173/ [screenshot dir]
const { chromium } = require('playwright');
const [url = 'http://localhost:5173/', out = '/tmp/'] = process.argv.slice(2);
const errors = [];
const must = (ok, what) => { console.log(ok ? 'ok   ' : 'FAIL ', what); if (!ok) errors.push(what); };
(async () => {
  const browser = await chromium.launch();
  const play = async (query, name, minRows, weeks) => {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('dialog', (d) => d.accept());
    const btn = (n) => page.getByRole('button', { name: n });
    await page.goto(url + query);
    await btn('New Game').click();
    await page.locator('.studio.pickable', { hasText: /major/i }).first().click();
    await btn(/^Run /).click();
    await page.waitForSelector('.ourfilms');
    await btn('Greenlight a film').first().click();
    await page.click('.pitch >> nth=0'); await btn(/Buy the script/).click();
    await page.click('table.pick tbody tr:not(.dim) >> nth=0'); await btn(/Cast the film/).click();
    await page.waitForSelector('.part');
    const rows = await page.evaluate(() => {
      const foot = document.querySelector('.h-greenlight .next').getBoundingClientRect().top;
      return [...document.querySelectorAll('table.pick tbody tr')].filter((r) => { const b = r.getBoundingClientRect(); return b.top > 0 && b.bottom <= foot; }).length;
    });
    must(rows >= minRows, `${name}: ${rows} actors on screen before scrolling (${await page.locator('.part').count()} parts)`);
    await page.screenshot({ path: `${out}small-${name}.png` });
    if (weeks) {
      await btn('Cast the rest').click(); await btn(/Keep all/).click(); await btn(/Into production/).click(); await btn(/Plan the release/).click();
      await page.locator('.cal').nth(3).click(); await btn(/^Greenlight$/).click();
      let seen = 0; const cut = new Set();
      for (let w = 0; w < weeks; w++) {
        await page.waitForSelector('.hub, .ev-next, .event');
        const memos = page.locator('.h-tray .item.todo');
        for (let i = 0; i < Math.min(4, await memos.count()); i++) {
          await memos.nth(i).click(); seen++;
          const bad = await page.evaluate(() => { const r = document.querySelector('.h-tray .read'), s = r.querySelector('.h-stamps'); if (!s) return false; const b = s.getBoundingClientRect(), p = r.getBoundingClientRect(); return s.scrollHeight > s.clientHeight + 1 || b.bottom > p.bottom + 1 || r.querySelector('.read-text').clientHeight < 50; });
          if (bad) { cut.add(await page.locator('.h-tray .read .subj').innerText()); await page.screenshot({ path: `${out}small-tray-cut.png` }); }
          else if (seen % 5 === 1) await page.screenshot({ path: `${out}small-tray.png` });
        }
        await btn('Next week').click(); await page.waitForTimeout(150);
        const close = page.getByRole('button', { name: /Back to the (hub|office)|Skip|Close/ }); if (await close.count()) await close.first().click().catch(() => {});
      }
      must(seen > 3, `${seen} messages with something to answer looked at`);
      must(!cut.size, `their buttons are whole${cut.size ? ': ' + [...cut].join(' | ') : ''}`);
    }
    await page.context().close();
  };
  const big = JSON.stringify([{ below: 99, coLead: [1, 2], supporting: [4, 4], ensemble: [4, 6], cameo: [1, 2] }]);
  await Promise.all([play('', 'casting', 7, 14), play(`?set=casting.rivalCasts=false&set=casting.sizes=${encodeURIComponent(big)}`, 'casting-event', 4, 0)]);
  await browser.close();
  console.log('errors:', errors.length ? errors.join(' | ') : 'none');
  process.exit(errors.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
