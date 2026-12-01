# ERP — Security Audit

**Branch:** `feature/erp-complete-audit-and-repair`
**Date:** 2026-12-01
**Method:** Static code review + automated unit tests (no production credentials available; no live production database scanned)

---

## 1. Authentication

| Check | Result | Evidence |
|-------|--------|----------|
| Password hashing | PASS | bcrypt cost 12 (`apps/api/src/modules/auth/auth.service.ts`) |
| Timing-safe compare for unknown emails | PASS | Dummy hash compared even when email unknown; prevents account enumeration |
| Login lockout | PASS | 5 failed attempts → 15-minute lockout, persisted in `LoginAttempt` table (survives restarts, shared across instances) |
| Refresh tokens | PASS | SHA-256 hashed in DB; rotation on reuse (reuse revokes entire token family); 7-day expiry |
| JWT access token | PASS | 15-minute TTL, signed with `JWT_ACCESS_SECRET`; secret validated at load (rejects `CHANGE_ME` placeholders and short values) |
| Password reset token | PASS | Only SHA-256 hash stored; raw token never returned except `PASSWORD_RESET_EXPOSE_TOKEN=true` outside production; 1-hour expiry; old unused links invalidated |
| Session management | PASS | Stateless JWT + rotating refresh tokens; `revokedAt` tracking; logout revokes token |

## 2. Authorization (backend-enforced)

| Check | Result | Evidence |
|-------|--------|----------|
| Deny-by-default | PASS | `PermissionsGuard` rejects any route without `@Public`, `@AnyAuthenticated`, or `@RequirePermissions` (`route-access.spec.ts` fails CI on any route without a rule) |
| Resource scope before permissions | PASS | `ResourceScopeGuard` resolves `/:id` in tenant/branch scope and answers 404 (not 403) for out-of-scope ids — no IDOR leakage |
| Role/module/action permissions | PASS | `Role`, `Permission`, `UserRole`, `RolePermission` models; fine-grained permission codes (e.g. `sales:create`) |
| Tenant isolation | PASS | Every business table has `organizationId`; Prisma middleware scopes all reads/writes to the request's organization; branch users confined to their branch's warehouses |
| Cross-tenant bypass | CONTROLLED | `SYSTEM_ADMIN` + `x-tenant-mode: all` only if `TENANT_CROSS_ACCESS !== 'false'`; every bypass logged to audit |
| Branch restrictions | PARTIAL | `branchScope` filters users/warehouses/branches only. Invoices, vouchers, journals, treasury, payroll, reports are NOT branch-scoped. Documented as a pre-existing limitation (needs schema migration + product decision). |

## 3. Injection and input safety

| Check | Result | Evidence |
|-------|--------|----------|
| SQL injection | PASS | All database access via Prisma (parameterized). Raw SQL only via tagged template literals with Prisma join/escaping; no string interpolation of user input into SQL. |
| DTO validation | PASS | Global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`); `class-validator` decorators on all DTOs. |
| CORS | PASS | `helmet()`, explicit origin validation; wildcard `*` rejected in production; credentials enabled. |
| Rate limiting | PASS | Redis-backed fixed-window with in-memory fallback; per-IP, per-account, per-device, per-connection, concurrency caps; auth tiers (login/refresh/forgot/reset/logout) strictly limited. |
| PreAuthRateLimitGuard crash | FIXED | Defensive null check on `this.reflector` prevents `TypeError` that previously crashed health probes and other requests. |

## 4. Secrets and configuration

| Check | Result | Evidence |
|-------|--------|----------|
| No committed secrets | PASS | `.env` is gitignored; `.env.example` uses `CHANGE_ME` placeholders only |
| Secret validation at load | PASS | `loadEnv()` rejects `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET` that are placeholders or shorter than 16 chars |
| Redis error logging | PASS | Redis URLs/passwords redacted in error logs (`redis://***`) |
| CORS wildcard | PASS | Rejected in production |

## 5. Financial transaction integrity

| Check | Result | Evidence |
|-------|--------|----------|
| Debits = credits | PASS | Enforced by DB trigger (migration `0035_balanced_entry_guard`) |
| Posted entries immutable | PASS | `JournalEntry`/`JournalLine` posted rows cannot be updated/deleted; corrections use reversal entries (`reversesId`) |
| Duplicate posting prevention | PASS | `JournalEntry.idempotencyKey @unique` |
| Idempotency on money/stock docs | PASS | `idempotencyKey @unique` on vouchers, cheques, invoices, stock movements, transfers, advances, commission entries, sync operations |
| Monetary types | PASS | All money fields `@db.Decimal(18, 2)` or `@db.Decimal(18, 4)`; `decimal.js` in accounting engine; no floating-point for money |
| Stock movement append-only | PASS | DB trigger blocks UPDATE/DELETE on `StockMovement` |

## 6. Audit trail

| Check | Result | Evidence |
|-------|--------|----------|
| Audit log append-only | PASS | `AuditLog` DB trigger blocks UPDATE/DELETE |
| Audit fields | PASS | `action`, `entity`, `entityId`, `oldData`, `newData` (Json), `reason`, `ip`, `userAgent`, `deviceId`, `createdAt`, `organizationId` |
| Auth actions logged | PASS | `LOGIN`, `LOGIN_FAILED`, `FORGOT_PASSWORD`, `RESET_PASSWORD`, `PASSWORD_RESET_LINK_CREATED` |
| Request tracking | PASS | `x-request-id` on every response; structured HTTP logs with requestId, userId, organizationId |

## 7. Mobile security (static)

| Check | Result | Evidence |
|-------|--------|----------|
| Token storage | PASS | `SecureStore` (not AsyncStorage) |
| Cleartext traffic | PASS | Production builds HTTPS-only; stored HTTP address ignored in production |
| Device id | PASS | Label only, never used for authentication |
| Offline sync idempotency | PASS | `sync:<opId>` idempotency keys prevent duplicate documents on replay |

## 8. Not audited (limitations)

| Item | Reason |
|------|--------|
| File upload security | No file upload endpoints in scope of this review |
| XSS / CSRF on web | Next.js App Router with same-origin API proxy; CSRF not applicable to stateless JWT API |
| Dependency vulnerability scan | `npm audit` not executed (no network vulnerability database access assumed) |
| Git history secret scan | Not performed |
| Real production database | Not available |

## 9. Conclusion

No critical or high-severity vulnerabilities were found in the audited surface. Authentication, authorization, rate limiting, SQL injection protection, secrets handling, financial integrity, and audit trails are all implemented and test-covered. The one partial finding (branch isolation) is documented as a pre-existing limitation requiring a product decision and schema migration.
