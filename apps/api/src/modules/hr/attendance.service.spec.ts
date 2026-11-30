import { BadRequestException } from '@nestjs/common';
import { currentTenant, tenantStorage } from '../../database/tenant-context';
import { AttendanceService } from './attendance.service';

describe('AttendanceService', () => {
  it('checks the organization-wide payroll lock for branch operators', async () => {
    let lockScope: ReturnType<typeof currentTenant>;
    const prisma = {
      employee: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'employee-1',
          isActive: true,
          hireDate: new Date('2020-01-01T00:00:00.000Z'),
        }),
      },
      payrollRun: {
        findFirst: jest.fn().mockImplementation(async () => {
          lockScope = currentTenant();
          return { id: 'payroll-1' };
        }),
      },
      attendance: { upsert: jest.fn() },
    };
    const service = new AttendanceService(prisma as never);

    await tenantStorage.run(
      { organizationId: 'org-1', branchId: 'branch-1', bypass: false },
      async () => {
        await expect(
          service.record({ employeeId: 'employee-1', date: '2026-11-01', status: 'PRESENT' } as never),
        ).rejects.toBeInstanceOf(BadRequestException);
      },
    );

    expect(lockScope).toEqual({ organizationId: 'org-1', branchId: null, bypass: false });
    expect(prisma.attendance.upsert).not.toHaveBeenCalled();
  });
});
