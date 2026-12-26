// Drives the casting screen on an event-size cast for every script (dev server only: ?set=…; rivals keep small
// casts, or they would book the whole town): parts with characters, a locked
// pick, "Cast the rest" within a budget, a swap, keep, and greenlight.
// Usage: npm run dev, then: node tools/dev/casting-check.cjs http://localhost:5173/ [screenshot dir]
const { chromium } = require('playwright');
const [url = 'http://localhost:5173/', out = '/tmp/'] = process.argv.slice(2);
const errors = [];
const must = (ok, what) => { console.log(ok ? 'ok   ' : 'FAIL ', what); if (!ok) errors.push(what); };
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', (d) => d.accept());
  const btn = (name) => page.getByRole('button', { name });
  const big = JSON.stringify([{ below: 99, coLead: [1, 2], supporting: [4, 4], ensemble: [4, 6], cameo: [1, 2] }]);
  await page.goto(`${url}?set=casting.rivalCasts=false&set=casting.sizes=${encodeURIComponent(big)}`);
  await btn('New Game').click();
  await page.locator('.studio.pickable', { hasText: /major/i }).first().click();
  await btn(/^Run /).click();
  await page.waitForSelector('.ourfilms');
  await page.keyboard.press('3'); await btn('Greenlight a film').first().click();
  await page.click('.pitch >> nth=0'); await btn(/Buy the script/).click();
  await page.click('table.pick tbody tr:not(.dim) >> nth=0'); await btn(/Cast the film/).click();
  await page.waitForSelector('.part');
  const parts = await page.locator('.part').count();
  must(parts >= 10, `an event film has ${parts} parts`);
  must((await page.locator('.part .part-name').allInnerTexts()).every((t) => t.trim().length > 1), 'every part has a named character');
  await page.screenshot({ path: out + 'cast-1-open.png', fullPage: false });
  await page.locator('table.pick tbody tr:not(.dim):not(.sel)').first().click();
  const lead = await page.locator('.part').first().locator('.part-who > b:not(.part-fee)').innerText();
  await btn('Cast the rest').click();
  const sugg = await page.locator('.part.sugg').count();
  must(sugg >= 8, `the casting director suggested ${sugg} people`);
  must(await page.locator('.part').first().locator('.part-who > b:not(.part-fee)').innerText() === lead, 'my lead stayed locked');
  must(await btn(/Into production/).isDisabled(), "can't go on while picks are only suggestions");
  await page.screenshot({ path: out + 'cast-2-draft.png', fullPage: false });
  const cash = async () => { const t = await page.locator('.castrest-act .sub').innerText(); const m = t.match(/\$([\d.]+)([KM])/); return Number(m[1]) * (m[2] === 'M' ? 1000 : 1); };
  const slider = page.getByLabel('Budget for the open parts');
  // Asking again brings different people.
  const names = () => page.locator('.part.sugg .part-who > b:not(.part-fee)').allInnerTexts();
  const first = await names();
  await btn('Suggest again').click();
  const second = await names();
  must(second.length === first.length && second.filter((n) => first.includes(n)).length <= 1, 'Suggest again brings different people');
  const style = page.getByLabel('Casting style');
  must(await style.inputValue() === 'balanced', 'Balanced is the default style');
  const costs = {};
  for (const s of ['rising', 'balanced', 'character', 'stars']) { await style.selectOption(s); costs[s] = await cash(); await page.screenshot({ path: out + 'cast-style-' + s + '.png' }); }
  must(costs.stars >= costs.balanced && costs.rising <= costs.balanced * 1.1, `styles cost what they say: ${JSON.stringify(costs)}`);
  const alone = await cash();
  await slider.press('End');
  must(await cash() === alone, "a bigger budget isn't spent just because it's there");
  await slider.press('Home');
  const least = await cash();
  must(least < alone, 'a smaller budget picks a cheaper cast');
  // Swap one suggestion by hand.
  await page.locator('.part.sugg').nth(1).click();
  await page.locator('table.pick tbody tr:not(.dim):not(.sel)').nth(3).click();
  must(await page.locator('.part.done').count() === 2, 'the swapped part is mine now');
  await btn(/Keep all/).click();
  must(await page.locator('.part.sugg').count() === 0, 'keeping all leaves no suggestions');
  await btn(/Into production/).click();
  await btn(/Plan the release/).click();
  await page.locator('.cal').nth(3).click();
  await btn(/^Greenlight$/).click();
  await page.waitForSelector('.hub');
  must(await page.locator('.ourfilms tr.film', { has: page.locator('.h-sched') }).count() === 1, 'the film is greenlit');
  console.log('errors:', errors.length ? errors.join(' | ') : 'none');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
