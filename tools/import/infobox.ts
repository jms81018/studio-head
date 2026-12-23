/** Reads the facts we need from a film article's infobox. */
export interface Infobox { budget?: number; worldwide?: number; domestic?: number; starring: { title: string; plain: boolean }[]; distributors: string[] }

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
  const items = s.replace(/\{\{(?:plainlist|ubl|unbulleted list|plain list|hlist)\s*\|?/gi, '\n').replace(/\{\{(?:small|nowrap)\s*\|/gi, '').replace(/\}\}/g, '\n').replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, '$1')
    .split(/<br\s*\/?>|\n|\*|\|/i).map((x) => x.replace(/<[^>]+>/g, '').replace(/'''?/g, '').trim()).filter((x) => x && !/[{}=[\]]/.test(x));
  // Distribution split by territory: keep the American one when it is marked.
  const us = items.filter((x) => /united states|north america|\bU\.?S\.?A?\b|domestic/i.test(x));
  return (us.length ? us : items).map((x) => x.replace(/\s*\(.*$/, '').trim()).filter((x) => x.length > 1 && x.length < 60 && !/^\(/.test(x));
}

export function parseInfobox(text: string): Infobox {
  const gross = clean(field(text, 'gross'));
  const all = dollars(gross);
  const parts = gross.split(/<br\s*\/?>|\n|;|\*/i);
  const near = (re: RegExp) => { for (const p of parts) if (re.test(p)) { const d = dollars(p); if (d.length) return d[0]; } return undefined; };
  const domestic = near(/domestic|united states|north america|\bU\.?S\.?\b(?!\$)/i);
  const worldwide = near(/world|total|international/i) ?? (all.length ? Math.max(...all) : undefined);
  const budget = dollars(field(text, 'budget'))[0];
  return {
    ...(budget ? { budget } : {}),
    // Only an American figure: the rest of the world is unknown, so no worldwide total.
    ...(worldwide && !(domestic && all.length === 1) ? { worldwide } : {}), ...(domestic ? { domestic } : {}),
    starring: credited(field(text, 'starring')), distributors: names(field(text, 'distributor')),
  };
}
