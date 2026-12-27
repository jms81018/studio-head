/** Reads the facts we need from a film article's infobox. */
/** A running time in minutes: the first one given ("152 minutes", "2 hours 32 minutes"), the cut that opened. */
export function runningTime(raw: string): number | undefined {
  const t = clean(raw).replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, ' '), long = /(\d)\s*(?:hours?|hrs?|h)\b\D{0,12}(\d{1,2})?/i.exec(t), short = /(\d{2,3})\s*(?:-|&nbsp;|\s)*(?:min|\||$|\n|<)/i.exec(t);
  const parts = /\bh\w*\s*=\s*(\d)\s*\|\s*m\w*\s*=\s*(\d{1,2})/i.exec(raw);
  if (parts) return Number(parts[1]) * 60 + Number(parts[2]);
  const m = long ? Number(long[1]) * 60 + Number(long[2] ?? 0) : short ? Number(short[1]) : undefined;
  return m && m >= 40 && m <= 400 ? m : undefined;
}

export interface Infobox { budget?: number; worldwide?: number; domestic?: number; starring: { title: string; plain: boolean }[]; distributors: string[]; minutes?: number; released?: { year: number; month: number; day: number } }

/** The value of an infobox field: everything up to the next "| name =" at the same depth. */
export function field(text: string, name: string): string {
  const m = new RegExp(`\\n\\s*\\|\\s*${name}\\s*=`, 'i').exec(text);
  if (!m) return '';
  let i = m.index + m[0].length;
  const start = i;
  for (let depth = 0; i < text.length; i++) {
    const two = text.slice(i, i + 2);
    if (two === '{{' || two === '[[') { depth++; i++; } else if (two === '}}' || two === ']]') { if (depth === 0) break; depth--; i++; } else if (text[i] === '|' && depth === 0) break;
  }
  return text.slice(start, i).trim();
}

