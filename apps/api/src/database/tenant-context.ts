import { AsyncLocalStorage } from 'node:async_hooks';

export interface TenantContext {
  /** Organization owning the current request. Null only for explicitly cross-tenant system operations. */
  organizationId: string | null;
  /** SYSTEM_ADMIN with the `x-tenant-mode: all` header may intentionally see every organization. */
  bypass: boolean;
  /**
   * Branch the request is confined to. Null/undefined means every branch of the organization
   * (system administrators, general managers and background jobs). The Prisma middleware turns
   * this into warehouse relation filters so a branch user cannot read or write another branch's
   * documents by changing an id.
   */
  branchId?: string | null;
}

export const tenantStorage = new AsyncLocalStorage<TenantContext>();

export function currentTenant(): TenantContext | undefined {
  return tenantStorage.getStore();
}

/**
 * Runs a tenant-owned operation across all branches of the current organization.
 * Use only for organization-wide controls (for example, a posted payroll lock),
 * never to return branch-owned business records to a branch user.
 */
export function runOrganizationScope<T>(operation: () => T, organizationId?: string | null): T {
  const current = currentTenant();
  return tenantStorage.run(
    { organizationId: organizationId ?? current?.organizationId ?? null, branchId: null, bypass: false },
    operation,
  );
}
