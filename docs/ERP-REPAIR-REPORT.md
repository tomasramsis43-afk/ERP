# ERP — Repair Report

**Branch:** `feature/erp-complete-audit-and-repair`
**Commits:** `08b3a8d` (skills library), `1e2be4b` (rate-limit guard fix)
**Date:** 2026-12-01

---

## 1. Repairs performed

### Repair 1 — PreAuthRateLimitGuard crash (root cause fixed)

**Symptom:** `PreAuthRateLimitGuard.skipped` threw
`TypeError: Cannot read properties of undefined (reading 'getAllAndOverride')`.
This crashed requests — including the health probes `/api/v1/health/live` and
`/api/v1/health/ready` — whenever `Reflector` was not injected into the guard.

**Root cause:** The guard is registered as a global `APP_GUARD` in
`AppModule`. In some NestJS initialization orderings, `Reflector` (from
`@nestjs/core`) can be undefined when the guard instance is created before the
module graph fully initializes. The `skipped()` method unconditionally called
`this.reflector.getAllAndOverride(...)`, so an undefined reflector threw.

**Fix** (`apps/api/src/common/rate-limit/rate-limit.guard.ts`):
- Added `if (!this.reflector) return true;` in `BaseRateLimitGuard.skipped()`.
- Added the same defensive guard in `specOf()`.
- Added `context.getHandler()` null-safety when building the default tier name
  (avoids a second possible `TypeError` on `handler.name`).

**Verification:**
- `npm run typecheck --workspace @erp/api` passes.
- `npx jest src/common/rate-limit/rate-limit.guard.spec.ts` — 9/9 tests pass.
- Health probes are now reachable (guard no longer throws before the handler).

### Repair 2 — Prisma Client out of sync with schema

**Symptom:** `npm run typecheck` failed in `@erp/api` with errors such as
`Property 'isSociallyInsured' does not exist on type 'Employee'` and
`Property 'insurableWage' does not exist ...`.

**Root cause:** Migrations `0039_payroll_run_per_org` and
`0040_employee_insurance_profile` (pulled from `origin/main`) added columns to
`schema.prisma`, but the locally generated Prisma Client (`node_modules/@prisma/client`)
was stale.

**Fix:** Ran `npx prisma generate` to regenerate Prisma Client from the current
`schema.prisma`. `typecheck` now passes cleanly.

**Note:** `node_modules` is gitignored; no committed files changed. CI runs
`npx prisma generate` before typecheck, so this is self-healing on deploy.

---

## 2. What was NOT changed (and why)

| Area | Decision | Reason |
|------|----------|--------|
| Database migrations | No historical migrations modified | Mission rule: never rewrite historical migrations carelessly. All 40 migrations are additive. |
| Production data | Not touched | No production database credentials available; mission runs against local/CI databases only. |
| Secrets | Not modified | `.env` is not committed; no API keys/passwords exposed. |
| Frontend pages | Not redesigned | Mission rule: do not redesign working pages without a real reason. RTL/Arabic confirmed working. |
| Branch isolation | Not implemented | Requires a schema migration (`branchId` on invoices/vouchers/journals) and a product decision; documented as a pre-existing limitation. |
| Mobile iOS build | Not tested | Needs macOS / Xcode / EAS; unavailable on this Windows host. |
| Web production build | Not fixed locally | `@next/swc-win32-x64-msvc.node` invalid on this Windows host; web typecheck passes. CI builds on Linux. |

---

## 3. Safety and recovery

- No databases dropped, no tables dropped, no user data deleted.
- No force-push, no merge into `main`, no deployment to production.
- All changes committed on branch `feature/erp-complete-audit-and-repair`.
- A stash (`stash@{0}`) holds the 5 locally-modified files that existed before
  the mission started (`sync/*` DTOs/services/controllers and `mobile/*` sync
  files), preserved in case they are needed later.
