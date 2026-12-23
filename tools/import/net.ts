import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';

/**
 * Polite, cached access to Wikidata (CC0) and Wikipedia (CC BY-SA). Every answer is kept on disk, so a rerun downloads
 * nothing it already has. One request at a time per site; a "slow down" answer is obeyed.
 */
const UA = 'film-data-importer/1.0 (generic script)';
const PAUSE = { wikidata: 400, wikipedia: 2500 };

export class Net {
  downloads = 0;
  cached = 0;
  private last: Record<string, number> = {};
  private queue: Record<string, Promise<unknown>> = {};
  constructor(private readonly dir: string) { mkdirSync(dir, { recursive: true }); }

  /** Run a Wikidata query. */
  async sparql(query: string): Promise<Record<string, string>[]> {
    const q = query.replace(/\s+/g, ' ').trim();
    const raw = await this.get('wikidata', q, 'https://query.wikidata.org/sparql', { method: 'POST', body: new URLSearchParams({ query: q, format: 'json' }) }) as
      { results: { bindings: Record<string, { value: string }>[] } };
    return raw.results.bindings.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value.replace('http://www.wikidata.org/entity/', '')])));
  }

  /** The opening section (with the infobox) of up to 50 English Wikipedia articles: title asked for → wikitext. */
  async intros(titles: string[]): Promise<Map<string, string>> {
    const params = new URLSearchParams({ action: 'query', titles: titles.join('|'), prop: 'revisions', rvprop: 'content', rvslots: 'main', rvsection: '0', redirects: '1', format: 'json', formatversion: '2', maxlag: '5' });
    const raw = await this.get('wikipedia', params.toString(), `https://en.wikipedia.org/w/api.php?${params}`) as {
      query: { pages: { title: string; revisions?: { slots: { main: { content: string } } }[] }[]; redirects?: { from: string; to: string }[]; normalized?: { from: string; to: string }[] };
    };
    const text = new Map(raw.query.pages.map((p) => [p.title, p.revisions?.[0]?.slots.main.content ?? '']));
    const step = new Map([...(raw.query.normalized ?? []), ...(raw.query.redirects ?? [])].map((r) => [r.from, r.to]));
    return new Map(titles.map((t) => { let to = t; for (let i = 0; i < 4 && step.has(to); i++) to = step.get(to)!; return [t, text.get(to) ?? '']; }));
  }

  private get(site: 'wikidata' | 'wikipedia', key: string, url: string, init: RequestInit = {}): Promise<unknown> {
    const file = join(this.dir, `${createHash('sha1').update(site + key).digest('hex')}.json.gz`);
    if (existsSync(file)) {
      this.cached++;
      return Promise.resolve(JSON.parse(gunzipSync(readFileSync(file)).toString('utf8')));
    }
    const job = (this.queue[site] ?? Promise.resolve()).then(() => this.fetch(site, url, init, file));
    this.queue[site] = job.catch(() => undefined);
    return job;
  }

  private async fetch(site: 'wikidata' | 'wikipedia', url: string, init: RequestInit, file: string): Promise<unknown> {
    let why = '';
    for (let attempt = 0; attempt < 8; attempt++) {
      const wait = (this.last[site] ?? 0) + PAUSE[site] - Date.now();
      if (wait > 0) await sleep(wait);
      this.last[site] = Date.now();
      try {
        const res = await fetch(url, { ...init, headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json, application/json' }, signal: AbortSignal.timeout(90_000) });
        if (res.ok) {
          const body = await res.text();
          const json = JSON.parse(body) as { error?: { code: string } };
          if (json.error?.code === 'maxlag') { await sleep(8000); continue; }
          if (json.error) throw new Error(`the site answered: ${json.error.code}`);
          // Written whole or not at all, so stopping halfway never leaves a damaged cache file.
          writeFileSync(`${file}.tmp`, gzipSync(body));
          renameSync(`${file}.tmp`, file);
          this.downloads++;
          return json;
        }
        why = `HTTP ${res.status}`;
        if (res.status === 400 || res.status === 403) break;
        const after = Number(res.headers.get('retry-after')) || 10 * (attempt + 1);
        if (after > 20) process.stdout.write(`\n  ${site} asked us to wait ${Math.min(after, 120)} s\n`);
        await sleep(Math.min(after, 120) * 1000);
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
