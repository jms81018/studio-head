/**
 * Balance report: thousands of films and hundreds of bot-run studio careers, headless.
 *
 *   npm run balance                       full report (a few minutes)
 *   npm run balance -- --quick            fewer runs, for a fast look
 *   npm run balance -- --set boxOffice.legsBase=3.0 --set talentMarket.enabled=true
 *                                         try config changes without editing balance.json
 *
 * Writes reports/balance-report.md plus CSVs (films, careers, years) for your own analysis.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  BalanceConfig, BOT_SKILLS, budgetNeeded, castFit, convertMoney, defaultBalance, generatePitch, generateTalent, loadPacks,
  personStatsAt, priceIndex, Rng, runStudio, simulateFilm, typicalMarketing, withTalent,
  type Actor, type BotSkill, type FilmPlan, type SimContext, type Studio, type StudioRun,
} from '../../engine';
import { fsPackSource } from '../../platform/node/fsPackSource';

// ─── Arguments ──────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const opt = (name: string, fallback: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1]! : fallback;
};
const quick = flag('quick');
const careers = Number(opt('careers', quick ? '12' : '60'));
const years = Number(opt('years', '20'));
const marketFilms = Number(opt('films', quick ? '1500' : '6000'));
const seed = opt('seed', 'balance');
const outDir = resolve(opt('out', 'reports'));
const sets = args.flatMap((a, i) => (a === '--set' && args[i + 1] ? [args[i + 1]!] : []));

function applySet(cfg: Record<string, unknown>, expr: string) {
  const eq = expr.indexOf('=');
  if (eq < 0) throw new Error(`--set needs key=value, got ${expr}`);
  const path = expr.slice(0, eq).split('.');
  const raw = expr.slice(eq + 1);
  let value: unknown;
  try { value = JSON.parse(raw); } catch { value = raw; }
  let o: Record<string, unknown> = cfg;
  for (const k of path.slice(0, -1)) {
    if (typeof o[k] !== 'object' || o[k] === null) throw new Error(`--set: no section ${k} in ${expr}`);
    o = o[k] as Record<string, unknown>;
  }
  if (!(path.at(-1)! in o)) throw new Error(`--set: unknown key ${expr}`);
  o[path.at(-1)!] = value;
}
const rawCfg = structuredClone(defaultBalance) as unknown as Record<string, unknown>;
for (const s of sets) applySet(rawCfg, s);
const cfg = BalanceConfig.parse(rawCfg);
const targets = JSON.parse(readFileSync(resolve('config/balance-targets.json'), 'utf8'));

// ─── World ──────────────────────────────────────────────────────────────────
const res = await loadPacks(fsPackSource(resolve('packs')));
if (res.hasErrors) throw new Error('base pack has errors; run npm run validate-pack');
const indie: Studio = {
  ...res.db.studios['base:studio.ninth_circle']!,
  id: 'bal:studio.indie', name: 'Test Indie', shortName: 'Indie', tier: 'indie', cash: 30_000_000, prestige: 30,
  distribution: { domestic: 40, international: 25 },
};
const baseCtx: SimContext = {
  cfg, db: { ...res.db, studios: { ...res.db.studios, [indie.id]: indie } }, currencyYears: { ...res.currencyYears, bal: cfg.economy.baseYear },
};
const STUDIOS = targets.studioSize.order as string[];
const TALENT = { actors: 250, directors: 30, newActorsPerYear: 12, newDirectorsPerYear: 2 };

// ─── Helpers ────────────────────────────────────────────────────────────────
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const avg = (xs: number[]) => (xs.length ? sum(xs) / xs.length : NaN);
const sd = (xs: number[]) => { const m = avg(xs); return Math.sqrt(avg(xs.map((x) => (x - m) ** 2))); };
const quantile = (xs: number[], q: number) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const i = (s.length - 1) * q;
  const lo = Math.floor(i);
  return s[lo]! + (s[Math.min(lo + 1, s.length - 1)]! - s[lo]!) * (i - lo);
};
const pct = (x: number) => (Number.isFinite(x) ? `${Math.round(x * 100)}%` : '–');
const num = (x: number, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : '–');
const money = (x: number) => (Math.abs(x) >= 1e9 ? `$${(x / 1e9).toFixed(2)}B` : `$${(x / 1e6).toFixed(1)}M`);
const short = (id: string) => id.slice(id.indexOf('.') + 1);
const table = (head: string[], rows: (string | number)[][]) =>
  [`| ${head.join(' | ')} |`, `|${head.map((_, i) => (i ? '---:' : '---')).join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');
const BUCKETS = [['loss', 0, 1], ['modest', 1, 1.5], ['solid', 1.5, 2.5], ['big', 2.5, 4], ['smash', 4, Infinity]] as const;
const bucketShares = (rois: number[]) =>
  Object.fromEntries(BUCKETS.map(([k, lo, hi]) => [k, rois.filter((r) => r >= lo && r < hi).length / (rois.length || 1)])) as Record<string, number>;
const inRange = (x: number, [lo, hi]: [number, number]) => x >= lo && x <= hi;
const verdict = (ok: boolean) => (ok ? 'PASS' : '**MISS**');
const out: string[] = [];
const log = (s = '') => { out.push(s); };
const started = performance.now();

log(`# Balance report`);
log();
log(`Seed \`${seed}\`, ${careers} careers per studio and skill, ${years} years each, ${marketFilms} market films.`);
if (sets.length) log(`Config overrides: ${sets.map((s) => `\`${s}\``).join(', ')}`);
log(`Overhead: ${Object.values(cfg.studioSim.overheadPerYear).some((v) => v > 0) ? JSON.stringify(cfg.studioSim.overheadPerYear) : 'none'}. Talent market: ${cfg.talentMarket.enabled ? `on (max booked ${cfg.talentMarket.maxBooked})` : 'off'}. Fee skill weight: ${cfg.salary.skillWeight}.`);
log();

// ─── 1. Bot careers ─────────────────────────────────────────────────────────
type Cell = { studio: string; skill: BotSkill; runs: StudioRun[] };
const cells: Cell[] = [];
for (const studio of STUDIOS) for (const skill of BOT_SKILLS) {
  const runs: StudioRun[] = [];
  for (let i = 0; i < careers; i++) {
    runs.push(runStudio(baseCtx, new Rng(`${seed}:${studio}:${skill}:${i}`), { studioId: studio, skill, startYear: 1985, years, generatedTalent: TALENT }));
  }
  cells.push({ studio, skill, runs });
  process.stderr.write(`careers ${short(studio)} ${skill} done (${((performance.now() - started) / 1000).toFixed(0)}s)\n`);
}

function cellStats(c: Cell) {
  const films = c.runs.flatMap((r) => r.films);
  const rois = films.map((f) => f.roi);
  const activeYears = c.runs.flatMap((r) => r.years.filter((y) => y.releases > 0));
  const streaks = c.runs.map((r) => {
    let best = 0; let cur = 0;
    for (const y of r.years) { if (y.releases > 0 && y.profit < 0) best = Math.max(best, ++cur); else if (y.releases > 0) cur = 0; }
    return best;
  });
  const yearsRun = sum(c.runs.map((r) => r.years.length));
  const smashes = films.filter((f) => f.roi >= 4).length;
  return {
    films, rois, buckets: bucketShares(rois),
    broke: c.runs.filter((r) => r.broke).length / c.runs.length,
    brokeYear: quantile(c.runs.filter((r) => r.broke).map((r) => r.brokeYear! - 1985 + 1), 0.5),
    cashMult: c.runs.map((r) => r.endCashReal / r.startCash),
    profitableYears: activeYears.filter((y) => y.profit > 0).length / (activeYears.length || 1),
    streakP90: quantile(streaks, 0.9),
    streak3: streaks.filter((s) => s >= 3).length / streaks.length,
    filmsPerYear: films.length / (yearsRun || 1),
    yearsBetweenSmashes: smashes ? yearsRun / smashes : Infinity,
    swing: avg(c.runs.map((r) => sd(r.years.filter((y) => y.cost > 0).map((y) => y.revenue / y.cost))).filter(Number.isFinite)),
    critic: avg(films.map((f) => f.criticScore)),
    audience: avg(films.map((f) => f.audienceScore)),
    quality: avg(films.map((f) => f.quality)),
  };
}
const stats = new Map(cells.map((c) => [`${c.studio}|${c.skill}`, cellStats(c)]));
const get = (studio: string, skill: BotSkill) => stats.get(`${studio}|${skill}`)!;

log(`## 1. Bot studios over ${years} years`);
log();
log(`Each bot starts in 1985 with the studio's cash and makes up to ${JSON.stringify(cfg.studioSim.filmsPerYear)} films a year (fewer if it can't afford them, or passes). Bots see only what a player sees. "Broke" = a whole year in which the studio could not afford a single film. End cash is in 1985 dollars, as a multiple of starting cash.`);
log();
log(table(
  ['Studio', 'Bot', 'Broke', 'End cash p10 / median / p90', 'Profitable years', 'Losing streak p90', 'Films/yr', 'Quality', 'Critics', 'Loss', 'Modest', 'Solid', 'Big', 'Smash', 'Years per smash', 'Swing'],
  cells.map((c) => {
    const s = get(c.studio, c.skill);
    return [short(c.studio), c.skill, pct(s.broke) + (s.broke ? ` (yr ${num(s.brokeYear, 0)})` : ''),
      `${num(quantile(s.cashMult, 0.1))}× / ${num(quantile(s.cashMult, 0.5))}× / ${num(quantile(s.cashMult, 0.9))}×`,
      pct(s.profitableYears), num(s.streakP90, 0), num(s.filmsPerYear), num(s.quality, 0), num(s.critic, 0),
      pct(s.buckets.loss!), pct(s.buckets.modest!), pct(s.buckets.solid!), pct(s.buckets.big!), pct(s.buckets.smash!),
      Number.isFinite(s.yearsBetweenSmashes) ? num(s.yearsBetweenSmashes) : 'never', num(s.swing, 2)];
  }),
));
log();
log(`Swing = the spread (standard deviation) of a studio's yearly ROI. Higher means bumpier years.`);
log();

// Targets
const T = targets.reference;
const ref = get(T.studio, T.skill);
const checks: [string, string, string, boolean][] = [];
for (const k of ['loss', 'modest', 'solid', 'big'] as const) {
  checks.push([`Films: ${k}`, `${pct(T.filmMix[k][0])}–${pct(T.filmMix[k][1])}`, pct(ref.buckets[k]!), inRange(ref.buckets[k]!, T.filmMix[k])]);
}
checks.push(['Years between smashes (4×+)', `${T.yearsBetweenSmashes[0]}–${T.yearsBetweenSmashes[1]}`, num(ref.yearsBetweenSmashes), inRange(ref.yearsBetweenSmashes, T.yearsBetweenSmashes)]);
checks.push(['Profitable years', `${pct(T.profitableYears[0])}–${pct(T.profitableYears[1])}`, pct(ref.profitableYears), inRange(ref.profitableYears, T.profitableYears)]);
checks.push(['Worst losing streak (p90 of careers)', `${T.losingStreakP90[0]}–${T.losingStreakP90[1]} years`, `${num(ref.streakP90, 0)} years`, inRange(ref.streakP90, T.losingStreakP90)]);
checks.push(['Went broke', `≤ ${pct(T.brokeShareMax)}`, pct(ref.broke), ref.broke <= T.brokeShareMax]);
const K = targets.skills;
for (const studio of STUDIOS) {
  const r = get(studio, 'random'); const c = get(studio, 'competent'); const e = get(studio, 'expert');
  checks.push([`${short(studio)}: random bots go broke`, `≥ ${pct(K.randomBrokeShareMin)}`, pct(r.broke), r.broke >= K.randomBrokeShareMin]);
  checks.push([`${short(studio)}: competent bots survive`, `≤ ${pct(K.competentBrokeShareMax)} broke`, pct(c.broke), c.broke <= K.competentBrokeShareMax]);
  const ratio = quantile(e.cashMult, 0.5) / quantile(c.cashMult, 0.5);
  checks.push([`${short(studio)}: expert vs competent end cash`, `${K.expertVsCompetentCash[0]}–${K.expertVsCompetentCash[1]}×`, `${num(ratio)}×`, inRange(ratio, K.expertVsCompetentCash)]);
}
const swings = STUDIOS.map((s) => get(s, 'competent').swing);
checks.push(['Smaller studios swing harder (competent)', STUDIOS.map(short).join(' > '), swings.map((x) => num(x, 2)).join(' > '), swings.every((x, i) => i === 0 || x <= swings[i - 1]!)]);
log(`### Targets (${short(T.studio)}, ${T.skill} bot, unless noted)`);
log();
log(table(['Check', 'Target', 'Now', ''], checks.map(([a, b, c, ok]) => [a, b, c, verdict(ok)])));
log();
log(`**${checks.filter((c) => c[3]).length} of ${checks.length} targets met.**`);
log();

// Where the money goes, by skill (reference studio)
log(`### Where the money goes (${short(T.studio)}, average film)`);
log();
log(table(
  ['Bot', 'Script (hidden)', 'Director exec', 'Quality', 'Critics', 'Audience', 'Lead draw', 'Production', 'Fees', 'Marketing', 'Theatrical', 'Video/TV', 'ROI (mean / median)'],
  BOT_SKILLS.map((skill) => {
    const f = get(T.studio, skill).films;
    const m = (k: keyof (typeof f)[number]) => avg(f.map((x) => x[k] as number));
    const real = (k: keyof (typeof f)[number]) => avg(f.map((x) => convertMoney(cfg, x[k] as number, x.year, 1985, 'productionCost')));
    return [skill, num(m('scriptQuality'), 0), num(m('directorExecution'), 0), num(m('quality'), 0), num(m('criticScore'), 0), num(m('audienceScore'), 0),
      num(m('leadDraw'), 0), money(real('production')), money(real('fees')), money(real('marketing')), money(real('theatrical')), money(real('ancillary')),
      `${num(m('roi'), 2)} / ${num(quantile(f.map((x) => x.roi), 0.5), 2)}`];
  }),
));
log();
log(`Money in 1985 dollars (production cost index).`);
log();

// ─── 2. Start year ──────────────────────────────────────────────────────────
log(`## 2. Late start years`);
log();
log(`Competent bot at ${short(T.studio)}, 10 years from each start year. Margin = total profit / total cost. Video/TV share = home video and TV as a share of the studio's revenue.`);
log();
const startRows: (string | number)[][] = [];
for (const startYear of [1975, 1985, 1995, 2005, 2015]) {
  const runs: StudioRun[] = [];
  for (let i = 0; i < Math.max(6, Math.round(careers / 2)); i++) {
    runs.push(runStudio(baseCtx, new Rng(`${seed}:start:${startYear}:${i}`), { studioId: T.studio, skill: 'competent', startYear, years: 10, generatedTalent: TALENT }));
  }
  const films = runs.flatMap((r) => r.films);
  const yrs = runs.flatMap((r) => r.years.filter((y) => y.releases > 0));
  startRows.push([startYear, pct(sum(films.map((f) => f.profit)) / sum(films.map((f) => f.cost))),
    pct(sum(films.map((f) => f.ancillary)) / sum(films.map((f) => f.revenue))),
    pct(bucketShares(films.map((f) => f.roi)).loss!), pct(yrs.filter((y) => y.profit > 0).length / (yrs.length || 1)),
    pct(runs.filter((r) => r.broke).length / runs.length), num(quantile(runs.map((r) => r.endCashReal / r.startCash), 0.5)) + '×']);
}
process.stderr.write(`start years done (${((performance.now() - started) / 1000).toFixed(0)}s)\n`);
log(table(['Start', 'Margin', 'Video/TV share', 'Films losing money', 'Profitable years', 'Broke', 'End cash (median)'], startRows));
log();

// ─── 3. Film market ─────────────────────────────────────────────────────────
log(`## 3. The film market`);
log();
log(`${marketFilms} plausible films from sensible-but-varied studios: random genre and script, a director from the available pool, a lead picked from a random star-power band, budget 0.6–1.6× what the script needs, marketing 0.5–1.5× typical, any week. Money in 1985 dollars.`);
log();
const ERAS = [1975, 1985, 1995, 2005, 2015, 2025];
const eraCtx = new Map<number, SimContext>();
const mrng = new Rng(`${seed}:market`);
for (const y of ERAS) eraCtx.set(y, withTalent(baseCtx, generateTalent(baseCtx, mrng, { year: y, minAge: 18, maxAge: 70, batch: `m${y}`, ...TALENT })));
const DRAW_BANDS = [[0, 40, 'unknown (<40)'], [40, 60, 'working (40–59)'], [60, 80, 'name (60–79)'], [80, 101, 'star (80+)']] as const;
type MarketRow = { year: number; genre: string; budget85: number; drawBand: string; rating: string; worldwide85: number; critic: number; audience: number; roi: number };
const market: MarketRow[] = [];
const studioIds = STUDIOS;
for (let i = 0; i < marketFilms; i++) {
  const year = ERAS[i % ERAS.length]!;
  const ctx = eraCtx.get(year)!;
  const date = { year, week: mrng.int(1, 30) };
  const pitch = generatePitch(ctx, mrng);
  const genre = ctx.db.genres[pitch.script.genre]!;
  const needed = budgetNeeded(ctx, genre, pitch.script.scope, year);
  const budget = Math.round(needed * Math.exp(mrng.range(Math.log(0.6), Math.log(1.6))));
  const stub: FilmPlan = { script: pitch.script, studioId: mrng.pick(studioIds), directorId: '', cast: [], budget, shootDate: date };
  const directors = Object.values(ctx.db.directors).filter((d) => d.debutYear <= year && year - d.birthYear <= 80);
  stub.directorId = mrng.pick(directors).id;
  const actors = Object.values(ctx.db.actors).filter((a) => a.debutYear <= year && year - a.birthYear <= 85);
  const band = mrng.pick(DRAW_BANDS);
  const draw = (a: Actor) => personStatsAt(cfg, a, date, undefined).stats.draw!;
  const inBand = actors.filter((a) => draw(a) >= band[0] && draw(a) < band[1]);
  const fitting = inBand.filter((a) => castFit(ctx, a, genre, stub) >= 50);
  const lead = mrng.pick(fitting.length ? fitting : inBand.length ? inBand : actors);
  const others = actors.filter((a) => a.id !== lead.id && castFit(ctx, a, genre, stub) >= 45);
  const anim = genre.id.endsWith('.animation');
  const cast = [{ personId: lead.id, role: anim ? 'voice' as const : 'lead' as const }];
  for (let k = 0; k < 2 && others.length; k++) cast.push({ personId: others.splice(mrng.int(0, others.length - 1), 1)[0]!.id, role: anim && k === 0 ? 'voice' : 'supporting' } as never);
  const plan: FilmPlan = { ...stub, cast };
  const beats = Object.keys(ctx.db.story_beats);
  const r = simulateFilm(ctx, {
    plan, beatIds: [mrng.pick(beats), mrng.pick(beats)],
    release: { date: { year, week: date.week + mrng.int(20, 22) }, marketing: Math.round(typicalMarketing(ctx, genre, year) * pitch.script.scope * mrng.range(0.5, 1.5)) },
  }, mrng);
  market.push({
    year, genre: genre.name, budget85: convertMoney(cfg, budget, year, 1985, 'productionCost'), drawBand: band[2], rating: r.record.rating,
    worldwide85: r.worldwide * priceIndex(cfg, 'ticketPrice', 1985) / priceIndex(cfg, 'ticketPrice', year),
    critic: r.criticScore, audience: r.audienceScore, roi: r.roi,
  });
}
process.stderr.write(`market done (${((performance.now() - started) / 1000).toFixed(0)}s)\n`);
function breakdown(title: string, key: (r: MarketRow) => string, order?: string[]) {
  const groups = new Map<string, MarketRow[]>();
  for (const r of market) { const k = key(r); (groups.get(k) ?? groups.set(k, []).get(k)!).push(r); }
  const keys = order ?? [...groups.keys()].sort();
  log(`### By ${title}`);
  log();
  log(table(['', 'Films', 'Worldwide p10 / median / p90', 'Critics', 'Audience', 'ROI mean / median', 'Loss', 'Big 2.5×+', 'Smash 4×+'],
    keys.filter((k) => groups.has(k)).map((k) => {
      const g = groups.get(k)!;
      const w = g.map((r) => r.worldwide85);
      const rois = g.map((r) => r.roi);
      const b = bucketShares(rois);
      return [k, g.length, `${money(quantile(w, 0.1))} / ${money(quantile(w, 0.5))} / ${money(quantile(w, 0.9))}`,
        num(avg(g.map((r) => r.critic)), 0), num(avg(g.map((r) => r.audience)), 0),
        `${num(avg(rois), 2)} / ${num(quantile(rois, 0.5), 2)}`, pct(b.loss!), pct(b.big! + b.smash!), pct(b.smash!)];
    })));
  log();
}
breakdown('genre', (r) => r.genre);
const BUDGET_BANDS = [[0, 5e6, 'under $5M'], [5e6, 12e6, '$5–12M'], [12e6, 25e6, '$12–25M'], [25e6, Infinity, '$25M+']] as const;
breakdown('production budget (1985 dollars)', (r) => BUDGET_BANDS.find(([lo, hi]) => r.budget85 >= lo && r.budget85 < hi)![2], BUDGET_BANDS.map((b) => b[2]));
breakdown('lead star power (current draw)', (r) => r.drawBand, DRAW_BANDS.map((b) => b[2]));
breakdown('era', (r) => String(r.year));
breakdown('rating', (r) => r.rating);
log(`Ratings arrive in step 8; until then every film is NR, so the rating table has one row.`);
log();

// ─── Files ──────────────────────────────────────────────────────────────────
mkdirSync(outDir, { recursive: true });
const csv = (rows: Record<string, unknown>[]) => {
  if (!rows.length) return '';
  const head = Object.keys(rows[0]!);
  const esc = (v: unknown) => (typeof v === 'string' && /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : String(v));
  return [head.join(','), ...rows.map((r) => head.map((h) => esc(r[h])).join(','))].join('\n') + '\n';
};
writeFileSync(resolve(outDir, 'balance-report.md'), out.join('\n') + '\n');
writeFileSync(resolve(outDir, 'films.csv'), csv(cells.flatMap((c) => c.runs.flatMap((r, i) => r.films.map((f) => ({ studio: short(c.studio), skill: c.skill, career: i, ...f }))))));
writeFileSync(resolve(outDir, 'years.csv'), csv(cells.flatMap((c) => c.runs.flatMap((r, i) => r.years.map((y) => ({ studio: short(c.studio), skill: c.skill, career: i, ...y }))))));
writeFileSync(resolve(outDir, 'careers.csv'), csv(cells.flatMap((c) => c.runs.map((r, i) => ({
  studio: short(c.studio), skill: c.skill, career: i, broke: r.broke, brokeYear: r.brokeYear ?? '', startCash: r.startCash, endCashReal: r.endCashReal, films: r.films.length,
})))));
writeFileSync(resolve(outDir, 'market.csv'), csv(market));
console.log(out.join('\n'));
process.stderr.write(`\nWrote ${outDir}/balance-report.md and CSVs in ${((performance.now() - started) / 1000).toFixed(0)}s\n`);
