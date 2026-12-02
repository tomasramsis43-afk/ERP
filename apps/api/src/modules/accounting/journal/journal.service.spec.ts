import { JournalService } from './journal.service';

describe('JournalService.postDraft concurrency', () => {
  function setup(lockedEntryStatus: 'DRAFT' | 'POSTED' = 'DRAFT') {
    const events: string[] = [];
    const entry = {
      id: 'entry-1',
      organizationId: 'org-1',
      status: lockedEntryStatus,
      entryDate: new Date('2026-01-15T00:00:00.000Z'),
      createdById: 'creator-1',
      lines: [
        { accountId: 'cash', debit: { toString: () => '100.00' }, credit: { toString: () => '0.00' } },
        { accountId: 'sales', debit: { toString: () => '0.00' }, credit: { toString: () => '100.00' } },
      ],
    };
    const tx = {
      $queryRaw: jest.fn(async () => { events.push('lock-entry'); return [{ id: entry.id }]; }),
      journalEntry: {
        findUnique: jest.fn(async () => { events.push('read-locked-entry'); return entry; }),
        update: jest.fn(async () => { events.push('post-entry'); return { ...entry, status: 'POSTED' }; }),
      },
    };
    const prisma = {
      journalEntry: { findUnique: jest.fn(async () => entry) },
      $transaction: jest.fn(async (callback: any) => callback(tx)),
    } as any;
    const posting = { assertPeriodOpen: jest.fn(async () => { events.push('check-period'); return 'period-1'; }) } as any;
    const audit = { record: jest.fn().mockResolvedValue(undefined) } as any;
    const policy = { journalThreshold: jest.fn().mockResolvedValue('1000000') } as any;
    return { service: new JournalService(prisma, posting, audit, policy), prisma, tx, events, posting, audit };
  }

  it('locks and re-reads the draft before validating and posting it', async () => {
    const { service, tx, events, posting, audit } = setup();
    await service.postDraft('entry-1', 'approver-1');
    expect(events).toEqual(['lock-entry', 'read-locked-entry', 'check-period', 'post-entry']);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(posting.assertPeriodOpen).toHaveBeenCalledTimes(1);
    expect(audit.record).toHaveBeenCalledTimes(1);
  });

  it('does not post or audit when another approver already posted the draft', async () => {
    const { service, tx, events, audit } = setup('POSTED');
    await expect(service.postDraft('entry-1', 'approver-2')).rejects.toThrow('Only draft entries can be posted');
    expect(events).toEqual(['lock-entry', 'read-locked-entry']);
    expect(tx.journalEntry.update).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });
});
