# Mobile professional upgrade — final report

Branch: `feature/professional-mobile-representative`
Base commit: `6e4dc327ebe92d6695cce7cc96ec0e83a5880f23`
Working tree: `apps/mobile` + documentation. No merge into `main`.

## 1. State before the development

The repository already contained a substantial offline-first representative app (19 routed screens, 17 unit spec files,
atomic outbox/receipt writes, push-then-pull sync, rotating refresh, statement and performance report screens). The
documentation was stale: `docs/MOBILE_FIELD_APP.md` described an early "Phase 1" with far fewer screens than the code
actually had, and `README.md` claimed there was no barcode scanning or printing although both existed.

## 2. Problems discovered

Full factual audit: `docs/MOBILE_PROFESSIONAL_AUDIT.md`. Highlights:

- Today screen showed only four figures; no chart, comparison, KPI grid, alerts, last operation or real target math.
- Money was passed through JavaScript floats in the day-close variance, collection receipt amount, and target progress.
- `declaredCash` accepted 4 decimals on the phone while the backend DTO accepts only 2 — a guaranteed 400 error.
- Multi-tap on Visit / New Customer could enqueue duplicate operations; no duplicate-visit check.
- Rejected operations could only be discarded, not retried. Sync ran on reconnect but not on app foreground.
- No debounce, memoized list rows or virtualization tuning on the large customer list; no loading/empty/error states.
- Customer search did not normalize Arabic variants; product text search omitted barcode.
- Notifications were local derived cards only, with no read state or deep links; push notifications do not exist in the API.
- Logout cleared tokens only locally; the server-side refresh token stayed valid.
- Client text inputs had no length limits matching server DTOs, producing permanently rejected operations.
- Backend audit found serious items outside this branch's scope: the public forgot-password endpoint returns a reset
  token, `/sync/push` is guarded only by `sales:create` while handling returns/vouchers/visits/customers, and some
  representative read endpoints lack per-rep ownership checks.

## 3. Functions already present (not rebuilt)

Login/refresh, SecureStore tokens, SQLite/WAL migrations, serial write queue, atomic `saveOperation`, outbox
idempotency, push-then-pull sync with exponential backoff, catalog delta/full switching, barcode scanning, Arabic
search normalization, BigInt decimal helpers, unit conversion, customer prices, van-stock projection, statement/aging,
performance report, close day, PDF/text receipts, PIN lock, notes and photo capture.

## 4. Functions improved

- Today dashboard: 10+ KPI cards from real data, exact day/yesterday comparison, sales chart, alerts, route progress,
  target progress, pending/last operation, loading/empty/error states.
- Customers: Arabic-normalized debounced search, six real filters, memoized rows, virtualization settings, perf guard.
- Sale: retail/wholesale server-approved price list, credit-limit confirmation, invoice preview, save-once guard.
- Collection: exact decimal input, note, date, reference, pending status, history, preselected customer.
- Return: reason note within server limits, exact quantity validation, smaller UI consistent with the design system.
- Visit: duplicate guard with deliberate re-log confirmation, single-flight save guard, server-compatible text limits.
- Van stock: low-stock filter, movement history, read-only stance, virtualized and memoized rows.
- Sync: retry rejected operations without changing `opId`; last successful sync; clearer error display.
- Close day: BigInt variance matching the server DTO exactly.
- Logout: now revokes the server session when reachable.
- Expense: recorded as both an operation and a receipt so it appears in the daily KPIs and expected cash.
- Notifications: unread state, persistence, mark-as-read and deep links to real screens.

## 5. New functions

- `core/dashboard.ts`: exact KPI model, target percentage, day comparison, goods valuation, bucketed sales chart,
  alerts, local-only customer categories (no invented overdue status).
- `core/validation.ts`: shared server-compatible money/date/quantity validation and exact variance.
- `core/visit.ts`: duplicate-visit detection and stable dedupe key.
- `core/hooks/useDebouncedValue.ts`: debounced filtering.
- `core/outbox.ts`: idempotent rejected retry + explicit dedupe invariant.
- `screens/RouteScreen.tsx`: route management without any map dependency.
- `NotificationCenterScreen`: unread count and navigation.
- New unit tests for all of the above (4 new spec files).

## 6. Modified files

`apps/mobile/App.tsx`, `src/api/client.ts`, `src/core/outbox.ts`, `src/core/receipts.ts`, `src/core/receiptHtml.ts`,
`src/i18n/index.ts`, `src/db/database.ts`, `src/sync/syncRunner.ts`, `src/core/receiptHtml.spec.ts`,
`src/core/receipts.spec.ts`, and the screens: `TodayScreen`, `CustomersScreen`, `CustomerDetailScreen`, `SaleScreen`,
`CollectionScreen`, `ReturnScreen`, `VisitScreen`, `VanStockScreen`, `ExpenseScreen`, `NewCustomerScreen`,
`CloseDayScreen`, `DaySummaryScreen`, `SyncScreen`, `MoreScreen`, `NotificationCenterScreen`.
Docs: `README.md`, `docs/MOBILE_FIELD_APP.md`, `docs/MOBILE_OFFLINE_SYNC.md`, `docs/MOBILE_PROFESSIONAL_AUDIT.md`.

