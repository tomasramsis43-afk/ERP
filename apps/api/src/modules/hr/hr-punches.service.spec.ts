import { parsePunchTime } from './hr-punches.service';

describe('parsePunchTime', () => {
  it('keeps device wall-clock time as written', () => {
    expect(parsePunchTime('2026-12-01 08:03:00')?.toISOString()).toBe('2026-12-01T08:03:00.000Z');
    expect(parsePunchTime('2026-12-01T16:10')?.toISOString()).toBe('2026-12-01T16:10:00.000Z');
  });

  it('respects an explicit offset', () => {
    expect(parsePunchTime('2026-12-01T08:00:00+02:00')?.toISOString()).toBe('2026-12-01T06:00:00.000Z');
  });

  it('rejects empty and malformed values', () => {
    expect(parsePunchTime('')).toBeNull();
    expect(parsePunchTime('not a date')).toBeNull();
    expect(parsePunchTime(42)).toBeNull();
  });
});
