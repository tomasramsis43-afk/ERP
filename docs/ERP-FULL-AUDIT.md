# ERP System — Full Project Audit Report

**Generated:** 2026-12-01
**Repository:** https://github.com/tomasramsis43-afk/ERP
**Local path:** `D:\ERP`
**Commit (HEAD):** `d3a24bd` chore(license): set copyright holder to TOMAS RAMSIS

---

## 1. Overview

ERP for a distribution company covering: accounting, inventory, sales, purchases, treasury (cash, banks, cheques), representatives and vehicles with cash custody, HR and payroll, reports, an Arabic/English web app, and an offline-capable representative mobile app.

- **Base currency:** EGP. **UI languages:** Arabic (RTL) + English. **VAT:** off by default (14% when enabled).
- **License:** Proprietary, all rights reserved (source visible).
- **Status:** Most server-side areas complete and tested; web/mobile have unit tests + type-checks; several items open (see §13).

---

## 2. Repository Structure

```
D:\ERP
├── apps/
│   ├── api/          NestJS 11 backend (261 TS files in src/, 25 modules)
│   ├── web/          Next.js 16 admin web app (36 protected pages)
│   └── mobile/       Expo 52 representative app (102 files, 28 screens)
├── packages/
│   ├── accounting-engine/   decimal money + journal validation/reversal
│   └── shared-types/        permission codes and roles
├── desktop/          Electron Windows client
├── infrastructure/   Dockerfiles, prod compose, backup/restore scripts
├── scripts/          audit-web-api.mjs
├── docs/             30+ audit/status/limitation docs
├── .github/workflows 6 workflows (CI, builds, OTA)
├── docker-compose.yml (dev: postgres + redis)
├── .env / .env.example
└── package.json      npm workspaces (apps/*, packages/*)
```

---

## 3. Technology Stack

| Layer | Tech |
|---|---|
| Backend | TypeScript, NestJS 11, Prisma 5, PostgreSQL 16, Redis (optional), decimal.js |
| Web | Next.js 16, React 19, TypeScript 5.6, standalone output |
| Mobile | Expo 52, React Native 0.76, React 18, expo-sqlite, expo-secure-store |
| Desktop | Electron 33, electron-builder |
| Shared | @erp/accounting-engine, @erp/shared-types |
| Tooling | npm workspaces, Jest, ts-jest, tsc, ESLint, Docker, GitHub Actions |

---

## 4. Backend (API) — `apps/api`

### 4.1 Modules (25)

accounting, admin, ai, audit, auth, branches, catalog, ecommerce, eta, health, hr, inventory, organizations, parties, portal, purchases, reports, representatives, routes, sales, sync, treasury, users, vehicles, warehouses, whatsapp.

### 4.2 Key capabilities
- **Accounting engine:** balanced journals (validated by `@erp/accounting-engine`), immutability after posting, correction by reversal, fiscal periods, ledger, trial balance, fixed assets, budgets, recurring journals, opening balances, year-end, currency reports.
- **Inventory:** products with unit conversion, multi-warehouse stock, weighted-average cost, no negative stock, transfers, stock counts, storage locations, batches.
- **Sales/Purchases:** cash & credit invoices, returns (good/damaged), cancellation by reversal, credit limits, landed cost, optional VAT, sales/purchase orders.
- **Treasury:** cash boxes, banks, vouchers, cheque lifecycle, bank reconciliation, approvals, cashbox closing.
- **Distribution:** areas, routes, vehicles, representatives, custody, daily closing with stock/cash differences, commissions (no double commission, claw-back).
- **Reports:** income statement, balance sheet, cash flow, aging, dashboard, Excel export, PDF export, trade/profitability statements.
- **HR:** employees, attendance, leave, advances, payroll posted to ledger.
- **Offline sync:** idempotent push/pull API, server-side enforcement, replay safety.
- **Multi-tenancy & branches:** org isolation, branch-scoped visibility, approval requests, discount/credit-limit approvals, period-close audit, login lockout.
- **Integrations:** ETA e-invoicing, WhatsApp, OCR, e-commerce webhooks, customer portal.

