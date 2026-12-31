import { billedAs } from '../../../engine';
import type { GameDate } from '../../../engine';

export const money = (v: number) => {
  const a = Math.abs(v);
  const s = a >= 1e9 ? `$${(a / 1e9).toFixed(2)}B` : a >= 1e6 ? `$${(a / 1e6).toFixed(1)}M` : a < 500 ? '$0' : `$${Math.round(a / 1e3)}K`;
  return v < 0 ? `−${s}` : s;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Jun 14, 1985" style date for a game week (weeks start on the year's first Friday, roughly). */
export const dateLabel = (d: GameDate) => {
  const day = (d.week - 1) * 7 + 4;
  const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let m = 0;
  let rest = day;
  while (m < 11 && rest >= lengths[m]!) { rest -= lengths[m]!; m++; }
  return `${MONTHS[m]} ${rest + 1}, ${d.year}`;
};

export const shortId = (id: string) => id.slice(id.indexOf('.') + 1);

export const personName = (p: { name: { first: string; last: string; billing?: string } }) => billedAs(p.name);

/** CSS class for a 0–100 stat. */
export const statClass = (v: number) => (v >= 75 ? 'hi' : v >= 55 ? 'mid' : v >= 35 ? 'lo' : 'vlo');

/** How full a weekend is. The figure counts the weekend after at half weight, so an ordinary one reads about 1.5. */
export const crowdLevel = (crowding: number): 'open' | 'busy' | 'crowded' => (crowding > 1.9 ? 'crowded' : crowding > 1.5 ? 'busy' : 'open');
export const seasonLabel = (s: number) => (s >= 1.25 ? 'Peak season' : s >= 1.1 ? 'Busy season' : s >= 0.95 ? 'Normal' : 'Quiet season');

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
export const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};
/** Text colour for a coloured band: the preferred one if it can be read there, else white or near-black. */
export const textOn = (bg: string, preferred = '#ffffff') =>
  contrast(bg, preferred) >= 4.5 ? preferred : contrast(bg, '#ffffff') >= contrast(bg, '#16130f') ? '#ffffff' : '#16130f';
