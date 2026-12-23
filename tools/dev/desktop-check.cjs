// Drives the real desktop app (Electron) end to end, against a throwaway "Studio Head" folder:
//   - a good mod (the Director's Cut example plus a portrait image) and a broken mod in Mods/
//   - checks the Mods screen lists the good mod and shows the broken one's error, with no crash
//   - checks the mod portrait is served from the mods folder
//   - starts a studio and checks the autosave lands in Saves/ as a gzipped file
//   - checks the Saves/Mods folder buttons are there
// Run with: npm run test:desktop   (builds first). Needs no Steam.
// Usage: node tools/dev/desktop-check.cjs [screenshot dir]
const { _electron: electron } = require('playwright');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');

const repo = path.resolve(__dirname, '..', '..');
// STUDIO_HEAD_EXE=<packaged app binary> checks a packaged build instead of the dev copy.
const packaged = process.env.STUDIO_HEAD_EXE;
const executablePath = packaged || require(path.join(repo, 'node_modules', 'electron')); // the Electron binary
const shots = process.argv[2];
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-head-desktop-'));
const mods = path.join(home, 'Mods');
const saves = path.join(home, 'Saves');

function setupMods() {
  fs.mkdirSync(mods, { recursive: true });
  fs.cpSync(path.join(repo, 'examples/mods/director-cut'), path.join(mods, 'director-cut'), { recursive: true });
  // a portrait for Vera, from a tiny PNG
  const img = path.join(mods, 'director-cut', 'images', 'actors');
  fs.mkdirSync(img, { recursive: true });
  fs.writeFileSync(path.join(img, 'vera.png'), Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64'));
  const file = path.join(mods, 'director-cut', 'actors', 'newcomers.json');
  const actors = JSON.parse(fs.readFileSync(file, 'utf8'));
  actors[0].portrait = 'images/actors/vera.png';
  fs.writeFileSync(file, JSON.stringify(actors, null, 2));
  // a broken mod: pack.json is cut off
  fs.mkdirSync(path.join(mods, 'broken-mod'));
  fs.writeFileSync(path.join(mods, 'broken-mod', 'pack.json'), '{ "id": "broken_mod", "name": ');
}

/** One hash over every file (and its modification time) under a folder. */
function fingerprint(root) {
  const h = require('crypto').createHash('sha256');
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else h.update(full).update(fs.readFileSync(full)).update(String(fs.statSync(full).mtimeMs));
    }
  };
  walk(root);
  return h.digest('hex');
}
const fail = (msg) => { console.error('FAIL:', msg); process.exitCode = 1; };

