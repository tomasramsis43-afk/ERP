# Mobile representative app — internal technical audit

Branch: `feature/professional-mobile-representative`
Repository: `tomasramsis43-afk/ERP`
Audit base commit: `6e4dc327ebe92d6695cce7cc96ec0e83a5880f23`
Scope: `apps/mobile` (primary), `apps/api` (only where the mobile app depends on it).

> This is a factual audit. File names are not treated as proof that a feature works.
> Backend endpoint matrix is cross-referenced in section F and updated from the API source.

## A. Existing screens

All screens are routed manually through a `Tab` union in `apps/mobile/App.tsx:42`; there is no navigation library.

| Screen | File | Wired in App.tsx |
|---|---|---|
| Login | `src/screens/LoginScreen.tsx` | Yes (`:107`) |
| PIN setup / lock | `PinSetupScreen.tsx`, `PinLockScreen.tsx` | Yes (`:108`, `:161`) |
| Today dashboard | `TodayScreen.tsx` | Yes (`:124`) |
| Customers | `CustomersScreen.tsx` | Yes (`:140`) |
| Customer detail + statement | `CustomerDetailScreen.tsx` | Yes (`:151`) |
| New sale | `SaleScreen.tsx` | Yes (`:141`) |
| Product picker / barcode | `ProductPicker.tsx`, `BarcodeScanner.tsx` | Used by Sale/Return |
| Collection | `CollectionScreen.tsx` | Yes (`:145`) |
| Return | `ReturnScreen.tsx` | Yes (`:142`) |
| Van stock | `VanStockScreen.tsx` | Yes (`:143`) |
| Visit logging | `VisitScreen.tsx` | Yes (`:148`) |
| Expense | `ExpenseScreen.tsx` | Yes (`:149`) |
| New customer | `NewCustomerScreen.tsx` | Yes (`:150`) |
| Customer photo | `PhotoCaptureScreen.tsx` | Yes (`:163`) |
| Day summary / receipts | `DaySummaryScreen.tsx` | Yes (`:144`) |
| Close day | `CloseDayScreen.tsx` | Yes (`:146`) |
| Sync / outbox | `SyncScreen.tsx` | Yes (`:147`) |
| Performance report | `RepReportScreen.tsx` | Yes (`:160`) |
| Monthly target setup | `TargetSetupScreen.tsx` | Yes (`:162`) |
| Notification center | `NotificationCenterScreen.tsx` | Yes (`:166`) |
| More menu | `MoreScreen.tsx` | Yes (`:167`) |

**Missing screens:** Route Management, Custody (petty cash), Inventory count, Invoice preview, Collection allocation, Statement full-page, Printer settings.

## B. Functions that exist in code

- Offline-first outbox: `src/core/outbox.ts`, `src/db/database.ts:183-209` (atomic outbox + receipt + van stock).
- SQLite migrations with `user_version` and WAL: `src/db/database.ts:41-90`, `src/core/migrations.ts`.
- Serial write queue: `src/core/serial.ts` (all writes), `src/core/migrations.ts`.
- Sync engine push-then-pull with per-operation results and batch of 100: `src/sync/syncEngine.ts:51-76`.
- Reconnect sync + exponential backoff (5s→5min, jitter): `src/sync/syncRunner.ts`, `src/core/backoff.ts`.
- Snapshot with catalog delta/full switching: `src/core/catalogSync.ts`, `src/db/database.ts:114-126,149-159`.
- Auth: login, rotating refresh with singleFlight, SecureStore tokens, session-expired listener: `src/api/client.ts:71-140`.
- HTTP timeout, cancellation, JSON error normalization: `src/core/http.ts`.
- Exact BigInt decimal helpers and line rounding (half-up): `src/core/money.ts`.
- Cart: unit conversion, customer prices, stock shortage check, local van-stock projection: `src/core/cart.ts`.
- Arabic-aware search (diacritics/tatweel/letter folding) and product limit: `src/core/search.ts`.
- Barcode lookup with duplicate detection: `src/core/barcode.ts`.
- Day summary, receipt text, Arabic/RTL HTML receipts and PDF via `expo-print`: `src/core/receipts.ts`, `src/core/receiptHtml.ts`, `DaySummaryScreen.tsx`.
- Customer statement + aging fetched from the API (`/sync/customers/:id/statement`): `CustomerDetailScreen.tsx:47-75`.
- Performance report from the API (`/sync/me/report`), including commission: `RepReportScreen.tsx:29-42`.
- Close day (online only, blocked while outbox non-empty): `CloseDayScreen.tsx`.
- PIN lock, monthly target (local), customer notes (local SecureStore), customer photo (local file).

