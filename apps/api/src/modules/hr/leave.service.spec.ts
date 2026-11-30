import { BadRequestException, ConflictException } from '@nestjs/common';
import { currentTenant, tenantStorage } from '../../database/tenant-context';
import { LeaveService } from './leave.service';

const pendingLeave = {
  id: 'leave-1',
  employeeId: 'employee-1',
  type: 'SICK',
  fromDate: new Date('2026-11-12T00:00:00.000Z'),
  toDate: new Date('2026-11-12T00:00:00.000Z'),
  days: 1,
  status: 'PENDING',
};

describe('LeaveService', () => {
  it('checks posted payroll across the whole organization before approving leave', async () => {
    let lockScope: ReturnType<typeof currentTenant>;
    const tx = {
      leaveRequest: {
        findUnique: jest.fn().mockResolvedValue(pendingLeave),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      payrollRun: {
        findMany: jest.fn().mockImplementation(async () => {
          lockScope = currentTenant();
          return [{ period: '2026-11' }];
        }),
      },
      attendance: { upsert: jest.fn() },
    };
    const prisma = { $transaction: jest.fn((work: (client: typeof tx) => unknown) => work(tx)) };
    const service = new LeaveService(prisma as never, {} as never);

    await tenantStorage.run(
      { organizationId: 'org-1', branchId: 'branch-1', bypass: false },
      async () => {
        await expect(service.decide('leave-1', true, 'manager-1')).rejects.toBeInstanceOf(BadRequestException);
      },
    );

    expect(lockScope).toEqual({ organizationId: 'org-1', branchId: null, bypass: false });
    expect(tx.attendance.upsert).not.toHaveBeenCalled();
  });

  it('does not count the leave being approved twice against annual entitlement', async () => {
    const annualLeave = { ...pendingLeave, type: 'ANNUAL' };
    const tx = {
      leaveRequest: {
        findUnique: jest.fn().mockResolvedValueOnce(annualLeave).mockResolvedValueOnce({ ...annualLeave, status: 'APPROVED' }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        aggregate: jest.fn().mockResolvedValue({ _sum: { days: 20 } }),
      },
      payrollRun: { findMany: jest.fn().mockResolvedValue([]) },
      attendance: { upsert: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      $transaction: jest.fn((work: (client: typeof tx) => unknown) => work(tx)),
      setting: { findFirst: jest.fn().mockResolvedValue({ value: 21 }) },
    };
    const service = new LeaveService(prisma as never, { record: jest.fn().mockResolvedValue(undefined) } as never);

    await expect(service.decide('leave-1', true, 'manager-1')).resolves.toMatchObject({ status: 'APPROVED' });
    expect(tx.leaveRequest.aggregate).toHaveBeenCalledWith({
      where: {
        id: { not: 'leave-1' },
        employeeId: 'employee-1',
        type: 'ANNUAL',
        status: 'APPROVED',
        fromDate: { gte: new Date('2026-01-01T00:00:00.000Z'), lte: new Date('2026-12-31T00:00:00.000Z') },
      },
      _sum: { days: true },
    });
    expect(tx.attendance.upsert).toHaveBeenCalledTimes(1);
  });

  it('allows only one concurrent decision of a pending leave request', async () => {
    const tx = {
      leaveRequest: {
        findUnique: jest.fn().mockResolvedValue(pendingLeave),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      payrollRun: { findMany: jest.fn() },
      attendance: { upsert: jest.fn() },
    };
    const prisma = { $transaction: jest.fn((work: (client: typeof tx) => unknown) => work(tx)) };
    const service = new LeaveService(prisma as never, {} as never);

    await expect(service.decide('leave-1', true, 'manager-1')).rejects.toBeInstanceOf(ConflictException);
    expect(tx.leaveRequest.updateMany).toHaveBeenCalledWith({
      where: { id: 'leave-1', status: 'PENDING' },
      data: { status: 'APPROVED', decidedById: 'manager-1', decidedAt: expect.any(Date) },
    });
    expect(tx.attendance.upsert).not.toHaveBeenCalled();
  });
});
