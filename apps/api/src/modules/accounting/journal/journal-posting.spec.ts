import { BadRequestException } from '@nestjs/common';
import { JournalPostingService } from './journal-posting.service';

describe('JournalPostingService party subledger validation', () => {
  function setup() {
    const accounts = [
      { id: 'ar', code: '12', isActive: true, isPostable: true },
      { id: 'cash', code: '1101', isActive: true, isPostable: true },
    ];
    const tx = {
      account: { findMany: jest.fn().mockResolvedValue(accounts) },
      fiscalPeriod: { findFirst: jest.fn().mockResolvedValue({ id: 'p1', status: 'OPEN' }) },
      customer: { findFirst: jest.fn().mockResolvedValue({ isActive: true }) },
      supplier: { findFirst: jest.fn().mockResolvedValue({ isActive: true }) },
      journalEntry: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(async ({ data }: any) => ({ id: 'e1', ...data })),
      },
    };
    const prisma = { $transaction: jest.fn(async (cb: any) => cb(tx)) } as any;
    const systemAccounts = { resolve: jest.fn().mockResolvedValue({ RECEIVABLES: 'ar', PAYABLES: 'ap' }) } as any;
    return { svc: new JournalPostingService(prisma, systemAccounts), tx, systemAccounts };
  }

  const input = {
    entryDate: new Date('2026-01-15'),
    description: 'Manual adjustment',
    source: 'MANUAL',
    lines: [
      { accountId: 'ar', debit: '100.00', credit: '0', partyType: 'CUSTOMER' as const, partyId: 'c1' },
      { accountId: 'cash', debit: '0', credit: '100.00' },
    ],
  };

  it('accepts an active party on the receivables control account', async () => {
    const { svc } = setup();
    await expect(svc.post(input)).resolves.toMatchObject({ created: true });
  });

  it('rejects a party tag on a non-control account', async () => {
    const { svc } = setup();
    await expect(svc.post({
      ...input,
      lines: [
        { accountId: 'cash', debit: '100.00', credit: '0', partyType: 'CUSTOMER', partyId: 'c1' },
        { accountId: 'ar', debit: '0', credit: '100.00' },
      ],
    } as any)).rejects.toThrow(BadRequestException);
  });

  it('rejects an inactive party', async () => {
    const { svc, tx } = setup();
    tx.customer.findFirst.mockResolvedValueOnce({ isActive: false });
    await expect(svc.post(input)).rejects.toThrow(BadRequestException);
  });
});
