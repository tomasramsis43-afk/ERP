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

export type CompareMode = 'previous' | 'lastYear';

const DAY = 86_400_000;
const parse = (s: string) => new Date(`${s}T00:00:00.000Z`);
const fmt = (d: Date) => d.toISOString().slice(0, 10);

/** Same dates one year earlier; 29 Feb falls back to 28 Feb so the range never grows. */
function minusYear(d: Date): Date {
  const y = d.getUTCFullYear() - 1;
  const m = d.getUTCMonth();
  const day = d.getUTCDate();
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(day, last)));
}

/**
 * The range to compare against: `previous` is the equally long range right before `from`,
 * `lastYear` is the same calendar dates one year earlier.
 */
export function comparisonRange(from: string, to: string, mode: CompareMode): { from: string; to: string } {
  const f = parse(from);
  const t = parse(to);
  if (mode === 'lastYear') return { from: fmt(minusYear(f)), to: fmt(minusYear(t)) };
  const days = Math.round((t.getTime() - f.getTime()) / DAY) + 1;
  return { from: fmt(new Date(f.getTime() - days * DAY)), to: fmt(new Date(f.getTime() - DAY)) };
}

/** Percentage change as a 2-decimal string, or null when the base is zero (no meaningful ratio). */
export function pctChange(current: string | number, previous: string | number): string | null {
  const p = Number(previous);
  if (!p) return null;
  return (((Number(current) - p) / Math.abs(p)) * 100).toFixed(2);
}
