import { bucketOf } from './period-buckets';

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);

describe('bucketOf', () => {
  it('keeps the day as is', () => expect(bucketOf(d('2026-03-15'), 'day').key).toBe('2026-03-15'));
  it('starts weeks on Monday', () => {
    expect(bucketOf(d('2026-12-02'), 'week').key).toBe('2026-11-30'); // Wednesday
    expect(bucketOf(d('2026-11-30'), 'week').key).toBe('2026-11-30'); // Monday
    expect(bucketOf(d('2026-12-06'), 'week').key).toBe('2026-11-30'); // Sunday
  });
  it('crosses a year boundary for weeks', () => expect(bucketOf(d('2027-01-01'), 'week').key).toBe('2026-12-28'));
  it('uses the first of the month and year', () => {
    expect(bucketOf(d('2026-02-28'), 'month').key).toBe('2026-02-01');
    expect(bucketOf(d('2026-12-31'), 'year').key).toBe('2026-01-01');
  });
});
