import { ForbiddenException } from '@nestjs/common';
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

describe('PrismaService branch scoping', () => {
  const service = new PrismaService();

  it('confines documents to the warehouses of the actor branch', () => {
    expect(service['branchWhere']('SalesInvoice', 'b1')).toEqual({ warehouse: { branchId: 'b1' } });
    expect(service['branchWhere']('StockMovement', 'b1')).toEqual({ warehouse: { branchId: 'b1' } });
  });

  it('scopes warehouses and branches directly', () => {
    expect(service['branchWhere']('Warehouse', 'b1')).toEqual({ branchId: 'b1' });
    expect(service['branchWhere']('Branch', 'b1')).toEqual({ id: 'b1' });
  });

  it('matches either side of a stock transfer', () => {
    expect(service['branchWhere']('StockTransfer', 'b1')).toEqual({
      OR: [{ from: { branchId: 'b1' } }, { to: { branchId: 'b1' } }],
    });
  });

  it('scopes treasury, ledger and HR records to the actor branch', () => {
    expect(service['branchWhere']('FinancialAccount', 'b1')).toEqual({ branchId: 'b1' });
    expect(service['branchWhere']('JournalEntry', 'b1')).toEqual({ branchId: 'b1' });
    expect(service['branchWhere']('PayrollRun', 'b1')).toEqual({ branchId: 'b1' });
    expect(service['branchWhere']('Employee', 'b1')).toEqual({ branchId: 'b1' });
  });

  it('inherits the branch through parent relations', () => {
    expect(service['branchWhere']('JournalLine', 'b1')).toEqual({ entry: { branchId: 'b1' } });
    expect(service['branchWhere']('Cheque', 'b1')).toEqual({ financialAccount: { branchId: 'b1' } });
    expect(service['branchWhere']('Voucher', 'b1')).toEqual({
      OR: [{ financialAccount: { branchId: 'b1' } }, { toFinancialAccount: { branchId: 'b1' } }],
    });
    expect(service['branchWhere']('PayrollLine', 'b1')).toEqual({ run: { branchId: 'b1' } });
    expect(service['branchWhere']('Attendance', 'b1')).toEqual({ employee: { branchId: 'b1' } });
    expect(service['branchWhere']('CommissionEntry', 'b1')).toEqual({
      representative: { financialAccount: { branchId: 'b1' } },
    });
  });

  it('rejects HR writes that reference an employee outside the actor branch', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    Object.defineProperty(service, 'employee', { value: { findMany }, configurable: true });

    await expect(
      service['assertEmployeeBranchWrites']('Attendance', { employeeId: 'e2' }, 'b1', 'o1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(findMany).toHaveBeenCalledWith({
      where: { id: { in: ['e2'] }, organizationId: 'o1', branchId: 'b1' },
      select: { id: true },
    });
  });

  it('allows HR writes when every referenced employee belongs to the actor branch', async () => {
    const findMany = jest.fn().mockResolvedValue([{ id: 'e1' }]);
    Object.defineProperty(service, 'employee', { value: { findMany }, configurable: true });

    await expect(
      service['assertEmployeeBranchWrites']('LeaveRequest', { employeeId: 'e1' }, 'b1', 'o1'),
    ).resolves.toBeUndefined();
  });

  it('stamps the actor branch on branch-owned records', () => {
    const row: Record<string, unknown> = {};
    service['stampBranchCreate'](row, 'JournalEntry', 'b1');
    expect(row.branchId).toBe('b1');
  });

  it('leaves organization-wide master data unrestricted', () => {
    expect(service['branchWhere']('Customer', 'b1')).toBeNull();
    expect(service['branchWhere']('Product', 'b1')).toBeNull();
  });

  it('combines the existing predicate with the branch predicate', () => {
    expect(service['mergeWhere']({ id: 'x' }, { warehouse: { branchId: 'b1' } })).toEqual({
      AND: [{ id: 'x' }, { warehouse: { branchId: 'b1' } }],
    });
    expect(service['mergeWhere']({ id: 'x' }, null)).toEqual({ id: 'x' });
  });

  it('collects warehouse ids from nested writes', () => {
    const ids = new Set<string>();
    service['collectWarehouseIds'](
      'SalesInvoice',
      {
        warehouseId: 'w1',
        lines: { create: [{ warehouseId: 'w2' }, { warehouseId: 'w3' }] },
      },
      ids,
    );
    expect([...ids].sort()).toEqual(['w1', 'w2', 'w3']);
  });

  it('collects a connected warehouse id on update', () => {
    const ids = new Set<string>();
    service['collectWarehouseIds']('SalesInvoice', { warehouse: { connect: { id: 'w9' } } }, ids);
    expect([...ids]).toEqual(['w9']);
  });
});