### 4.3 Architecture highlights
- **Prisma middleware** enforces org + branch predicates at DB layer; AsyncLocalStorage tenant context (`tenantStorage`, `withOrganizationScope`).
- **Guards (global order):** PreAuthRateLimitGuard → JwtAuthGuard → PostAuthRateLimitGuard → ResourceScopeGuard → PermissionsGuard.
- **Interceptors:** RequestContext, RequestLogging, TenantContext, Cache.
- **Auth:** JWT access + rotating refresh tokens (hashed, reuse detection with family revocation + 10s grace), bcrypt, account lockout (5 fails → 15 min), RBAC deny-by-default.
- **Branch scoping:** `branchScope(user)` returns null for SYSTEM_ADMIN/GENERAL_MANAGER else user's branchId.
- **Tenant isolation:** multi-org via `organizationId`; cross-tenant `x-tenant-mode: all` only for SYSTEM_ADMIN when `TENANT_CROSS_ACCESS` not false.
- **Raw body** for HMAC webhook verification; ETA/WhatsApp/OCR integrations.

### 4.4 Database
- **Prisma models:** 78 (see full list in API report: identity/tenancy, accounting, inventory, sales/purchases, CRM, HR, treasury, integrations, audit).
- **Migrations:** 42 (`0001_baseline` … `0042_cheque_branch_scope`), plus SQL guard scripts under `prisma/sql/` and perf scripts under `prisma/perf/`.

### 4.5 Entry & config
- `src/main.ts`: NestFactory, rawBody, trust proxy, request-id middleware, helmet, compression, CORS, global prefix `api/v1`, ValidationPipe, AllExceptionsFilter, Swagger at `api/docs`, listen on `env.port` (3001).
- `src/config/env.ts`: validates required secrets (min 16 chars, no `CHANGE_ME` prefix), CORS origins, port. **(Modified in this session to auto-load `.env`.)**

---

## 5. Frontend (Web) — `apps/web`

- **Next.js 16.4.6**, React 19.3.1, TypeScript 5.6, standalone output, strict mode.
- **Routes:** public `/`, `/login`, `/reset-password`; protected `(app)` group with 36 pages (dashboard, sales, purchases, customers, suppliers, products, catalog, warehouses, inventory, counts, batches, representatives, monitor, vehicles, routes, treasury, accounting (accounts, journal, ledger, assets, budgets, recurring, opening-balances, year-end), reports, HR, POS, portal, commission-rules, ecommerce, branches, admin, AI).
- **API routes:** `/api/auth/login`, `/api/auth/logout`, `/api/auth/reset-password`, `/api/proxy/[...path]`.
- **Components (12):** AppShell, Icon, InvoicePage, OrdersPage, PartyPage, PrintTemplates, ProductPicker, Providers, PwaRegister, ResourcePage, VisitsTab, ui.
- **Lib (9 modules + 3 spec):** api, format, hooks, i18n, offlineQueue, refresh-dedup, session, useApi, visits.
- **i18n:** custom, `ar`/`en`, RTL default, `localStorage` (`erp.lang`), toggles `document.documentElement.lang/dir`.
- **Auth:** httpOnly cookies (`erp_access`, `erp_refresh`), sameSite strict, secure in prod; middleware gates on `erp_refresh`; proxy auto-refreshes access token (deduped) and injects Bearer.
- **API client:** `lib/api.ts` via same-origin `/api/proxy/...` so cookies never leave the server.

---

## 6. Mobile (Expo) — `apps/mobile`

