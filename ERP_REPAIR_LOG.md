# ERP Repair Log

## Commits
- 25d361f fix(security): password-reset token disclosure + role escalation
- bf16902 fix(audit): org/branch isolation, multi-tenant settings/periods, sales currency, withoutTenant ALS propagation

## Changed files (high level)
- prisma/schema.prisma, migrations 0030/0031, seed.ts
- prisma.service.ts (branch middleware, mergeWhere, assertBranchWrites, tenantId/branchId helpers)
- tenant-context.ts, tenant-context.interceptor.ts
- auth.service.ts (withoutTenant async), access-control.ts (new)
- admin.service.ts, sales.service.ts, stock.service.ts, inventory.service.ts
- dashboard.service.ts, inventory-reports.service.ts, leave.service.ts
- ecommerce.controller.ts, portal.service.ts
- sales-pricing.spec.ts, tenant-isolation.e2e.spec.ts, security.e2e.spec.ts

## Rollback
- Branch `erp/pre-audit-snapshot` @ bcc17c7.