/** Notes to editors, footnotes and citations out: they may hold unclosed brackets, and words like "domestic" that aren't labels. */
export function withoutNotes(raw: string): string {
  const s = raw.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>/gi, '').replace(/<ref[\s\S]*?<\/ref>/gi, '');
  let out = '';
  for (let i = 0; i < s.length; i++) {
    if (!/^\{\{\s*(?:efn|refn|sfn|cite|citation|r\|)/i.test(s.slice(i, i + 16))) { out += s[i]; continue; }
    let depth = 0;
    let j = i;
    for (; j < s.length; j++) {
      const two = s.slice(j, j + 2);
      if (two === '{{') { depth++; j++; } else if (two === '}}') { depth--; j++; if (!depth) break; }
    }
    i = j;
  }
  return out;
}

const clean = (s: string) => s.replace(/<ref[^>]*\/>/gi, '').replace(/<ref[\s\S]*?<\/ref>/gi, '').replace(/<!--[\s\S]*?-->/g, '').replace(/&nbsp;/g, ' ').replace(/\{\{(?:nbsp|efn|refn|cite)[^{}]*\}\}/gi, ' ');

/** Dollar amounts in a field, in order. A range ("$90–100 million") counts as its middle. Other currencies are ignored. */
export function dollars(raw: string): number[] {
  const s = clean(raw).replace(/\{\{(?:US\$|USD|US dollar)\|([\d.,]+(?:\s*(?:million|billion))?)[^{}]*\}\}/gi, '$$$1').replace(/US\s*\$/g, '$').replace(/(?:CA|C|A|AU|NZ|HK|S)\$/g, '¤');
  const out: number[] = [];
  for (const m of s.matchAll(/\$\s*([\d][\d,]*(?:\.\d+)?)(?:\s*(?:–|-|—|to)\s*\$?\s*([\d][\d,]*(?:\.\d+)?))?\s*(million|billion|m\b|thousand)?/gi)) {
    const unit = /^m/i.test(m[3] ?? '') ? 1e6 : /^b/i.test(m[3] ?? '') ? 1e9 : /^t/i.test(m[3] ?? '') ? 1e3 : 1;
    const a = Number(m[1]!.replace(/,/g, ''));
    const b = m[2] ? Number(m[2].replace(/,/g, '')) : a;
    const v = ((a + b) / 2) * unit;
    if (Number.isFinite(v) && v >= 1000) out.push(Math.round(v));
  }
  return out;
}

export const linkTargets = (raw: string): string[] => [...clean(raw).matchAll(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g)].map((m) => m[1]!.trim().replace(/_/g, ' ')).map((t) => t[0]!.toUpperCase() + t.slice(1)).filter((t) => !/^(File|Image|Category):/i.test(t));

/**
 * People in a list field, in order. A linked name gives its article title; a plain one (already linked elsewhere in the
 * article) gives the name, marked so the caller can check it against the film's cast.
 */
export function credited(raw: string): { title: string; plain: boolean }[] {
  const s = clean(raw).replace(/\{\{(?:plainlist|ubl|unbulleted list|plain list|hlist|flatlist)\s*\|?/gi, '\n').replace(/\{\{(?:small|nowrap|nobr)\s*\|/gi, '');
  // Bars inside links don't separate names.
  return s.replace(/\[\[[^\]]*\]\]/g, (m) => m.replace(/\|/g, '\u0001')).split(/<br\s*\/?>|\n|\*|\||\}\}/i).flatMap((item): { title: string; plain: boolean }[] => {
    const links = linkTargets(item.replace(/\u0001/g, '|'));
    if (links.length) return links.map((title) => ({ title, plain: false }));
    const name = item.replace(/<[^>]+>/g, '').replace(/\s*\(.*$/, '').trim();
    return /^\p{Lu}[^{}=[\]:]{1,40}$/u.test(name) && name.includes(' ') ? [{ title: name, plain: true }] : [];
  });
}

/** Names in a list field: links, or plain text split on breaks and bullets. A note such as "(United States)" is dropped. */
export function names(raw: string): string[] {
  const s = clean(raw);
  const split = s.replace(/\{\{(?:plainlist|ubl|unbulleted list|plain list|hlist)\s*\|?/gi, '\n').replace(/\{\{(?:small|nowrap)\s*\|/gi, '').replace(/\}\}/g, '\n').replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, '$1')
    .split(/<br\s*\/?>|\n|\*|\|/i).map((x) => x.replace(/<[^>]+>/g, '').replace(/'''?/g, '').trim()).filter((x) => x && !/[{}=[\]]/.test(x));
  // A territory on a line of its own belongs to its neighbour: "(United States)" to the name before it, "North America:" to the one after.
  const items: string[] = [];
  let label = '';
  for (const x of split) {
    if (/^\(.*\)$/.test(x)) { if (items.length) items[items.length - 1] += ` ${x}`; }
    else if (/:$/.test(x)) label = ` (${x.slice(0, -1)})`;
    else { items.push(x + label); label = ''; }
  }
  // Distribution split by territory: keep the American one when it is marked.
  const us = items.filter((x) => /united states|north america|\bU\.?S\.?A?\b|domestic/i.test(x));
  return (us.length ? us : items).map((x) => x.replace(/\s*\(.*$/, '').trim()).filter((x) => x.length > 1 && x.length < 60 && !/^\(/.test(x));
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
/** The American release from a {{Film date}} template: the date marked for the country, else one with no place (a place alone is usually a festival), else the last. */
export function releaseDate(raw: string): { year: number; month: number; day: number } | undefined {
  const m = /\{\{\s*film date([^{}]*)\}\}/i.exec(clean(raw).replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, '$1').replace(/\{\{\s*(?:nowrap|small)\s*\|([^{}]*)\}\}/gi, '$1'));
  if (!m) return undefined;
  const parts = m[1]!.split('|').slice(1).map((x) => x.trim()).filter((x) => !/^\w+\s*=/.test(x));
  const dates: { year: number; month: number; day: number; place: string }[] = [];
  for (let i = 0; i + 2 < parts.length + 1; i += 4) {
    const month = /^\d+$/.test(parts[i + 1] ?? '') ? Number(parts[i + 1]) : MONTHS.indexOf((parts[i + 1] ?? '').toLowerCase()) + 1;
    const d = { year: Number(parts[i]), month, day: Number(parts[i + 2]), place: parts[i + 3] ?? '' };
    if (d.year > 1900 && d.month >= 1 && d.month <= 12 && d.day >= 1 && d.day <= 31) dates.push(d);
  }
  const best = dates.find((d) => /united states|north america|\bU\.?S\.?A?\b/i.test(d.place)) ?? dates.find((d) => !d.place) ?? dates.at(-1);
  return best && { year: best.year, month: best.month, day: best.day };
}

export function parseInfobox(article: string): Infobox {
  const text = withoutNotes(article);
  // Rentals are the studio's share of the tickets, not the gross: only used when nothing else is given.
  const pieces = clean(field(text, 'gross')).split(/<br\s*\/?>|\n|;|\*|\bor\b/i);
  const tickets = pieces.filter((p) => !/rental/i.test(p));
  const parts = tickets.some((p) => dollars(p).length) ? tickets : pieces;
  const all = parts.flatMap(dollars);
  const near = (re: RegExp) => { for (const p of parts) if (re.test(p)) { const d = dollars(p); if (d.length) return d[0]; } return undefined; };
  const domestic = near(/domestic|united states|north america|\bU\.?S\.?\b(?!\s*\$)/i);
  const stated = near(/world|total|international/i) ?? (all.length ? Math.max(...all) : undefined);
  // A "worldwide" figure no bigger than the American one only repeats it.
  const worldwide = stated && domestic && stated <= domestic * 1.02 ? undefined : stated;
  const budget = dollars(field(text, 'budget'))[0];
  const released = releaseDate(field(text, 'released'));
  const minutes = runningTime(field(text, 'runtime'));
  return {
    ...(budget ? { budget } : {}),
    // Only an American figure: the rest of the world is unknown, so no worldwide total.
    ...(worldwide ? { worldwide } : {}), ...(domestic ? { domestic } : {}),
    ...(released ? { released } : {}),
    ...(minutes ? { minutes } : {}),
    starring: credited(field(text, 'starring')), distributors: names(field(text, 'distributor')),
  };
}
