import { RecurringJournalsService } from './recurring-journals.service';

describe('RecurringJournalsService.nextDate', () => {
  const service = new RecurringJournalsService({} as any, {} as any, {} as any);
  const nextDate = (date: string, frequency: string, dayOfMonth: number | null, dayOfWeek: number | null) =>
    (service as any).nextDate(new Date(`${date}T00:00:00.000Z`), frequency, dayOfMonth, dayOfWeek) as Date;

  it('clamps a monthly run on the 31st to the last day of February instead of overflowing into March', () => {
    expect(nextDate('2025-01-31', 'MONTHLY', 31, null).toISOString()).toBe('2025-02-28T00:00:00.000Z');
  });

  it('uses the leap day when the next February has 29 days', () => {
    expect(nextDate('2024-01-31', 'MONTHLY', 31, null).toISOString()).toBe('2024-02-29T00:00:00.000Z');
  });

  it('schedules the next weekly occurrence, including when the target weekday is today', () => {
    expect(nextDate('2026-06-03', 'WEEKLY', null, 3).toISOString()).toBe('2026-06-10T00:00:00.000Z');
  });

  it('uses UTC calendar dates for daily recurrence', () => {
    expect(nextDate('2026-12-31', 'DAILY', null, null).toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });
});
