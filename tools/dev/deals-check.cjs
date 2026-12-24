const { chromium } = require('playwright');
// Browser check of contracts: talks, a signed deal, a held date and the Deals page. Contracts are off by default, so the check switches them on for itself.
// Needs the dev server (npm run dev).   node tools/dev/deals-check.cjs [url] [screenshot folder]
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
  await page.route('**/config/balance.json*', async (route) => {
    const r = await route.fetch();
    const body = (await r.text()).replace(/(Deals for several films[\s\S]{0,700}?\\?"?enabled\\?"?:\s*)(false|!1)/, '$1true');
    await route.fulfill({ response: r, body });
  });
  await page.goto(url);
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.locator('.studio.pickable').first().click();
  await page.getByRole('button', { name: /^Run / }).click();
  await page.waitForSelector('.hub', { timeout: 120000 });
  await page.getByRole('button', { name: 'Talent', exact: true }).click();
  const box = page.locator('.dealbox');
  // Somebody no rival has signed.
  for (let i = 20; i < 40; i++) {
    await page.locator('table.talent tbody tr').nth(i).locator('button.namelink, .namelink').first().click();
    if (await box.getByRole('button', { name: 'Offer several films' }).isEnabled()) break;
    await page.getByRole('button', { name: 'Talent', exact: true }).click();
  }
  await box.getByRole('button', { name: 'Offer several films' }).click();
  const fee = box.locator('label', { hasText: 'First film' }).locator('input');
  const start = Number(await fee.inputValue());
  await fee.fill(String(Math.round(start * 0.8)));
  await box.getByRole('button', { name: 'Make the offer' }).click();
  must(/Not at that price/.test(await box.innerText()), 'a low offer is turned down, with what would do');
  await page.screenshot({ path: out + 'deals-1-talks.png' });
  await box.getByRole('button', { name: /^Use / }).click();
  await box.getByRole('button', { name: 'Make the offer' }).click();
  must(/signs for 3 films/.test(await box.innerText()), 'the asking price signs');
  await box.getByRole('button', { name: 'Hold', exact: true }).click();
  must(/Holding from/.test(await box.innerText()), 'a start date is held');
  await page.screenshot({ path: out + 'deals-2-signed.png' });
  await page.getByRole('button', { name: 'Talent', exact: true }).click();
  await page.getByRole('button', { name: /^Deals/ }).click();
  must(await page.locator('.h-page tbody tr').count() === 1, 'the Deals page lists it');
  await page.screenshot({ path: out + 'deals-3-page.png' });
  // A raise and a rival's offer, answered on the person's page.
  const store = (fn) => page.evaluate(`(async () => { const src = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\\/game\\/store\\.ts/.test(n)); const { useGame } = await import(src); return (${fn})(useGame); })()`);
  await store(`(u) => { const s = u.getState(), d = s.save.deals[0]; const week = d.signed + 10;
    u.setState({ save: { ...s.save, deals: [{ ...d, request: { fee: d.fee * 2, by: week }, offer: { studioId: Object.keys(s.base.db.studios).find((x) => x !== s.save.studioId), fee: d.fee * 2, by: week } }] } });
    s.setView({ kind: 'person', personId: d.personId }); }`);
  await page.getByRole('button', { name: 'Give the raise' }).click();
  must(await page.getByRole('button', { name: 'Give the raise' }).count() === 0, 'a raise is answered');
  await page.screenshot({ path: out + 'deals-4-offer.png' });
  await page.getByRole('button', { name: 'Let them go' }).click();
  must(/Going to /.test(await page.locator('.dealbox').innerText()), 'letting them go shows where they are headed');
  // Replace the lead of a film.
  const btn = (name) => page.getByRole('button', { name });
  await btn(/^Studio/).first().click();
  await page.click('.tb-tools button >> text=Greenlight a film'); await page.click('.pitch >> nth=0'); await btn(/Buy the script/).click();
  await page.click('table.pick tbody tr:not(.dim) >> nth=0'); await btn(/Cast the film/).click();
  const slots = await page.locator('.part').count();
  for (let i = 0; i < slots; i++) { await page.locator('.part').nth(i).click(); await page.locator('table.pick tbody tr:not(.dim):not(.sel)').first().click(); }
  await btn(/Into production/).click(); await btn(/Plan the release/).click();
  const cals = page.locator('.cal');
  for (let i = 0; i < await cals.count(); i++) { await cals.nth(i).click(); if (await btn(/^Greenlight$/).isEnabled()) break; }
  await btn(/^Greenlight$/).click();
  await page.waitForSelector('.hub');
  await page.locator('.ourfilms tr.film', { has: page.locator('.h-sched') }).first().click();
  await page.getByLabel('Who leaves').selectOption({ index: 2 });
  await page.getByLabel('Who steps in').selectOption({ index: 1 });
  await page.getByLabel('Who steps in').scrollIntoViewIfNeeded();
  await page.screenshot({ path: out + 'deals-5-replace.png' });
  await btn(/^Replace /).click();
  must((await store('(u) => u.getState().save.inbox.some((m) => /takes over from/.test(m.title))')) === true, 'someone is replaced, with a memo');
  console.log(errors.length ? errors.join('\n') : 'no errors');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
