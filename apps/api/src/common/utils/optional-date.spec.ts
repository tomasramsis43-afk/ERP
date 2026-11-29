import { optionalDate } from './optional-date';

describe('optionalDate', () => {
  it('leaves the column unchanged when the field is absent', () => {
    expect(optionalDate(undefined)).toBeUndefined();
  });
  it('clears the column on an explicit null', () => {
    expect(optionalDate(null)).toBeNull();
  });
  it('parses a date or datetime to UTC midnight of that day', () => {
    expect(optionalDate('2027-03-05')?.toISOString()).toBe('2027-03-05T00:00:00.000Z');
    expect(optionalDate('2027-03-05T23:59:00Z')?.toISOString()).toBe('2027-03-05T00:00:00.000Z');
  });
});
