import type { GameDate } from '../../../engine';

export const money = (v: number) => {
  const a = Math.abs(v);
  const s = a >= 1e9 ? `$${(a / 1e9).toFixed(2)}B` : a >= 1e6 ? `$${(a / 1e6).toFixed(1)}M` : `$${Math.round(a / 1e3)}K`;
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

export const personName = (p: { name: { first: string; last: string; billing?: string } }) => p.name.billing ?? `${p.name.first} ${p.name.last}`;

/** CSS class for a 0–100 stat. */
export const statClass = (v: number) => (v >= 75 ? 'hi' : v >= 55 ? 'mid' : v >= 35 ? 'lo' : 'vlo');

export const seasonLabel = (s: number) => (s >= 1.25 ? 'Peak season' : s >= 1.1 ? 'Busy season' : s >= 0.95 ? 'Normal' : 'Quiet season');
