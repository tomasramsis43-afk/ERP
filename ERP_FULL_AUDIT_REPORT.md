# ERP Full Audit Report

Branch: `erp/full-audit-repair` (pushed). Rollback branch: `erp/pre-audit-snapshot` @ `bcc17c7`.

## Scope
Full audit of NestJS API + Next.js web + Expo mobile + Prisma/PostgreSQL accounting engine. Phases 0-12.

## Completed work
- P0 security: password-reset token disclosure (SHA-256 hash, no plaintext in response), constant-time login, role/permission escalation guards (`common/access-control.ts`).
- P0 tenant isolation: StockBalance raw-SQL org stamping; Setting & FiscalPeriod org-scoped (composite keys); full branch isolation via Prisma middleware (warehouse-linked models); AsyncLocalStorage propagation fix in `withoutTenant`.
- Sales multi-currency: default base price no longer multiplied by rate; discount converted to base; approval threshold on base amounts.
- Raw SQL tenant/branch scoping in inventory + dashboard reports.
- DB migrations 0030 (fixed: ALTER INDEX), 0031 (org-scoped settings/periods/stock repair).

## Tests
- Unit: 33 suites / 140 tests pass.
- E2E (PostgreSQL): security (12), branches (1), tenant-isolation (4) pass.
- Mobile: 20 suites / 105 tests; Web: 3 suites / 11 tests (baseline).
- `prisma migrate diff --exit-code`: No difference.

## Remaining / needing approval
- SYSTEM_ADMIN review (cross-tenant header) — recorded, not changed.
- Render deployment not executed (no credentials).
- DB-dependent tests run via CI PR.

## Commit
- bf16902 (latest on branch)