## 7. New files

`apps/mobile/src/core/dashboard.ts`, `validation.ts`, `visit.ts`, `hooks/useDebouncedValue.ts`,
`dashboard.spec.ts`, `validation.spec.ts`, `visit.spec.ts`, `outbox.spec.ts`,
`apps/mobile/src/screens/RouteScreen.tsx`, `docs/MOBILE_PROFESSIONAL_AUDIT.md`, this report.

## 8. Backend changes

**None.** The existing `/sync/push`, `/sync/pull`, `/sync/customers/:id/statement`, `/sync/me/report`,
`/representatives/:id/closing-preview`, `/representatives/:id/close-day`, `/auth/login`, `/auth/refresh` and
`/auth/logout` endpoints were reused. No duplicate endpoint was added. Backend security findings from the audit are
recorded for a separate, reviewed change with RBAC tests.

## 9. Database changes

**None.** No migration was added or run. Local SQLite schema is unchanged (snapshots are key/value JSON, so the new
KPIs derive from existing data). No production data was touched.

## 10–11. Tests executed and results

| Command | Result |
|---|---|
| `npm run typecheck` | PASS (all 5 workspaces) |
| `npm run lint` | PASS (all 5 workspaces) |
| `npm test` | PASS — API 113 passed / 160 skipped (no `DATABASE_URL` e2e DB), mobile 105 passed, web 11 passed, accounting 11 passed |
| `npm run typecheck --workspace @erp/mobile` | PASS |
| `npm test --workspace @erp/mobile` | PASS — 20 suites, 105 tests |
| `npx expo export --platform android` | PASS — Android Hermes bundle exported to `apps/mobile/dist` |

`npm run build` also passed (API, web, accounting engine, shared types). Note: Prisma client had to be generated
manually (`npx prisma generate`) and the two local packages built first because the package manager blocked
Prisma's postinstall script; this is an environment prerequisite, not a code change.

## 12. Android build result

JavaScript bundle export succeeded. **A native APK/EAS production build was not executed**: it requires EAS
credentials, an Android keystore and a configured build profile. This is not claimed as a successful APK build.

## 13. Remaining issues / honest gaps

- No physical-device pass: touch targets, Cairo rendering, RTL and low-end Android performance are unverified.
- No OS-level background sync (Expo background task not added): manual/reconnect/foreground sync are the reliable paths.
- No push notifications: no FCM/APNs SDK, no device-token endpoint and no notification model in the API.
- Targets are still local (SecureStore) because there is no target model/endpoint server-side; no commission formula
  was invented on the phone.
- No collection allocation / multi-invoice settlement / partial-payment API exists; no such UI was faked.
- No inventory-count UI: the backend has count endpoints but the REP role permissions would need review; no local
  stock write was introduced.
- No customer-request approval workflow exists server-side; new customers are created directly through sync.
- Customer "late/overdue" classification is deliberately not shown: the snapshot has no due dates.
- Return-to-invoice linking and WhatsApp PDF receipt delivery are not wired (no invoice list in the offline snapshot).
- No component/UI tests, 10k-customer device benchmark, or app-kill/restart integration harness yet.
- The audit's backend security findings (public reset token, sync RBAC, per-rep read ownership) need their own fix.

## 14. External services / credentials required

- EAS account + Android keystore for a real APK build.
- FCM/APNs credentials + a device-token endpoint for genuine push notifications.
- Running PostgreSQL (and seeded roles) for the skipped API end-to-end suites.
- A real device for the field verification pass.
- Optional: a maps API key only if a map view is added later (the current route screen works without one).

## 15. How to try the app

```bash
npm install
npm run build --workspace @erp/shared-types --workspace @erp/accounting-engine
npx prisma generate --schema apps/api/prisma/schema.prisma
cd apps/mobile && npx expo start
```
Set the API URL on the login screen (an Android emulator reaches the host at `http://10.0.2.2:3001/api/v1`).
Sign in with a representative account, sync once, then work offline: save a sale, collection, visit and expense,
kill the app, reopen it and sync again.

## 16. How to build an APK

```bash
cd apps/mobile
eas build --platform android --profile preview
```
Requires a configured EAS project and signing credentials. No production deployment was performed.

## 17. Commit SHA

Implementation commit: `b3e9de11021d094254ca4629042f3b5bf25c1a74`.
Final documentation amendment: `9f045718fdd83f1982fa8f45fd3d70c18cc22a9d`.
Current branch HEAD: `git rev-parse HEAD` on `feature/professional-mobile-representative` (the last commit is documentation-only, so the code is identical to the implementation commit).

## 18. Pull request

Not created. The work was committed on `feature/professional-mobile-representative` and was deliberately **not**
merged into `main`. Create a PR from that branch when the remaining device/test gaps are accepted.
