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

import { comparisonRange, pctChange } from './period-buckets';

describe('comparisonRange', () => {
  it('previous: equally long range right before from', () => {
    expect(comparisonRange('2026-03-01', '2026-03-31', 'previous')).toEqual({ from: '2026-01-29', to: '2026-02-28' });
    expect(comparisonRange('2026-12-02', '2026-12-02', 'previous')).toEqual({ from: '2026-12-01', to: '2026-12-01' });
  });
  it('lastYear: same dates a year earlier, leap day clamps to 28 Feb', () => {
    expect(comparisonRange('2026-03-01', '2026-03-31', 'lastYear')).toEqual({ from: '2025-03-01', to: '2025-03-31' });
    expect(comparisonRange('2028-02-29', '2028-03-10', 'lastYear')).toEqual({ from: '2027-02-28', to: '2027-03-10' });
  });
});

describe('pctChange', () => {
  it('computes the change and returns null for a zero base', () => {
    expect(pctChange('150.00', '100.00')).toBe('50.00');
    expect(pctChange('50', '100')).toBe('-50.00');
    expect(pctChange('10', '0')).toBeNull();
    expect(pctChange('-50', '-100')).toBe('50.00');
  });
});
