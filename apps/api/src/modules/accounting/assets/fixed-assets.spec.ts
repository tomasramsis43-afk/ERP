import { FixedAssetsService } from './fixed-assets.service';

describe('FixedAssetsService.create', () => {
  it('reads the new asset inside the transaction so creation does not fail with 404', async () => {
    const asset = { id: 'a1', code: 'ASSET-1', cost: { toString: () => '100.00' } };
    const tx = {
      fixedAsset: {
        create: jest.fn().mockResolvedValue(asset),
        findUnique: jest.fn().mockResolvedValue(asset),
        update: jest.fn().mockResolvedValue(asset),
      },
    };
    const prisma = {
      // The outer client deliberately cannot see the uncommitted row.
      fixedAsset: { findUnique: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn(async (cb: any) => cb(tx)),
    } as any;
    const accounts = { resolve: jest.fn().mockResolvedValue({ FIXED_ASSETS: 'fa', DEPRECIATION_EXPENSE: 'de', ACCUMULATED_DEPRECIATION: 'ad' }) } as any;
    const svc = new FixedAssetsService(prisma, {} as any, accounts, { record: jest.fn() } as any);

    await expect(
      svc.create({ code: 'ASSET-1', nameAr: 'أصل', purchaseDate: '2026-01-01', cost: '100.00', usefulLifeMonths: 12, idempotencyKey: 'asset-create-1' } as any, 'user-1'),
    ).resolves.toEqual(asset);
    expect(tx.fixedAsset.findUnique).toHaveBeenCalled();
  });
});
