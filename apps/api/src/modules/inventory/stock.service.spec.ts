import { dec } from '@erp/accounting-engine';
import { StockService } from './stock.service';

describe('StockService tenant-safe stock aggregates', () => {
  const makeTx = () => ({
    $queryRaw: jest.fn().mockResolvedValue([{ total: '10' }]),
    product: { update: jest.fn().mockResolvedValue({}) },
  });

  function expectOrganizationScopedQuery(query: any) {
    const sql = String(query.sql ?? query.text ?? query.strings?.join(''));
    expect(sql).toContain('JOIN "Product" p');
    expect(sql).toContain('COALESCE(b."organizationId", default_org_id())');
    expect(sql).toContain('COALESCE(p."organizationId", default_org_id())');
  }

  it('limits total on-hand quantity to the owning product organization', async () => {
    const tx = makeTx();
    const service = new StockService();

    const result = await (service as any).totalOnHand(tx, 'product-a');

    expect(result.toString()).toBe('10');
    expectOrganizationScopedQuery(tx.$queryRaw.mock.calls[0][0]);
  });

  it('limits weighted-average cost inputs to the owning product organization', async () => {
    const tx = makeTx();
    const service = new StockService();

    await (service as any).updateAverageCost(tx, 'product-a', dec('10'), dec('2'), dec('12'));

    expectOrganizationScopedQuery(tx.$queryRaw.mock.calls[0][0]);
    expect(tx.product.update).toHaveBeenCalledTimes(1);
  });
});
