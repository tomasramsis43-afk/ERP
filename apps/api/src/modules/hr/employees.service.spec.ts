import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { EmployeesService } from './employees.service';

describe('EmployeesService', () => {
  it('maps organization-wide employee uniqueness conflicts to HTTP 409', async () => {
    const prisma = {
      employee: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockRejectedValue(
          new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
            code: 'P2002',
            clientVersion: 'test',
            meta: { target: ['organizationId', 'code'] },
          }),
        ),
      },
    };
    const service = new EmployeesService(prisma as never, {} as never);

    await expect(
      service.create(
        {
          code: 'EMP-001',
          nameAr: 'موظف اختبار',
          hireDate: '2026-01-01',
          baseSalary: '5000.00',
        },
        'actor-1',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