- **Expo SDK ~52**, React Native 0.76.5, React 18.3.1, 102 files, 28 screens.
- **Navigation:** custom state-based in `App.tsx` (no React Navigation/Router); `Tab` union ~24 screens; BottomNav 5 items.
- **Screens (28):** Today, Customers, CustomerDetail, Sale, Collection, Return, VanStock, Stocktake, Route, Visit, Expense, NewCustomer, DaySummary, ReceiptPreview, Sync, Custody, CloseDay, TargetSetup, PhotoCapture, PinLock, PinSetup, PrinterSettings, NotificationCenter, RepReport, More, Login, ProductPicker, BarcodeScanner (+theme).
- **Offline sync:** outbox pattern (op types SALE/RETURN/COLLECTION/EXPENSE/VISIT/CUSTOMER/STOCKTAKE); push-then-pull, batch 100, singleFlight runner, NetInfo/AppState triggers, exponential backoff, background fetch (15 min task).
- **SQLite:** `expo-sqlite` ~15.1, WAL, FK ON, tables outbox/snapshot/receipts, indexes, migrations v1/v2, serial write queue, transactions, integrity check.
- **i18n:** Arabic (default, RTL) + English, ~160 keys.
- **HTTP client:** JWT in SecureStore, rotating refresh, session-expired events, wake-up pings.
- **Tests:** 27 spec files, Jest + ts-jest, node env.

---

## 7. Shared Packages

### `packages/accounting-engine` (`@erp/accounting-engine`)
- `money.ts`: Decimal (precision 40, ROUND_HALF_UP), `MONEY_SCALE=2`, `QTY_SCALE=4`, helpers.
- `journal.ts`: `validateJournal()` (min 2 lines, non-negative, exactly one of debit/credit > 0, party pairing, balanced totals), `reverseLines()`.
- `costing.ts`: weighted-average cost after cancellation.
- `settlement.ts`: FIFO settlement helpers (`openCharges`, `distributePayment`).
- Tests: journal, costing, settlement. 24 tests pass.

### `packages/shared-types` (`@erp/shared-types`)
- 31 resources, 6 actions, 34 special permissions, 8 role codes, `allPermissionCodes()`.

---

## 8. Infrastructure & DevOps

- **Dev compose:** `docker-compose.yml` — postgres:16 (5432), redis:7 (6379).
- **Prod compose:** `infrastructure/docker/docker-compose.prod.yml` — postgres:16, redis:7, api, web; healthchecks; volumes; backups mount.
- **Dockerfiles:** `api.Dockerfile` (multi-stage, openssl, builds shared packages + prisma generate + API build; CMD runs migration recovery + migrate deploy + seed + main), `web.Dockerfile` (Next.js, node:22-alpine, tini).
- **Backup scripts:** `backup.sh` (pg_dump custom, retention 14d), `restore.sh` (pg_restore --clean), `verify-backup.sh` (restore to temp DB, check journal balance).
- **CI (`ci.yml`):** Postgres service, npm ci, build shared packages, prisma generate/migrate/seed, typecheck/lint, audit:web-api, tests, smoke test, backup/restore round trip, baseline migration SQL, docker image builds.
- **Other workflows:** build-apps (Android APK + Windows EXE release), desktop-build, mobile-build, mobile-expo-setup, mobile-update (OTA).
- **Desktop:** Electron 33, auto-updater, config URL, offline page, builds portable EXE.
- **Audit script:** `scripts/audit-web-api.mjs` — verifies web/mobile API calls match controller routes and DTO fields; 281 routes, 182 calls, 0 unmatched.

---

## 9. Security

- JWT access/refresh with rotation, hashed refresh tokens, reuse detection.
- bcrypt password hashing, never readable.
- Account lockout (5 fails → 15 min), persisted LoginAttempt.
- RBAC deny-by-default; `@RequirePermissions`, `@AnyAuthenticated`, `@Public`.
- Multi-tenant org isolation + branch scoping at DB layer (Prisma middleware).
- ResourceScopeGuard returns 404 for invisible records (no existence leak).
- CORS validated (bare origins, no wildcard in prod).
- Helmet, compression, rate limiting (pre-auth + post-auth + concurrency).
- HMAC webhook verification with raw body; constant-time comparison.
- `TENANT_CROSS_ACCESS=false` default.
- Audit log (append-only) for sensitive changes.
- Soft delete users (`deletedAt`), no self-delete/role-change, last admin protected.
- `npm audit --omit=dev`: 0 critical, 4 high (Expo tooling), 20 moderate.

---

## 10. Testing

