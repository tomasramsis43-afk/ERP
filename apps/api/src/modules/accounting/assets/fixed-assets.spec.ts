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


describe('FixedAssetsService depreciation/disposal concurrency', () => {
  it('locks and re-reads the asset before calculating a depreciation period', async () => {
    const events: string[] = [];
    const asset = {
      id: 'a1',
      organizationId: 'org1',
      status: 'ACTIVE',
      cost: { toString: () => '1200.00' },
      salvageValue: { toString: () => '0.00' },
      accumulatedDepreciation: { toString: () => '0.00' },
      usefulLifeMonths: 12,
      depreciationExpenseAccountId: 'de',
      accumulatedDepreciationAccountId: 'ad',
    };
    const tx = {
      fixedAsset: {
        findUnique: jest.fn(async () => { events.push('read-asset'); return asset; }),
        update: jest.fn(async () => { events.push('update-asset'); return asset; }),
      },
      assetDepreciation: {
        findUnique: jest.fn(async () => { events.push('check-period'); return null; }),
        create: jest.fn(async () => { events.push('create-depreciation'); return { id: 'd1' }; }),
      },
      $queryRaw: jest.fn(async () => { events.push('lock-asset'); return [{ id: 'a1' }]; }),
    };
    const prisma = { $transaction: jest.fn(async (cb: any) => cb(tx)) } as any;
    const posting = { post: jest.fn(async () => ({ entry: { id: 'j1' } })) } as any;
    const svc = new FixedAssetsService(prisma, posting, {} as any, { record: jest.fn() } as any);

    await svc.depreciate('a1', { period: '2026-01' } as any, 'user1');
    expect(events).toEqual(['read-asset', 'lock-asset', 'read-asset', 'check-period', 'create-depreciation', 'update-asset']);
    expect(posting.post).toHaveBeenCalledTimes(1);
  });

  it('uses the same asset row lock before disposing an asset', async () => {
    const events: string[] = [];
    const asset = { id: 'a1', organizationId: 'org1', status: 'ACTIVE' };
    const tx = {
      fixedAsset: {
        findUnique: jest.fn(async () => { events.push('read-asset'); return asset; }),
        update: jest.fn(async () => { events.push('dispose-asset'); return { ...asset, status: 'DISPOSED' }; }),
      },
      $queryRaw: jest.fn(async () => { events.push('lock-asset'); return [{ id: 'a1' }]; }),
    };
    const prisma = { $transaction: jest.fn(async (cb: any) => cb(tx)) } as any;
    const svc = new FixedAssetsService(prisma, {} as any, {} as any, { record: jest.fn() } as any);

    await svc.dispose('a1', { disposalDate: '2026-01-31' } as any, 'user1');
    expect(events).toEqual(['read-asset', 'lock-asset', 'read-asset', 'dispose-asset']);
  });
});
