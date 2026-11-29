import { AsyncLocalStorage } from 'node:async_hooks';

export interface TenantContext {
  /** Organization owning the current request. Null only for explicitly cross-tenant system operations. */
  organizationId: string | null;
  /** SYSTEM_ADMIN with the `x-tenant-mode: all` header may intentionally see every organization. */
  bypass: boolean;
}

export const tenantStorage = new AsyncLocalStorage<TenantContext>();

export function currentTenant(): TenantContext | undefined {
  return tenantStorage.getStore();
}
