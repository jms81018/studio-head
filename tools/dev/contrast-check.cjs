const { chromium } = require('playwright');
// Legibility check: opens the screens and measures every visible text against the background behind it
// (WCAG ratio: 4.5, or 3 for large text). Disabled controls are skipped. Needs npm run dev.
//   node tools/dev/contrast-check.cjs [url] [screenshot folder]
const url = process.argv[2] ?? 'http://localhost:5173/';
const out = (process.argv[3] ?? 'reports/screens') + '/';
require('fs').mkdirSync(out, { recursive: true });

const audit = () => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const rgba = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (f, b) => [0, 1, 2].map((i) => f[i] * f[3] + b[i] * (1 - f[3])).concat(1);
  const lum = (c) => { const [r, g, b] = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const bad = new Map();
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const t = w.currentNode.textContent.trim(); const el = w.currentNode.parentElement;
    if (!t || !el || el.closest('svg, script, style, option, .poster, :disabled, .dim, tr.future')) continue;
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    if (!r.width || !r.height || cs.visibility === 'hidden') continue;
    const layers = []; let image = false; let opacity = 1;
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e); opacity *= Number(s.opacity);
      const c = rgba(s.backgroundColor);
      if (c[3] > 0) layers.push(c);
      if (c[3] === 1) break;
      if (s.backgroundImage !== 'none') { image = true; break; }
    }
    if (image) continue; // text on a texture or gradient: looked at by eye
    let bg = [18, 20, 23, 1];
    for (const l of layers.reverse()) bg = over(l, bg);
    const fg0 = rgba(cs.color); fg0[3] *= opacity; const fg = over(fg0, bg);
    const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x); const ratio = (a + 0.05) / (b + 0.05);
    const px = parseFloat(cs.fontSize); const large = px >= 24 || (px >= 18.66 && Number(cs.fontWeight) >= 700);
    if (ratio < (large ? 3 : 4.5)) {
      const cls = (e) => e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).join('.') : '');
      const key = `${cls(el.parentElement ?? el)} > ${cls(el)}`;
      const x = bad.get(key) ?? { n: 0, ratio: 99, text: t.slice(0, 28), fg: cs.color, bg: bg.slice(0, 3).map(Math.round).join(',') };
      x.n++; x.ratio = Math.min(x.ratio, ratio); bad.set(key, x);
    }
  }
  return [...bad].map(([k, v]) => ({ key: k, ...v, ratio: +v.ratio.toFixed(2) })).sort((a, b) => a.ratio - b.ratio);
};

(async () => {
  const browser = await chromium.launch();
  const errors = []; let total = 0; const lines = [];
  // Two independent walks (separate browser contexts), run side by side.
  const walk = async (body) => {
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 1 })).newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('dialog', (d) => d.accept());
    const look = async (name) => {
      await page.mouse.move(0, 0); await page.waitForTimeout(350);
      const bad = await page.evaluate(audit); total += bad.length;
      await page.screenshot({ path: `${out}contrast-${name}.png` });
      lines.push(`${name}: ${bad.length ? '' : 'ok'}`, ...bad.slice(0, 40).map((b) => `  ${b.ratio}  ${b.key}  "${b.text}" ${b.fg} on ${b.bg} x${b.n}`));
    };
    const step = async (name, fn) => { try { await fn(); await look(name); } catch (e) { errors.push(`${name}: ${e.message.split('\n')[0]}`); } };
    await page.goto(url); await page.waitForSelector('.main-menu', { timeout: 30000 });
    await body(page, look, step, (t) => page.click(`.mm-btn >> text=${t}`));
  };
  const menus = async (page, look, step, menu) => {
    const back = () => page.click('text=Back to the menu');
    await look('menu');
    await step('mods', () => menu('Mods')); await back();
    await step('options', () => menu('Options')); await page.click('text=Done');
    await step('load', () => menu('Load Game')); await back();
    await step('credits', () => menu('Credits')); await back();
    await step('new-game', async () => { await menu('New Game'); await page.locator('details').evaluateAll((d) => d.forEach((x) => { x.open = true; })); }); await back();
    await step('editor', async () => { await menu('Database'); await page.waitForSelector('.ed-tabs'); });
    const tabs = await page.locator('.ed-tabs button').count();
    for (let i = 0; i < tabs; i++) await step(`editor-tab-${i}`, async () => { await page.locator('.ed-tabs button').nth(i).click(); await page.locator('.ed-list li button').first().click(); });
  };
  const game = async (page, look, step, menu) => {
    await menu('New Game'); await page.locator('.studio.pickable').first().click(); await page.getByRole('button', { name: /^Run / }).click();
    await page.waitForSelector('.hub');
    await look('hub');
    await step('records', () => page.locator('.cmd nav button', { hasText: 'History' }).click());
    const rt = await page.locator('.ig-tabs button').count();
    for (let i = 0; i < rt; i++) await step(`records-${i}`, () => page.locator('.ig-tabs button').nth(i).click());
    await page.getByRole('button', { name: 'Back to the office' }).click();
    await step('commission', () => page.click('.tb-tools button >> text=Commission')); await page.getByRole('button', { name: /Back/ }).first().click();
    await step('greenlight-pitch', async () => { await page.click('.tb-tools button >> text=Greenlight a film'); await page.click('.pitch >> nth=0'); });
    await step('greenlight-director', () => page.getByRole('button', { name: /Buy the script/ }).click());
    await step('greenlight-cast', async () => { await page.click('table.pick tbody tr:not(.dim) >> nth=0'); await page.getByRole('button', { name: /Cast the film/ }).click(); });
    await step('greenlight-production', async () => {
      const n = await page.locator('.part').count();
      for (let i = 0; i < n; i++) { await page.locator('.part').nth(i).click(); await page.locator('table.pick tbody tr:not(.dim):not(.sel)').first().click(); }
      await page.getByRole('button', { name: /Into production/ }).click();
    });
    await step('greenlight-story', async () => { await page.getByRole('button', { name: /Book the story/ }).click(); await page.getByRole('button', { name: 'Shocking' }).click(); await page.locator('.st-more').click(); });
    await step('greenlight-release', () => page.getByRole('button', { name: /Plan the release/ }).click());
    const nav = page.locator('.cmd nav button:not(:disabled)'); const n = await nav.count();
    for (let i = 0; i < n; i++) await step(`tab-${(await nav.nth(i).innerText()).replace(/\W+/g, '-').toLowerCase()}`, () => nav.nth(i).click());
    const sub = page.locator('.dbbar .subnav button');
    if (n) { await page.locator('.cmd nav button', { hasText: /database/i }).click().catch(() => {}); for (let i = 0; i < await sub.count(); i++) await step(`database-${i}`, () => sub.nth(i).click()); }
  };
  await Promise.all([walk(menus), walk(game)]);
  console.log(lines.join('\n'));
  console.log(`low-contrast spots: ${total}; errors: ${errors.length ? errors.join(' | ') : 'none'}`);
  if (total || errors.length) process.exitCode = 1;
  await browser.close();
})();
