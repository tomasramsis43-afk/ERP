import { SavedReportsService, sanitizeParams } from './saved-reports.service';

describe('sanitizeParams', () => {
  it('keeps only known fields and drops everything else', () => {
    expect(sanitizeParams({ preset: 'month', group: 'week', compare: 'lastYear', evil: '<script>', customerId: 'x' })).toEqual({ preset: 'month', group: 'week', compare: 'lastYear' });
  });
  it('rejects bad values', () => {
    expect(() => sanitizeParams({ preset: 'forever' })).toThrow('invalid preset');
    expect(() => sanitizeParams({ group: 'decade' })).toThrow('invalid group');
    expect(() => sanitizeParams({ compare: 'tomorrow' })).toThrow('invalid compare');
    expect(() => sanitizeParams({ from: '01/02/2026' })).toThrow('YYYY-MM-DD');
    expect(() => sanitizeParams({ preset: 'custom', from: '2026-01-01' })).toThrow('custom range needs from and to');
  });
  it('accepts a custom range', () => {
    expect(sanitizeParams({ preset: 'custom', from: '2026-01-01', to: '2026-01-31' })).toEqual({ preset: 'custom', from: '2026-01-01', to: '2026-01-31' });
  });
});

describe('SavedReportsService', () => {
  const dto = { name: 'Monthly', kind: 'sales-trend' as const, params: { preset: 'month' } };

  it('creates a report for the caller with sanitised params', async () => {
    const prisma = { savedReport: { count: jest.fn().mockResolvedValue(0), findFirst: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({ id: 's1' }) } } as any;
    await new SavedReportsService(prisma).create('u1', { ...dto, params: { preset: 'month', junk: 1 } });
    expect(prisma.savedReport.create.mock.calls[0][0].data).toMatchObject({ name: 'Monthly', createdById: 'u1', params: { preset: 'month' }, isShared: false });
  });

  it('rejects duplicates and the per-user limit', async () => {
    const dup = { savedReport: { count: jest.fn().mockResolvedValue(1), findFirst: jest.fn().mockResolvedValue({ id: 'x' }), create: jest.fn() } } as any;
    await expect(new SavedReportsService(dup).create('u1', dto)).rejects.toThrow('already exists');
    const full = { savedReport: { count: jest.fn().mockResolvedValue(50), findFirst: jest.fn(), create: jest.fn() } } as any;
    await expect(new SavedReportsService(full).create('u1', dto)).rejects.toThrow('at most 50');
    expect(full.savedReport.create).not.toHaveBeenCalled();
  });

  it('only the owner can delete; unknown ids are 404', async () => {
    const prisma = { savedReport: { findFirst: jest.fn(), delete: jest.fn() } } as any;
    const svc = new SavedReportsService(prisma);
    prisma.savedReport.findFirst.mockResolvedValueOnce(null);
    await expect(svc.remove('u1', 'nope')).rejects.toThrow('not found');
    prisma.savedReport.findFirst.mockResolvedValueOnce({ id: 's1', createdById: 'someone-else' });
    await expect(svc.remove('u1', 's1')).rejects.toThrow('only the owner');
    expect(prisma.savedReport.delete).not.toHaveBeenCalled();
    prisma.savedReport.findFirst.mockResolvedValueOnce({ id: 's1', createdById: 'u1' });
    await expect(svc.remove('u1', 's1')).resolves.toEqual({ deleted: true });
  });

  it('lists own and shared reports flagging mine', async () => {
    const prisma = { savedReport: { findMany: jest.fn().mockResolvedValue([{ id: 'a', createdById: 'u1' }, { id: 'b', createdById: 'u2' }]) } } as any;
    const rows = await new SavedReportsService(prisma).list('u1');
    expect(rows.map((r: any) => [r.id, r.mine])).toEqual([['a', true], ['b', false]]);
    expect(prisma.savedReport.findMany.mock.calls[0][0].where).toEqual({ OR: [{ createdById: 'u1' }, { isShared: true }] });
  });
});
