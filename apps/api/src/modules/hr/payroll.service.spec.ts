import { ConflictException, ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { tenantStorage } from '../../database/tenant-context';
import { PayrollService } from './payroll.service';

describe('PayrollService', () => {
  it('does not post end-of-service twice when another request already terminated the employee', async () => {
    const employee = {
      id: 'employee-1',
      code: 'EMP-001',
      hireDate: new Date('2020-01-01T00:00:00.000Z'),
      baseSalary: new Prisma.Decimal('5000'),
      allowance: new Prisma.Decimal('0'),
      terminationDate: null,
      isActive: true,
    };
    const tx = {
      employee: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        findUnique: jest.fn(),
      },
    };
    const prisma = {
      employee: { findUnique: jest.fn().mockResolvedValue(employee) },
      $transaction: jest.fn((work: (client: typeof tx) => unknown) => work(tx)),
    };
    const posting = { post: jest.fn() };
    const accounts = {
      resolve: jest.fn().mockResolvedValue({
        END_OF_SERVICE_EXPENSE: 'expense-account',
        END_OF_SERVICE_PAYABLE: 'payable-account',
      }),
    };
    const service = new PayrollService(prisma as never, posting as never, accounts as never, {} as never, {} as never);

    await expect(
      service.endOfService('employee-1', { terminationDate: '2026-11-01', idempotencyKey: 'termination-001' }, 'actor-1'),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(tx.employee.updateMany).toHaveBeenCalledWith({
      where: { id: 'employee-1', isActive: true, terminationDate: null },
      data: { isActive: false, terminationDate: new Date('2026-11-01T00:00:00.000Z') },
    });
    expect(posting.post).not.toHaveBeenCalled();
  });

  it('rejects payroll creation from a branch-scoped operator', async () => {
    const service = new PayrollService({} as never, {} as never, {} as never, {} as never, {} as never);

    await tenantStorage.run(
      { organizationId: 'org-1', branchId: 'branch-1', bypass: false },
      async () => {
        await expect(service.run('2026-11', 'user-1')).rejects.toBeInstanceOf(ForbiddenException);
      },
    );
  });
});
