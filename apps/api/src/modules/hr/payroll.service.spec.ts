import { ForbiddenException } from '@nestjs/common';
import { tenantStorage } from '../../database/tenant-context';
import { PayrollService } from './payroll.service';

describe('PayrollService', () => {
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