- **API:** 84 spec files (unit + e2e under `test/`); e2e needs seeded PostgreSQL + generated Prisma client; CI provides them. Suites: DB integrity, accounting, inventory, sales/purchases, treasury, reps, reports, HR, sync, security, full-cycle invariants, performance/concurrency.
- **Web:** 14 unit tests + typecheck + production build.
- **Mobile:** 143 unit tests + typecheck.
- **accounting-engine:** 24 tests.
- **shared-types:** typecheck only.
- **audit:web-api:** 0 unmatched routes.
- **Performance:** 25 concurrent API workers validated; perf scripts at 100k journal lines.

---

## 11. Documentation

Extensive docs under `docs/`: CURRENT_STATUS, STATUS_AND_GAPS, KNOWN_LIMITATIONS, SECURITY_AUDIT, ERP_SECURITY_AUDIT, MASTER_AUDIT_REPORT, ERP-COMPLETE-AUDIT, ERP_AUDIT_STATUS, ERP_BUTTONS_AND_FORMS_AUDIT, ERP-REPAIR-REPORT, ERP-TEST-RESULTS, TEST_RESULTS, DEPENDENCY_AUDIT, DEPLOYMENT_GUIDE, ERP-DEPLOYMENT-GUIDE, architecture/, accounting/, operations/, plus many audit reports. README covers quick start, production, tests, layout, limitations.

---

## 12. Known Limitations & Open Items

1. Expo SDK upgrade + real-device test pass (camera, SQLite crash safety, Arabic PDF, RTL, sync).
2. Dashboard/report queries bypassing Prisma middleware not re-checked for branch isolation; pre-0032 rows without branch need manual assignment.
3. ETA, WhatsApp, OCR, e-commerce integrations need real sandbox/platform approval.
4. Placeholder app id `com.erpfield.app`; no push notifications (no FCM/APNs endpoint).
5. Redis throttling exists but not audited.
6. Collection distribution is read-only FIFO preview; cannot pin to chosen invoice.
7. Web document creation not fully browser-tested end-to-end.
8. Mobile pull is full snapshot (no incremental sync).
9. Arabic PDF uses bundled Cairo fonts; English PDF works.
10. Open dependency vulnerabilities need major upgrades.

---

## 13. Local Run Status (set up in this session)

- **Project cloned to** `D:\ERP`.
- **PostgreSQL 17** installed as Windows service (running), DB `erp`, user `erp`, password `erp_dev_password`.
- **npm install** completed (1349 packages).
- **Shared packages built** (`@erp/shared-types`, `@erp/accounting-engine`).
- **Prisma client generated**, **42 migrations applied**, **seed completed** (admin: admin@example.com / dev_secret_change_me_ADMIN).
- **API running** on http://localhost:3001 (health/live and health/ready OK; Redis down → in-memory fallback).
- **Web running** on http://localhost:3000.
- **`.env`** created at root with dev values; `apps/api/src/config/env.ts` modified to auto-load `.env` (from cwd, repo root) so `npm run dev:api` works without manual env export.
- **Redis not installed** — optional; in-memory fallback active.
- **Mobile** not started (requires Expo + device/emulator).

### Run commands (anytime)
```powershell
cd D:\ERP
npm run dev:api                    # API :3001
npm run dev --workspace @erp/web   # Web :3000
cd apps\mobile && npx expo start  # Mobile
```

### Credentials
- Admin: `admin@example.com` / `dev_secret_change_me_ADMIN`
- DB: `postgresql://erp:erp_dev_password@localhost:5432/erp`

---

## 14. Recommendations / Next Steps

1. Install Redis (optional) to enable shared rate-limit counters and alert de-dup across instances.
2. Run the API e2e suites against the seeded PostgreSQL to validate full flows.
3. Upgrade Expo SDK and perform a real-device test pass before field use.
4. Re-check dashboard/report queries for branch isolation; assign branches to pre-0032 rows.
5. Obtain sandbox/platform approvals for ETA, WhatsApp, OCR, e-commerce integrations.
6. Set a real company app id (`com.erpfield.app` placeholder) and implement push notifications before release.
7. Address open dependency vulnerabilities via major upgrades (NestJS/Next/Expo).
8. Commit the `env.ts` auto-load change (currently uncommitted) if desired for developer convenience.

---

*End of report.*
