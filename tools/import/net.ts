import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';

/**
 * Polite, cached access to Wikidata (CC0) and Wikipedia (CC BY-SA). Every answer is kept on disk, so a rerun downloads
 * nothing it already has. One request at a time per site; a "slow down" answer is obeyed.
 */
const UA = 'film-data-importer/1.0 (generic script)';
const PAUSE = { wikidata: 400, wikipedia: 2500, commons: 2500, pictures: 700 };
type Site = keyof typeof PAUSE;

/** A photo on Wikimedia Commons: where to get it at the size asked for, and who to thank. */
export interface CommonsFile { url?: string; width?: number; height?: number; page: string; author?: string; license?: string; licenseUrl?: string }

export class Net {
  downloads = 0;
  cached = 0;
  private last: Record<string, number> = {};
  constructor(private readonly dir: string) { mkdirSync(dir, { recursive: true }); }

  /** Run a Wikidata query. */
  async sparql(query: string): Promise<Record<string, string>[]> {
    const q = query.replace(/\s+/g, ' ').trim();
    const file = this.file(`query:${q}`);
    const have = existsSync(file);
    if (have) this.cached++;
    const raw = (have ? JSON.parse(gunzipSync(readFileSync(file)).toString('utf8')) : await this.fetch('wikidata', 'https://query.wikidata.org/sparql', { method: 'POST', body: new URLSearchParams({ query: q, format: 'json' }) })) as
      { results: { bindings: Record<string, { value: string }>[] } };
    if (!have) this.save(file, JSON.stringify(raw));
    return raw.results.bindings.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value.replace('http://www.wikidata.org/entity/', '')])));
  }

  /** The opening section (with the infobox) of English Wikipedia articles: title asked for → wikitext. Kept article by article. */
  async intros(titles: readonly string[]): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    const file = (t: string) => this.file(`article:${t}`);
    const missing = titles.filter((t) => {
      if (!existsSync(file(t))) return true;
      out.set(t, gunzipSync(readFileSync(file(t))).toString('utf8'));
      this.cached++;
      return false;
    });
    for (const part of chunks(missing, 50)) {
      const params = new URLSearchParams({ action: 'query', titles: part.join('|'), prop: 'revisions', rvprop: 'content', rvslots: 'main', rvsection: '0', redirects: '1', format: 'json', formatversion: '2', maxlag: '5' });
      const raw = await this.fetch('wikipedia', `https://en.wikipedia.org/w/api.php?${params}`, {}) as {
        query: { pages: { title: string; revisions?: { slots: { main: { content: string } } }[] }[]; redirects?: { from: string; to: string }[]; normalized?: { from: string; to: string }[] };
      };
      const text = new Map(raw.query.pages.map((p) => [p.title, p.revisions?.[0]?.slots.main.content ?? '']));
      const step = new Map([...(raw.query.normalized ?? []), ...(raw.query.redirects ?? [])].map((r) => [r.from, r.to]));
      for (const t of part) {
        let to = t;
        for (let i = 0; i < 4 && step.has(to); i++) to = step.get(to)!;
        out.set(t, text.get(to) ?? '');
        this.save(file(t), out.get(t)!);
      }
    }
    return out;
  }

  /** Where Wikipedia sends each old page name today: only those that moved. */
  async moved(titles: readonly string[]): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    const file = (t: string) => this.file(`moved:${t}`);
    const left = [...new Set(titles)].filter((t) => {
      if (!existsSync(file(t))) return true;
      const to = gunzipSync(readFileSync(file(t))).toString('utf8');
      if (to) out.set(t, to);
      this.cached++;
      return false;
    });
    for (const part of chunks(left, 50)) {
      const params = new URLSearchParams({ action: 'query', titles: part.join('|'), redirects: '1', format: 'json', formatversion: '2', maxlag: '5' });
      const raw = await this.fetch('wikipedia', `https://en.wikipedia.org/w/api.php?${params}`, {}) as { query?: { redirects?: { from: string; to: string; tofragment?: string }[]; normalized?: { from: string; to: string }[] } };
      const tidy = new Map((raw.query?.normalized ?? []).map((r) => [r.from, r.to]));
      // A redirect to one part of a page is a mention, not an article of their own.
      const sent = new Map((raw.query?.redirects ?? []).filter((r) => !r.tofragment).map((r) => [r.from, r.to]));
      for (const t of part) {
        const name = tidy.get(t) ?? t, to = sent.get(name) ?? name;
        if (to !== t) out.set(t, to);
        this.save(file(t), to === t ? '' : to);
      }
    }
    return out;
  }

  /** The opening of one article as it stood on a day ("2008-01-15"), '' if it didn't exist yet. */
  async introAsOf(title: string, day: string, hops = 2): Promise<string> {
    const text = await this.oldIntro(title, day);
    // Pages that have since moved were often redirects at the time.
    const to = /^\s*#REDIRECT:?\s*\[\[([^\]|#]+)/i.exec(text)?.[1]?.trim();
    return to && hops ? this.introAsOf(to, day, hops - 1) : text;
  }
  private async oldIntro(title: string, day: string): Promise<string> {
    const file = this.file(`asof:${day}:${title}`);
    if (existsSync(file)) { this.cached++; return gunzipSync(readFileSync(file)).toString('utf8'); }
    const params = new URLSearchParams({ action: 'query', titles: title, prop: 'revisions', rvprop: 'content', rvslots: 'main', rvsection: '0', rvlimit: '1', rvstart: `${day}T00:00:00Z`, redirects: '1', format: 'json', formatversion: '2', maxlag: '5' });
    const raw = await this.fetch('wikipedia', `https://en.wikipedia.org/w/api.php?${params}`, {}) as { query: { pages: { revisions?: { slots: { main: { content?: string } } }[] }[] } };
    const text = raw.query.pages[0]?.revisions?.[0]?.slots.main.content ?? '';
    this.save(file, text);
    return text;
  }

  /** A whole article as it stood on a day, '' if it didn't exist yet. */
  async pageAsOf(title: string, day: string, hops = 2): Promise<string> {
    const file = this.file(`pageasof:${day}:${title}`);
    let text: string;
    if (existsSync(file)) { this.cached++; text = gunzipSync(readFileSync(file)).toString('utf8'); } else {
      const params = new URLSearchParams({ action: 'query', titles: title, prop: 'revisions', rvprop: 'content', rvslots: 'main', rvlimit: '1', rvstart: `${day}T00:00:00Z`, redirects: '1', format: 'json', formatversion: '2', maxlag: '5' });
      const raw = await this.fetch('wikipedia', `https://en.wikipedia.org/w/api.php?${params}`, {}) as { query: { pages: { revisions?: { slots: { main: { content?: string } } }[] }[] } };
      text = raw.query.pages[0]?.revisions?.[0]?.slots.main.content ?? '';
      this.save(file, text);
    }
    // A redirect to one part of a page is a mention, not an article of their own.
    if (/^\s*#REDIRECT:?\s*\[\[[^\]|]*#/i.test(text)) return '';
    const to = /^\s*#REDIRECT:?\s*\[\[([^\]|#]+)/i.exec(text)?.[1]?.trim() ?? listedCharacter(text, title);
    return to && hops ? this.pageAsOf(to, day, hops - 1) : text;
  }

  /** Whole Wikipedia articles (lists and tables): title asked for → wikitext, '' when there is no such page. */
  async articles(titles: readonly string[]): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    // Kept page by page, so a longer list only downloads what is new. Batches kept by older versions are still used.
    const one = (t: string) => this.file(`page:${t}`);
    const left = titles.filter((t) => { if (!existsSync(one(t))) return true; out.set(t, gunzipSync(readFileSync(one(t))).toString('utf8')); this.cached++; return false; });
    for (const part of chunks(left, 10)) {
      const params = new URLSearchParams({ action: 'query', titles: part.join('|'), prop: 'revisions', rvprop: 'content', rvslots: 'main', redirects: '1', format: 'json', formatversion: '2', maxlag: '5' });
      const key = `pages:${part.join('|')}`;
      const have = existsSync(this.file(key));
      const raw = have ? gunzipSync(readFileSync(this.file(key))).toString('utf8') : JSON.stringify(await this.fetch('wikipedia', `https://en.wikipedia.org/w/api.php?${params}`, {}));
      if (have) this.cached++; else this.save(this.file(key), raw);
      const q = (JSON.parse(raw) as { query: { pages: { title: string; revisions?: { slots: { main: { content: string } } }[] }[]; redirects?: { from: string; to: string }[] } }).query;
      const text = new Map(q.pages.map((x) => [x.title, x.revisions?.[0]?.slots.main.content ?? '']));
      const to = new Map((q.redirects ?? []).map((r) => [r.from, r.to]));
      for (const t of part) { out.set(t, text.get(to.get(t) ?? t) ?? ''); this.save(one(t), out.get(t)!); }
    }
    return out;
  }

  /** Details of Commons files: name asked for → file. */
  commons(names: readonly string[], width: number) { return this.files('commons', names, width); }

  /** Details of the files English Wikipedia articles show: its own (often copyrighted) and those on Commons. */
  wikiFiles(names: readonly string[], width: number) { return this.files('wikipedia', names, width); }

  private async files(site: 'commons' | 'wikipedia', names: readonly string[], width: number): Promise<Map<string, CommonsFile>> {
    const out = new Map<string, CommonsFile>();
    const file = (n: string) => this.file(`${site === 'commons' ? 'photo' : 'wikifile'}:${width}:${n}`);
    const missing = names.filter((n) => {
      if (!existsSync(file(n))) return true;
      out.set(n, JSON.parse(gunzipSync(readFileSync(file(n))).toString('utf8')) as CommonsFile);
      this.cached++;
      return false;
    });
    for (const part of chunks(missing, 50)) {
      const params = new URLSearchParams({ action: 'query', titles: part.map((n) => `File:${n}`).join('|'), prop: 'imageinfo', iiprop: site === 'commons' ? 'url|extmetadata' : 'url|size|extmetadata', iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl', iiurlwidth: String(width), format: 'json', formatversion: '2', maxlag: '5' });
      const raw = await this.fetch(site, `https://${site === 'commons' ? 'commons.wikimedia.org' : 'en.wikipedia.org'}/w/api.php?${params}`, {}) as {
        query: { pages: { title: string; imageinfo?: { thumburl?: string; width?: number; height?: number; descriptionurl: string; extmetadata?: Record<string, { value: string }> }[] }[]; normalized?: { from: string; to: string }[] };
      };
      const to = new Map((raw.query.normalized ?? []).map((n) => [n.from, n.to]));
      const page = new Map(raw.query.pages.map((p) => [p.title, p.imageinfo?.[0]]));
      for (const n of part) {
        const i = page.get(to.get(`File:${n}`) ?? `File:${n}`);
        const m = (k: string) => i?.extmetadata?.[k]?.value;
        const f: CommonsFile = { page: i?.descriptionurl ?? '', ...(i?.thumburl ? { url: i.thumburl } : {}), ...(i?.width && i.height ? { width: i.width, height: i.height } : {}), ...(m('Artist') ? { author: m('Artist')! } : {}), ...(m('LicenseShortName') ? { license: m('LicenseShortName')! } : {}), ...(m('LicenseUrl') ? { licenseUrl: m('LicenseUrl')! } : {}) };
        out.set(n, f);
        this.save(file(n), JSON.stringify(f));
      }
    }
    return out;
  }

  /** Download one picture. Not cached here: it goes straight into the art pack. */
  async image(url: string): Promise<{ bytes: Uint8Array; type: string | null }> {
    const res = await this.get('pictures', url, {}, true);
    this.downloads++;
    if (res.status === 404) return { bytes: new Uint8Array(), type: null };
    return { bytes: new Uint8Array(await res.arrayBuffer()), type: res.headers.get('content-type') };
  }

  private file(key: string) { return join(this.dir, `${createHash('sha1').update(key).digest('hex')}.gz`); }
  /** Written whole or not at all, so stopping halfway never leaves a damaged cache file. */
  private save(file: string, body: string) { writeFileSync(`${file}.tmp`, gzipSync(body)); renameSync(`${file}.tmp`, file); }

  private async fetch(site: Site, url: string, init: RequestInit): Promise<unknown> {
    for (let attempt = 0; attempt < 8; attempt++) {
      const json = await (await this.get(site, url, init)).json() as { error?: { code: string } };
      if (json.error?.code === 'maxlag') { await sleep(8000); continue; }
      if (json.error) throw new Error(`${site} answered: ${json.error.code}`);
      this.downloads++;
      return json;
    }
    throw new Error(`${site} is too busy right now. Run the same command again later: everything downloaded so far is kept.`);
  }

  /** One request at a time per site, waiting when told to and trying again after a hiccup. */
  private async get(site: Site, url: string, init: RequestInit, mayBeGone = false): Promise<Response> {
    let why = '';
    // Being asked to slow down isn't a failure: wait as told, for up to about an hour in all. Anything else gets eight tries.
    let slowed = 0;
    for (let attempt = 0; attempt < 8; attempt++) {
      const wait = (this.last[site] ?? 0) + PAUSE[site] - Date.now();
      if (wait > 0) await sleep(wait);
      this.last[site] = Date.now();
      try {
        const res = await fetch(url, { ...init, headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json, application/json, image/*' }, signal: AbortSignal.timeout(90_000) });
        if (res.ok) return new Response(await res.arrayBuffer(), { headers: res.headers.get('content-type') ? { 'content-type': res.headers.get('content-type')! } : {} });
        if (mayBeGone && res.status === 404) return new Response(null, { status: 404 });
        why = `HTTP ${res.status}`;
        if (res.status === 400 || res.status === 403 || res.status === 404) break;
        const after = Number(res.headers.get('retry-after')) || 10 * (attempt + 1);
        if (after > 20) process.stdout.write(`\n  ${site} asked us to wait ${Math.min(after, 120)} s\n`);
        await sleep(Math.min(after, 120) * 1000);
        if (res.status === 429 && slowed++ < 60) attempt--;
      } catch (e) {
        why = e instanceof Error ? e.message : String(e);
        await sleep(4000 * (attempt + 1));
      }
    }
    throw new Error(`Couldn't download from ${site} (${why}). Check your connection and run the same command again: everything downloaded so far is kept.`);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const chunks = <T>(list: readonly T[], n: number): T[][] => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

/** Groups of about n whose membership is fixed by each id, so adding one id only changes (and re-downloads) its own group. */
export function buckets(ids: readonly string[], n: number): string[][] {
  const count = 2 ** Math.max(0, Math.ceil(Math.log2(Math.max(1, ids.length / n))));
  const out: string[][] = Array.from({ length: count }, () => []);
  for (const id of [...new Set(ids)].sort()) out[parseInt(createHash('sha1').update(id).digest('hex').slice(0, 8), 16) % count]!.push(id);
  return out.filter((b) => b.length);
}

/** On a page that only lists meanings of a name ("X may refer to"): the page of the character among them. */
export function listedCharacter(text: string, title: string): string | undefined {
  if (!/\bmay (?:also )?(?:refer to|mean)\b/i.test(text.slice(0, 400)) && !/\{\{(?:disambig(?:uation)?|disamb|hndis|geodis)\s*[|}]/i.test(text)) return undefined;
  const links = [...text.matchAll(/\[\[([^\]|#]+)/g)].map((m) => m[1]!.trim()).filter((l) => l !== title);
  return links.find((l) => /\((?:[^)]*\b)?(?:comics|character)\)$/i.test(l)) ?? links.find((l) => /\((?:[^)]*\b)?(?:film|movie|series|novel)\)$/i.test(l));
}
