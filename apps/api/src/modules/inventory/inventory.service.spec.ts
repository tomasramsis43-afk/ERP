import { InventoryService } from './inventory.service';

describe('InventoryService low-stock tenant isolation', () => {
  it('applies the tenant predicate to both stock balances and joined products in raw SQL', async () => {
    const queryRaw = jest.fn().mockResolvedValue([]);
    const prisma = {
      representative: { findUnique: jest.fn() },
      tenantId: jest.fn().mockResolvedValue('tenant-a'),
      branchId: jest.fn().mockReturnValue('branch-a'),
      $queryRaw: queryRaw,
      stockBalance: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new InventoryService(
      prisma as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
    const user = { id: 'user-a', roles: [], permissions: [] } as any;

    await service.balances({ page: 1, pageSize: 10, skip: 0 } as any, { lowOnly: true, productId: 'product-a' }, user);

    expect(queryRaw).toHaveBeenCalledTimes(1);
    const query = queryRaw.mock.calls[0][0];
    const sql = String(query.sql ?? query.text ?? query.strings?.join(''));
    expect(sql).toContain('b."organizationId"');
    expect(sql).toContain('p."organizationId"');
    expect(sql).toContain('b."productId"');
    expect(query.values).toContain('tenant-a');
    expect(query.values).toContain('product-a');
    expect(query.values).toContain('branch-a');
  });
});