## C. Actually complete and tested

Pure logic with unit tests (16 spec files under `src/core` and `src/sync`): money/line rounding, cart conversion and shortages, outbox folding, sync ordering/conflict rules, backoff, barcode, catalog delta merge, HTTP helpers, serial queue, migrations, Arabic search, receipt HTML, device id, field-day helpers, field ops, op state, server URL.

Working end-to-end by code inspection: login/refresh, offline save with atomic receipt + stock write, push-then-pull sync with idempotency key `sync:<opId>`, snapshot refresh, day close, PDF/text receipt sharing, statement/performance report display.

## D. Present but cosmetic / incomplete

- **Today dashboard** (`TodayScreen.tsx`): only sales total, collections, visits and returns; the 19 requested KPIs, sales chart, yesterday comparison, target percentage, alerts and last operation are absent. Target progress uses `Number()` floats (`:197`), not BigInt, and the target itself is local-only (`core/target.ts`).
- **Customers** (`CustomersScreen.tsx`): search is a raw substring on `code/name/phone` with no Arabic normalization and no debounce; all 10k+ customers are filtered and rendered without pagination or memoized rows. Five requested customer classifications are reduced to paid/due/over-limit + visited.
- **Customer detail**: statement/aging are online-only; no WhatsApp/map actions, no last visit/invoice/collection, no special prices, no return history, no full statement screen.
- **Sale** (`SaleScreen.tsx`): no credit-limit enforcement (only a chip), no invoice preview, no discount/tax display, no mixed payment (backend decides), no invoice-status field. Estimated totals are clearly labelled as estimates.
- **Collection** (`CollectionScreen.tsx`): no invoice list/allocation, no receipt number, no payment method, no proof/attachment, no remaining amount. Amount is validated with a regex but the receipt total uses `Number(amount).toFixed(2)` (`:57`) instead of BigInt formatting.
- **Return** (`ReturnScreen.tsx`): no reason, no source invoice link, no approval status; uses the legacy `s` style set and a different visual language from the rest of the app.
- **Van stock** (`VanStockScreen.tsx`): only current quantity and a substring search. No categories, movement history, low-stock alert, reserved/sold/returned columns, or stock count.
- **Notifications** (`NotificationCenterScreen.tsx`): purely local derived cards (pending, rejected, low stock, close reminder). No unread state, no persistence, no deep links, no server notifications, no FCM/APNs plugin in `app.json`.
- **Route management**: no screen. Route order is only used to sort the Today visit list.
- **Custody / targets / commissions**: custody is displayed as a single number from the snapshot; targets are stored locally in SecureStore; commissions only appear in the online report. No target/commission rules from backend.

## E. Functions that do not work (or fail acceptance)

1. `npx expo export --platform android` and tests could not be run before dependency installation; verification status is recorded in the final report.
2. Language toggle calls `I18nManager.forceRTL()` and requires a restart; `App.tsx:98` shows an English-only alert in both languages.
3. `VisitScreen` uses a `useState` save guard, so two fast taps can enqueue the same visit twice; there is no duplicate-visit check against today's visits/outbox.
4. `NewCustomerScreen` has the same fast-double-tap pattern (`useState`), producing two requests for one customer.
5. `CloseDayScreen` computes cash and stock differences with JavaScript floats (`:62,64`).
6. `CollectionScreen` uses float formatting for the receipt amount (`:57`).
7. `ProductPicker` search omits barcode text; `filterProducts` does not search `barcode`.
8. `TodayScreen` target percentage uses `Number(monthSales)/Number(target)` (`:197`) and a locally stored target, conflicting with the "targets from backend" rule.
9. No app-foreground trigger for sync: `syncRunner` only reacts to NetInfo connectivity changes, not `AppState` returning from background.
10. Rejected operations cannot be retried from the UI; they can only be discarded (`SyncScreen.tsx:37-42`).

## F. Backend dependency map

See the endpoint matrix produced from `apps/api/src/modules/**` (appended after the API audit). Endpoints actually called by the mobile app:

- `POST /auth/login`, `POST /auth/refresh` (`src/api/client.ts`)
- `POST /sync/push`, `GET /sync/pull` (`src/api/client.ts:133-140`)
- `GET /sync/customers/:id/statement` (`CustomerDetailScreen.tsx:66`)
- `GET /sync/me/report?from&to` (`RepReportScreen.tsx:34`)
- `GET /representatives/:id/closing-preview?date`, `POST /representatives/:id/close-day` (`CloseDayScreen.tsx`)

