const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
// Browser check of a studio's own planned films, with an invented universe: the slate it inherits, a project opened with its
// people attached, renamed and greenlit, another passed on, and a finished film shelved.
//   node tools/dev/own-films-check.cjs [url] [screenshot folder]   (needs npm run dev)
const url = process.argv[2] ?? 'http://localhost:5173/';
const out = (process.argv[3] ?? 'reports/screens') + '/';
fs.mkdirSync(out, { recursive: true });
const read = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, '../../packs/base', f + '.json'), 'utf8'));
const alt = (v) => JSON.parse(JSON.stringify(v).replace(/base:(actor|director|studio|film)\./g, 'alt:$1.'));
const people = (f, tag) => alt(read(f)).map((p, i) => ({ ...p, name: { first: tag, last: 'Number' + i }, bio: '', portrait: undefined, birthYear: p.birthYear + 23, debutYear: p.debutYear + 23, ext: {} }));
const files = {
  'pack.json': { id: 'alt', name: 'Alternative Universe', version: '1.0.0', formatVersion: 1, description: 'A test universe.', dependencies: ['base'], universe: { startYear: 2008, rollHidden: true } },
  'actors.json': people('actors', 'Actora'), 'directors.json': people('directors', 'Directa'),
  'studios.json': alt(read('studios')).map((s, i) => ({ ...s, name: 'Altstudio ' + i, shortName: 'Alt ' + i, bio: '', ext: {} })),
  'films.json': alt(read('films')).map((f, i) => ({ id: f.id, title: 'Altfilm ' + i, year: f.year + 23, week: f.week, studioId: f.studioId, genre: f.genre, rating: f.rating, budget: f.budget, gross: f.gross, criticScore: f.criticScore, audienceScore: f.audienceScore, credits: f.credits.map((c) => ({ personId: c.personId, role: c.role })) })),
};
const studio0 = files['studios.json'][0].id;
const film = (n, year, week) => ({ id: 'alt:film.own' + n, title: 'Ownfilm ' + n, studioId: studio0, year, week, genre: 'base:genre.comedy', budget: 9e6,
  credits: [{ name: 'Starra Lead' + n, role: 'lead', gender: 'female', birthYear: 1972 }, { name: 'Second Player' + n, role: 'supporting' }, { name: 'Helma Chair' + n, role: 'director' }] });
files['planned_films.json'] = [film(1, 2008, 12), film(2, 2008, 20), film(3, 2008, 48), film(4, 2008, 50),
  ...Array.from({ length: 30 }, (_, i) => ({ ...film(10 + i, 2009, 2 + i), studioId: files['studios.json'][1].id }))];
