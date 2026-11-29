import { PrismaService, upsertCreateArgs } from './prisma.service';

/** Tenant scoping rewrites findUnique to findFirst; composite selectors must be flattened. */
describe('PrismaService tenant query rewriting', () => {
  const service = new PrismaService();

  it('expands a composite unique selector into flat fields', () => {
    const flat = service['flattenUniqueWhere']('CustomerPrice', {
      customerId_productId: { customerId: 'c1', productId: 'p1' },
    });
    expect(flat).toEqual({ customerId: 'c1', productId: 'p1' });
  });

  it('expands the representative closing selector with a filter value', () => {
    const date = {};
    const flat = service['flattenUniqueWhere']('RepClosing', {
      representativeId_closingDate: { representativeId: 'r1', closingDate: date },
    });
    expect(flat).toEqual({ representativeId: 'r1', closingDate: date });
  });

  it('leaves ordinary unique fields and filters untouched', () => {
    const flat = service['flattenUniqueWhere']('Customer', {
      id: 'c1',
      AND: [{ isActive: true }],
    });
    expect(flat).toEqual({ id: 'c1', AND: [{ isActive: true }] });
  });

  it('drops upsert-only keys when converting a missing row to a create', () => {
    const args = upsertCreateArgs({
      where: { employeeId_date: { employeeId: 'e1', date: '2026-01-01' } },
      create: { employeeId: 'e1', date: '2026-01-01', status: 'PRESENT' },
      update: { status: 'ABSENT' },
      select: { id: true },
    });
    expect(args).toEqual({
      data: { employeeId: 'e1', date: '2026-01-01', status: 'PRESENT' },
      select: { id: true },
    });
  });
});