(async () => {
  setupMods();
  const args = packaged ? [] : [repo];
  if (process.getuid && process.getuid() === 0) args.push('--no-sandbox');
  const app = await electron.launch({ executablePath, args, cwd: repo, env: { ...process.env, STUDIO_HEAD_HOME: home } });
  const errors = [];
  const win = await app.firstWindow();
  win.on('pageerror', (e) => errors.push(String(e)));
  // The 403 is the escape attempt below, refused on purpose.
  win.on('console', (m) => { if (m.type() === 'error' && !/status of 403/.test(m.text())) errors.push(m.text()); });
  await win.setViewportSize({ width: 1440, height: 900 }).catch(() => {});
  win.on('dialog', (d) => d.accept());
  await win.waitForSelector('text=Mods', { timeout: 30000 });

  const isDesktop = await win.evaluate(() => !!window.studioHead && window.studioHead.desktop);
  console.log('desktop bridge present:', isDesktop);
  if (!isDesktop) fail('window.studioHead missing');

  // The alert names the broken mod; the game still loaded.
  const alert = await win.locator('.mod-alert, .mm-alert').first().textContent().catch(() => '');
  console.log('alert:', (alert || '').trim());
  if (!/broken-mod/.test(alert || '')) fail('no alert naming the broken mod');

  // Mods screen
  await win.click('.mm-btn >> text=Mods');
  await win.waitForSelector('text=Load order');
  const modsText = await win.locator('main').innerText();
  const loaded = /Director's Cut \(example mod\)/.test(modsText) && /Mods\/director-cut/.test(modsText);
  const brokenShown = /Mods\/broken-mod › pack\.json: cannot read pack\.json/.test(modsText);
  const folderShown = modsText.includes(mods);
  console.log('mod loaded and listed:', loaded, '| broken mod error shown:', brokenShown, '| mods folder path shown:', folderShown);
  if (!loaded) fail('example mod not listed as loaded');
  if (!brokenShown) fail('broken mod error not shown');
  if (!folderShown) fail('mods folder path not shown');
  if (shots) await win.screenshot({ path: path.join(shots, 'desktop-mods.png') });
  await win.click('text=Back to the menu');

  // The mod's portrait is served from disk through the studio-mod:// protocol.
  const img = await win.evaluate(async () => {
    const r = await fetch('studio-mod://pack/director-cut/images/actors/vera.png');
    const escape = await fetch('studio-mod://pack/..%2FSaves/x').then((x) => x.status, () => 'blocked');
    return { ok: r.ok, type: r.headers.get('content-type'), bytes: (await r.arrayBuffer()).byteLength, escape };
  });
  console.log('mod image:', JSON.stringify(img));
  if (!img.ok || img.bytes < 50) fail('mod image not served');
  if (img.escape === 200) fail('protocol served a path outside the mods folder');

  // Pictures: import a file by name; it is written to Mods/my-pictures and served back.
  const png = Buffer.from(await win.evaluate(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 400; const x = c.getContext('2d'); x.fillStyle = '#2b6a9a'; x.fillRect(0, 0, 300, 400); return c.toDataURL('image/png').split(',')[1]; }), 'base64');
  await win.click('.mm-btn >> text=Pictures');
  await win.waitForSelector('.pictures .pic-list li');
  const who = await win.locator('.pic-list li span').first().innerText();
  const chooser = win.waitForEvent('filechooser');
  await win.click('text=Import files');
  await (await chooser).setFiles([{ name: `${who}.png`, mimeType: 'image/png', buffer: png }, { name: 'Nobody Atall.png', mimeType: 'image/png', buffer: png }]);
  await win.waitForSelector('.pic-report');
  const saved = fs.readdirSync(path.join(mods, 'my-pictures', 'images', 'people'));
  await win.click('text=Back to the menu');
  await win.waitForSelector('.main-menu');
  const served = await win.evaluate((f) => fetch(`studio-mod://pack/my-pictures/images/people/${f}`).then((r) => r.ok), saved[0]);
  console.log('picture saved for', who + ':', saved.join(', '), '| served:', served);
  if (saved.length !== 1 || !served) fail('picture not saved or not served');

  // Database: the mod's actor is there.
  await win.click('.mm-btn >> text=Database editor');
  await win.waitForSelector('.editor .ed-list', { timeout: 30000 });
  await win.fill('.ed-list input[type=search]', 'Lindgren');
  const hasVera = await win.locator('text=Lindgren').count();
  console.log('mod actor in database:', hasVera > 0);
  if (!hasVera) fail('mod actor missing from database');

  // Edit a base actor and save: the edit mod is written into the real Mods folder, and the
  // game's own packs are not touched.
  const baseBefore = fingerprint(path.join(repo, 'packs', 'base'));
  await win.fill('.ed-list input[type=search]', 'Cole');
  await win.click('.ed-list li button >> text=Cole Brannigan');
  const charisma = win.locator('.ed-field', { has: win.locator('.ed-label', { hasText: /^charisma/ }) }).locator('input');
  await charisma.fill('96');
  await win.click('button:has-text("Save mod")');
  await win.fill('.ask input', 'Desk Edits');
  await win.click('.ask button[type=submit]');
  await win.waitForSelector('.ed-note');
  console.log('editor:', await win.locator('.ed-note').innerText());
  const patchFile = path.join(mods, 'desk-edits', 'patches.json');
  const patches = fs.existsSync(patchFile) ? JSON.parse(fs.readFileSync(patchFile, 'utf8')) : [];
  console.log('edit mod on disk:', fs.existsSync(patchFile) ? fs.readdirSync(path.join(mods, 'desk-edits')).join(', ') : 'missing', '|', JSON.stringify(patches));
  if (patches[0]?.set?.['stats.charisma'] !== 96) fail('edit mod not written to the Mods folder');
  const baseAfter = fingerprint(path.join(repo, 'packs', 'base'));
  console.log('base pack untouched:', baseBefore === baseAfter);
  if (baseBefore !== baseAfter) fail('base pack changed');
  if (shots) await win.screenshot({ path: path.join(shots, 'desktop-editor.png') });

  await win.click('text=Back to the menu');

  // Folder buttons on the Load screen.
  await win.click('.mm-btn >> text=Load Game');
  const folderButtons = await win.locator('button', { hasText: /^(Saves|Mods) folder$/ }).count();
  console.log('folder buttons on the Load screen:', folderButtons);
  if (folderButtons !== 2) fail('folder buttons missing');
  await win.click('text=Back to the menu');

  // Start a studio from New Game; the autosave should land in Saves/.
  await win.click('.mm-btn >> text=New Game');
  await win.locator('.studio.pickable').first().click();
  const run = win.locator('button', { hasText: /^Run / }).first();
  await run.waitFor({ timeout: 15000 });
  await run.click();
  await win.waitForSelector('text=Sim until something needs me', { timeout: 30000 });
  await win.click('nav >> text=Menu');
  const menuItems = await win.locator('.game-menu .mm-btn').allInnerTexts();
  console.log('in-game menu:', menuItems.join(', '));
  if (!menuItems.some((t) => /^quit$/i.test(t))) fail('in-game menu has no Quit on desktop');
  // Save as… asks for a name in the game's own dialog (Electron has no window.prompt).
  await win.click('.game-menu >> text=Save as…');
  await win.fill('.ask input', 'Desk named');
  await win.click('.ask button[type=submit]');
  let named = '';
  for (let i = 0; i < 40 && !named; i++) {
    await win.waitForTimeout(250);
    named = (fs.existsSync(saves) ? fs.readdirSync(saves) : []).find((n) => /-n-.*\.shsave$/.test(n)) || '';
  }
  console.log('named save on desktop:', named || 'missing');
  if (!named) fail('Save as… wrote no file');
  // Saving closes the menu.
  if (await win.locator('.game-menu').count()) await win.keyboard.press('Escape');
  let saveFile = '';
  for (let i = 0; i < 40 && !saveFile; i++) {
    await win.waitForTimeout(250);
    saveFile = (fs.existsSync(saves) ? fs.readdirSync(saves) : []).find((n) => n.endsWith('.shsave')) || '';
  }
  if (!saveFile) fail('no save file written');
  else {
    const save = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(saves, saveFile))).toString('utf8'));
    const packIds = (save.packs || []).map((p) => p.id);
    console.log('save file:', saveFile, `${fs.statSync(path.join(saves, saveFile)).size} bytes`, '| label:', save.label, '| packs:', packIds.join(', '));
    if (!packIds.includes('director_cut')) fail('save does not record the mod');
  }
  await win.click('text=Next week');
  if (shots) await win.screenshot({ path: path.join(shots, 'desktop-hub.png') });

  // Restart: the game continues from the file on disk.
  await app.close();
  const app2 = await electron.launch({ executablePath, args, cwd: repo, env: { ...process.env, STUDIO_HEAD_HOME: home } });
  const win2 = await app2.firstWindow();
  win2.on('pageerror', (e) => errors.push(String(e)));
  const cont = win2.locator('button', { hasText: /^Continue$/ });
  await cont.waitFor({ timeout: 30000 });
  await cont.click();
  await win2.waitForSelector('text=Sim until something needs me', { timeout: 30000 });
  console.log('continued after restart: yes');
  await app2.close();

  console.log('errors:', errors.length ? errors.join('\n  ') : 'none');
  if (errors.length) fail('errors in the game window');
  fs.rmSync(home, { recursive: true, force: true });
  console.log(process.exitCode ? 'DESKTOP CHECK FAILED' : 'DESKTOP CHECK PASSED');
})().catch((e) => { console.error(e); process.exit(1); });