const text = Object.fromEntries(Object.entries(files).map(([k, v]) => [k, JSON.stringify(v)]));
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const errors = [];
  const need = (ok, what) => { if (!ok) errors.push('failed: ' + what); };
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', (d) => d.accept());
  await page.goto(url + '?set=boxOffice.plannedFilms.enabled=true');
  await page.waitForSelector('.main-menu');
  await page.evaluate((f) => new Promise((ok, no) => {
    const r = indexedDB.open('studio-head-mods', 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('mods')) r.result.createObjectStore('mods', { keyPath: 'dir' }); };
    r.onerror = () => no(r.error);
    r.onsuccess = () => { const t = r.result.transaction('mods', 'readwrite'); t.objectStore('mods').put({ dir: 'alt', files: f, images: {} }); t.oncomplete = () => { r.result.close(); ok(); }; };
  }), text);
  await page.reload();
  await page.waitForSelector('.main-menu');
  await page.getByRole('button', { name: 'New Game' }).click();
  need(await page.locator('.year-pick').inputValue() === '1985', 'the base universe is the default');
  await page.getByText('Alternative Universe').click();
  await page.waitForFunction(() => document.querySelector('.year-pick')?.value === '2008', null, { timeout: 15000 });
  await page.locator('.studio.pickable', { hasText: 'Altstudio 0' }).first().click();
  await page.getByRole('button', { name: /^Run / }).click();
  await page.waitForSelector('.hub', { timeout: 15000 });
  const hub = await page.locator('.ourfilms').innerText();
  need(/Ownfilm 1(?!\d)/.test(hub) && /Ownfilm 2(?!\d)/.test(hub), 'the films already made are on the slate');
  need(/Our own, for/.test(hub) && /Ownfilm 3(?!\d)/.test(hub), 'later films are listed as ours');
  await page.screenshot({ path: out + 'own-hub.png' });
  // Open a project: director, cast and date come with it.
  await page.locator('.scripttable tr', { hasText: /Ownfilm 3(?!\d)/ }).click();
  await page.waitForSelector('.pitch.sel');
  const sheet = () => page.locator('.sheet').innerText();
  need(/Helma Chair3/.test(await sheet()) && /Starra Lead3/.test(await sheet()), 'its director and star are attached');
  await page.getByLabel('Title').fill('A Better Name');
  need(/A Better Name/.test(await sheet()), 'the new title is on the sheet');
  await page.screenshot({ path: out + 'own-pitch.png' });
  await page.getByRole('button', { name: /Develop it/ }).click();
  need(await page.locator('tr.sel', { hasText: 'Helma Chair3' }).count() === 1, 'the attached director is chosen');
  await page.getByRole('button', { name: /Cast the film/ }).click();
  need(await page.locator('.part.done').count() >= 2, 'the attached cast is in place');
  await page.screenshot({ path: out + 'own-cast.png' });
  // Fill whatever is open from the top of the list.
  for (let i = 0; i < 16 && await page.locator('.next .primary').isDisabled(); i++) await page.locator('table.pick tbody tr:not(.busy):not(.sel):not(.dim)').nth(i).click();
  await page.getByRole('button', { name: /Into production/ }).click();
  await page.getByRole('button', { name: /Plan the release/ }).click();
  need(await page.locator('.cal.on').count() === 1, 'its own date is picked');
  await page.screenshot({ path: out + 'own-release.png' });
  await page.locator('.next .primary').click();
  await page.waitForSelector('.ourfilms');
  need(/A Better Name/.test(await page.locator('.ourfilms').innerText()), 'the renamed film is in production');
  await page.getByRole('button', { name: /Projects/ }).first().click();
  await page.locator('tr.ownplan', { hasText: /Ownfilm 4(?!\d)/ }).getByRole('button', { name: 'Pass' }).click();
  need(await page.getByText(/Ownfilm 4(?!\d)/).count() === 0, 'a project passed on is gone');
  need(/Ownfilm 4(?!\d)/.test(await page.evaluate(() => document.body.innerText)) === false, 'and stays gone');
  // Bid for a rival's film and hear a week later.
  for (let i = 0; i < 4 && !await page.locator('table.bids').count(); i++) { await page.getByRole('button', { name: /^Next week$/i }).click(); await page.waitForTimeout(150); }
  const row = page.locator('table.bids tbody tr').first();
  const wanted = (await row.locator('b').first().innerText()).trim();
  await row.getByRole('button', { name: /^Over/ }).click();
  need(await page.locator('table.bids button.on').count() === 1, 'the offer is marked');
  await page.screenshot({ path: out + 'own-bids.png' });
  await page.getByRole('button', { name: /^Next week$/i }).click();
  await page.waitForTimeout(200);
  await page.getByRole('button', { name: /Studio/ }).first().click();
  need(new RegExp(`(‘${wanted}’ is ours|No deal on ‘${wanted}’)`).test(await page.locator('body').innerText()), 'the answer is in the in-tray');
  await page.getByRole('button', { name: /Projects/ }).first().click();
  // Shelve a finished film.
  await page.locator('tr', { hasText: /Ownfilm 2(?!\d)/ }).first().click();
  await page.getByRole('button', { name: /Shelve this film/ }).click();
  await page.screenshot({ path: out + 'own-shelve.png' });
  await page.getByRole('button', { name: /Yes, shelve/ }).click();
  await page.waitForFunction(() => { const l = document.querySelector('.ourfilms'); return l && !/Ownfilm 2(?!\d)/.test(l.innerText); }, null, { timeout: 10000 }).catch(() => {});
  need(!/Ownfilm 2(?!\d)/.test(await page.locator('.ourfilms').innerText()), 'a shelved film leaves the slate');
  let opened = false;
  for (let i = 0; i < 14 && !opened; i++) { await page.getByRole('button', { name: /^Next week$/i }).click(); await page.waitForTimeout(100); opened = await page.locator('.ev-actions').count() > 0; }
  need(opened && await page.getByText(/Ownfilm 1(?!\d)/).count() > 0, 'an inherited film opens');
  console.log('bid on', wanted);
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
