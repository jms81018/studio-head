import type { BalanceConfig } from '../config';
import type { Chronicle, WeeklyLogEntry } from '../model/world';

export function createChronicle(): Chronicle {
  return { weekly: [], years: [] };
}

export function logWeekly(chronicle: Chronicle, entry: WeeklyLogEntry): void {
  chronicle.weekly.push(entry);
}

const HIGHLIGHTS_PER_YEAR = 8;

/**
 * Roll weekly entries older than history.keepWeeklyYears into yearly summaries.
 * Only the chronicle is touched: the history book (films, awards) is never compacted.
 */
export function compactChronicle(cfg: BalanceConfig, chronicle: Chronicle, currentYear: number): void {
  const cutoff = currentYear - cfg.history.keepWeeklyYears;
  const keep: WeeklyLogEntry[] = [];
  const byYear = new Map(chronicle.years.map((y) => [y.year, y]));
  for (const e of chronicle.weekly) {
    if (e.date.year >= cutoff) {
      keep.push(e);
      continue;
    }
    let summary = byYear.get(e.date.year);
    if (!summary) {
      summary = { year: e.date.year, entryCounts: {}, highlights: [] };
      byYear.set(e.date.year, summary);
    }
    summary.entryCounts[e.kind] = (summary.entryCounts[e.kind] ?? 0) + 1;
    if (e.kind === 'headline' && summary.highlights.length < HIGHLIGHTS_PER_YEAR) summary.highlights.push(e.text);
  }
  chronicle.weekly = keep;
  chronicle.years = [...byYear.values()].sort((a, b) => a.year - b.year);
}
