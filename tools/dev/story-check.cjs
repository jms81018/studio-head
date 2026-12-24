/* Browser check: booking the story, by hand and by quick fill, and that it is still there on the campaign page. */
const { chromium } = require('playwright');
const url = process.argv[2] ?? 'http://localhost:5173/', out = process.argv[3] ?? './';
(async () => {
  const b = await chromium.launch();
  const must = (ok, what) => { if (!ok) throw new Error(what); console.log('ok', what); };
  for (const [width, height] of [[1280, 720], [1440, 900]]) {
    const page = await b.newPage({ viewport: { width, height } });
    page.setDefaultTimeout(15000);
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    const btn = (n) => page.getByRole('button', { name: n });
    await page.goto(url); await btn('New Game').click(); await page.locator('.studio.pickable').first().click(); await btn(/^Run /).click(); await page.waitForSelector('.hub');
    await btn('Greenlight a film').first().click(); await page.click('.pitch >> nth=0'); await btn(/Buy the script/).click();
    await page.click('table.pick tbody tr:not(.dim) >> nth=0'); await btn(/Cast the film/).click();
    await btn('Cast the rest').click(); await btn(/Keep all/).click(); await btn(/Into production/).click(); await btn(/Book the story/).click();
    const lines = () => page.locator('.st-slot > div > b').allInnerTexts();
    const drafted = await lines();
    must(drafted.length >= 5, `${width}: the script arrives with ${drafted.length} moments`);
    must((await page.locator('.sheet').innerText()).includes('As written'), 'untouched story reads "As written"');
    await page.screenshot({ path: `${out}story-${width}-draft.png` });
    // Lock one, fill the rest twice.
    await page.locator('.st-lock').nth(0).click();
    await btn('Shocking').click(); const one = await lines();
    must(one[0] === drafted[0], 'a locked moment stays'); must(one.join() !== drafted.join(), 'quick fill changes the rest');
    // By hand: pick another climax and who is in it.
    await page.locator('.st-slot', { hasText: 'Climax' }).click();
    await page.locator('.st-beat:not(:disabled):not(.on)').nth(1).click();
    const who = page.locator('.st-edit select').last();
    if (await who.count()) { const before = await lines(); const v = await who.evaluate((s) => [...s.options].filter((o) => !o.selected && !o.disabled).map((o) => o.value)[0]); await who.selectOption(v); must((await lines()).join() !== before.join(), 'changing who changes the sentence'); }
    await page.screenshot({ path: `${out}story-${width}-booked.png` });
    must(await page.evaluate(() => { const f = document.querySelector('.h-greenlight .next').getBoundingClientRect(); return f.bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth; }), 'the buttons stay in view');
    // Whatever was booked, a problem blocks the way on; the script's own story never does.
    await btn('Back to the script').click(); must((await lines()).join() === drafted.join(), 'back to the script');
    await btn('Crowd-pleaser').click(); const booked = await lines();
    await btn(/Plan the release/).click();
    const go = btn(/^Greenlight$/); for (let i = 0; i < await page.locator('.cal').count(); i++) { await page.locator('.cal').nth(i).click(); if (await go.isEnabled()) break; }
    await go.click(); await page.waitForSelector('.hub'); await btn('Next week').click(); await page.waitForTimeout(300);
    await page.locator('.ourfilms tr.film').first().locator('td').first().click(); await page.waitForSelector('.st-read');
    const told = await page.locator('.st-read').innerText();
    must(booked.filter((l) => l !== 'Left to the script').every((l) => told.includes(l)), 'the campaign page tells the story as booked');
    await page.screenshot({ path: `${out}story-${width}-campaign.png` });
    must(errors.length === 0, `no page errors ${errors.join('; ')}`);
    await page.close();
  }
  // With stories counting (off by default): the forecast, the report after release, and the playbook.
  {
    const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
    page.setDefaultTimeout(15000);
    const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('dialog', (d) => d.accept());
    const btn = (n) => page.getByRole('button', { name: n });
    await page.goto(`${url}?set=story.score.enabled=true`); await btn('New Game').click(); await page.locator('.studio.pickable').first().click(); await btn(/^Run /).click(); await page.waitForSelector('.hub');
    await btn('Greenlight a film').first().click(); await page.click('.pitch >> nth=0'); await btn(/Buy the script/).click();
    await page.click('table.pick tbody tr:not(.dim) >> nth=0'); await btn(/Cast the film/).click();
    await btn('Cast the rest').click(); await btn(/Keep all/).click(); await btn(/Into production/).click(); await btn(/Book the story/).click();
    must((await page.locator('.st-count').innerText()).includes('The story as written'), 'the forecast starts at the story as written');
    must(await page.locator('.st-slot', { hasText: /strong|solid|weak/ }).count() >= 5, 'every moment has a forecast');
    await btn('Shocking').click();
    must(/than the script|as good as/.test(await page.locator('.st-count').innerText()), 'the forecast answers a change');
    must(await page.evaluate(() => document.querySelector('.h-greenlight .next').getBoundingClientRect().bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth), 'the buttons stay in view with the forecast');
    await page.screenshot({ path: `${out}story-scored-forecast.png` });
    await btn(/Plan the release/).click();
    const go = btn(/^Greenlight$/); for (let i = 0; i < await page.locator('.cal').count(); i++) { await page.locator('.cal').nth(i).click(); if (await go.isEnabled()) break; }
    await go.click(); await page.waitForSelector('.hub');
    for (let i = 0; i < 24 && !(await btn('Open the books').count()); i++) {
      await btn(/Sim until/).click(); await page.waitForTimeout(150);
      if (await page.locator('.ev').count()) await btn('Back to the office').click();
      if (await page.locator('.item.results').count()) await page.locator('.item.results').first().click();
    }
    await btn('Open the books').first().click(); await page.waitForSelector('.st-report');
    const told = await page.locator('.st-report').innerText();
    must(/Your version of the story: [+\u2212]?\d/.test(told) && /Landed|Missed|Did its job/.test(told) && !/[{}]|undefined/.test(told), 'the results say what each choice was worth');
    await page.locator('.st-report').scrollIntoViewIfNeeded(); await page.waitForTimeout(900);
    await page.screenshot({ path: `${out}story-scored-report.png` });
    await btn('Back to the office').click(); await page.locator('.cmd nav button', { hasText: 'History' }).click(); await btn('Playbook').click();
    must(/\d+ of \d+ found/.test(await page.locator('.two-up').innerText()), 'the playbook opens');
    await page.screenshot({ path: `${out}story-scored-playbook.png` });
    must(errors.length === 0, `no page errors ${errors.join('; ')}`); await page.close();
  }
  await b.close(); console.log('STORY CHECK PASSED');
})().catch((e) => { console.error(e.message); process.exit(1); });
