import type { PeriodGroup } from './dto/period-report-query.dto';

/** Bucket key and bucket start (UTC, ISO weeks start on Monday) for a date. */
export function bucketOf(date: Date, group: PeriodGroup): { key: string; start: string } {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth();
  const d = date.getUTCDate();
  let start: Date;
  if (group === 'year') start = new Date(Date.UTC(y, 0, 1));
  else if (group === 'month') start = new Date(Date.UTC(y, m, 1));
  else if (group === 'week') {
    const dow = (date.getUTCDay() + 6) % 7; // Monday = 0
    start = new Date(Date.UTC(y, m, d - dow));
  } else start = new Date(Date.UTC(y, m, d));
  const iso = start.toISOString().slice(0, 10);
  return { key: iso, start: iso };
}