All other API capabilities (visits, expenses, new customers, collection allocation, full sales orders, returns, targets, notifications) are reached only through the generic `/sync/push` operation channel; their DTOs and server-side effects must be verified before adding UI fields.

## G. Database / migration needs

Local SQLite: no schema change is needed for the dashboard/route features (they derive from stored snapshots and receipts). A new `notifications` table or a migration would be needed only if push notifications are implemented. A `pending:` new-customer unique key already relies on the operation `opId` (UUID), which is the idempotency key. No destructive migration is planned.

## H. Performance and stability

- No debounce on customer/collection/visit searches (`CustomersScreen`, `CollectionScreen`, `VisitScreen`); `TodayScreen` reloads every receipt on each `version` bump.
- Customers screen renders all filtered customers in one `FlatList` with no `initialNumToRender`/`windowSize`/`getItemLayout` and no `React.memo` rows; 10k customers will be slow on a low-end device.
- No `React.memo`, no stable callbacks in list rows; `makeStyles` is memoized in most screens but not in `ReturnScreen`/`VanStockScreen`/`SyncScreen`/`LoginScreen`.
- No AppState listener for sync on resume; event listeners are cleaned up only in `syncRunner`.
- `receiptsAll()` loads the entire receipts table on every Today render just to compute a monthly total.
- Image handling is limited to a locally captured photo; no compression before upload (no photo upload exists yet).

## I. UX issues

- Inconsistent design language: `ReturnScreen`, `VanStockScreen`, `SyncScreen`, `CloseDayScreen`, `DaySummaryScreen`, `LoginScreen` use the legacy `s` styles while the rest use per-screen design-system styles.
- No skeleton loading state on Today/Customers/Collection/Visit/VanStock; only spinners in report/detail screens.
- No confirmation dialog before financial save; no invoice preview; no "last operation" or rejection reason on the dashboard.
- Language toggle alert is not translated.
- No one-hand-optimized placement for primary actions; bottom nav has a raised sale button but no route/shortcut access.

## J. Offline sync issues

- Push-then-pull and atomic local writes are implemented correctly; idempotency (`sync:<opId>`) and no-duplicate retry are documented in `docs/MOBILE_OFFLINE_SYNC.md` and unit-tested.
- Implemented since this audit: manual retry of rejected operations (same `opId`, so no duplicate document), sync when the app returns to the foreground, incremental (DELTA) catalogue pull, OS-level background sync (`expo-background-fetch`, at most every 15 minutes, never guaranteed by the OS), and unit tests that simulate the app being killed between and during batches, repeated offline restarts and rejected operations (`src/sync/syncRestart.spec.ts`), plus the auto-sync triggers and backoff (`src/sync/syncRunner.spec.ts`).
- Still missing: request compression, and a UI/integration harness that exercises the real SQLite store on a device.
- Snapshot pull is skipped when anything is pending — correct, but users are not told why the dashboard data is stale.

## K. Security

- Tokens in SecureStore; no token logging found in the client; HTTPS enforced in production config; rotating refresh with singleFlight. Good.
- `CustomerDetailScreen` stores customer notes in SecureStore under a predictable key (`erp.note.<id>`) — not encrypted per-user, but device-protected; acceptable only if the device is protected.
- `LoginScreen` keeps the password in React state until submit; no auto-fill or secure clear after submit.
- No certificate pinning; no server-side authorization check visible in the mobile app for role-based actions (must be enforced by API).
- Camera permission declared with a purpose string; no location permission requested (no location feature). Notifications permission not requested (no push).
- Input validation is regex-based in screens, not shared; money parsing should be centralized with the BigInt helpers.

## L. Tests

Present: 17 spec files covering pure helpers (money/cart/outbox/sync/search/barcode/http/backoff/migrations/etc.). Absent: any React Native component/UI test, integration test against a running API for the mobile client, app-kill/restart tests, 10k-customer/5k-product performance tests, RTL/LTR UI tests, and failure-injection tests (token expiry, server down, SQLite failure, storage full).

## Priority order used for implementation

1. Correctness: money BigInt everywhere, duplicate operation prevention, rejected retry, app-resume sync.
2. Data integrity: server remains authoritative; no local financial posting or stock mutation beyond the documented optimistic local projection.
3. Performance: debounce, virtualization/memoization, bounded queries.
4. UX: consistent design system, KPIs from real data, loading/empty/error states.
5. Extra features (route management, notifications, printing) only where they can be wired to real data or clearly declared as requiring external services.
