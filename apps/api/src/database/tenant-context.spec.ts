import { currentTenant, runOrganizationScope, tenantStorage } from './tenant-context';

describe('runOrganizationScope', () => {
  it('preserves the organization while removing branch and cross-tenant bypass scope', async () => {
    const seen = await tenantStorage.run(
      { organizationId: 'org-1', branchId: 'branch-1', bypass: true },
      () => runOrganizationScope(() => currentTenant()),
    );

    expect(seen).toEqual({ organizationId: 'org-1', branchId: null, bypass: false });
  });
});
