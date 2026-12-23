const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
// Browser check of replacement universes, with an invented one built from the base pack's shape: choose it in New Game,
// start in its first year without a world build, see none of the base names, reload, and Continue back into it.
//   node tools/dev/universe-check.cjs [url] [screenshot folder]   (needs npm run dev)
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
const text = Object.fromEntries(Object.entries(files).map(([k, v]) => [k, JSON.stringify(v)]));
const baseNames = [...read('actors'), ...read('directors')].map((p) => `${p.name.first} ${p.name.last}`).concat(read('studios').map((s) => s.shortName));
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const errors = [];
  const need = (ok, what) => { if (!ok) errors.push('failed: ' + what); };
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', (d) => d.accept());
  const clean = async (where) => { const t = (await page.locator('body').innerText()).toLowerCase(); const hit = baseNames.filter((n) => t.includes(n.toLowerCase())); need(!hit.length, `${where}: base names on screen: ${hit.slice(0, 4).join(', ')}`); };
  await page.goto(url);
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
  await clean('New Game');
  await page.screenshot({ path: out + 'universe-new-game.png' });
  await page.locator('.studio.pickable').first().click();
  await page.getByRole('button', { name: /^Run / }).click();
  await page.waitForSelector('.hub', { timeout: 15000 });
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: /^Next week$/i }).click();
  await clean('the hub');
  for (const k of ['2', '4', '7', '8', '9']) { await page.keyboard.press(k); await page.waitForTimeout(250); await clean('page ' + k); }
  await page.waitForTimeout(800);
  await page.reload();
  await page.waitForFunction(() => document.querySelector('.mm-mods')?.textContent.includes('Alternative Universe'), null, { timeout: 15000 });
  await clean('the menu after a restart');
  await page.screenshot({ path: out + 'universe-menu.png' });
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.waitForSelector('.hub', { timeout: 15000 });
  await clean('the continued game');
  need(await page.getByText('2008').count(), 'the continued game is in 2008');
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
