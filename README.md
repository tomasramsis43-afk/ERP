# ERP System

ERP for a distribution company: accounting, inventory, sales, purchases, treasury (cash, banks, cheques), representatives and vehicles with cash custody, HR and payroll, reports, an Arabic/English web app, and an offline-capable representative mobile app.
Base currency: **EGP**. UI languages: **Arabic (RTL)** and **English**. VAT is off by default (14% when enabled).

## Status

Current status and open items: [docs/CURRENT_STATUS.md](docs/CURRENT_STATUS.md).

Server-side areas below are covered by automated tests that run in CI on every push (PostgreSQL 16, real database, no mocks for the data layer). Mobile and web UI are covered by unit tests and type-checks only; see the notes in the State column.

| Area | Scope | State |
|---|---|---|
| Foundation | Monorepo, Docker, accounting engine (balanced journals, reversal), auth (JWT + rotating refresh), RBAC, append-only audit log | Done, tested |
| Accounting | Chart of accounts, journals (immutable once posted, corrected by reversal), fiscal periods, ledger, trial balance | Done, tested |
| Inventory | Products with unit conversion, multi-warehouse stock, weighted-average cost, no negative stock, transfers | Done, tested |
| Sales / Purchases | Cash and credit invoices, returns (good/damaged), cancellation by reversal, credit limits, landed cost, optional VAT | Done, tested |
| Treasury | Cash boxes, banks, vouchers, cheque lifecycle, bank reconciliation | Done, tested |
| Distribution | Areas, routes, vehicles, representatives, custody, daily closing with stock/cash differences, commissions (no double commission, claw-back) | Done, tested |
| Reports | Income statement, balance sheet, cash flow, aging, dashboard, Excel export, English PDF export | Done, tested |
| HR | Employees, attendance, leave, advances, payroll posted to the ledger | Done, tested |
| Offline sync | Idempotent push/pull API, server-side enforcement, replay safety | Done, tested |
| Mobile (Expo) | Offline outbox in SQLite, snapshot, sync engine, Today dashboard, sale / return / collection / expense / stocktake / day-close screens, route and visits, barcode scanner, receipts, PIN lock, Arabic/English | 143 unit tests + type-check pass; **not yet run on a physical device** |
| Web (Next.js) | Login (httpOnly cookies), dashboard, sales and purchase invoices (create, cancel by reversal, print), sales/purchase orders, POS, inventory and stock counts, accounting screens, HR, admin/users, reports with export, Arabic/English, light/dark | Builds, type-checks, 14 unit tests; web-to-API audit (`npm run audit:web-api`) finds 0 unmatched routes; **document dialogs not yet exercised end-to-end in a browser** |
| Multi-tenancy and branches | Organization isolation, branch-scoped visibility, approval requests, discount and credit-limit approvals, period-close audit, login lockout | Done, tested (tenant isolation and IDOR suites); dashboard/report queries that bypass the Prisma middleware not re-checked |
| Integrations | ETA e-invoicing, WhatsApp, OCR, e-commerce webhooks, customer portal | Code paths with mocked tests; **no live sandbox or platform approval yet** |
| Desktop | Electron Windows client for the web console | Built by a CI workflow |
| Operations | Dockerfiles, production compose, backup/restore/verify scripts, baseline migration, drift check | Docker builds, backup round trip and schema drift are checked in CI |

### Known limitations
- Arabic PDF export uses bundled Cairo fonts plus text shaping/RTL (English PDF also works); Excel export remains available.
- Web document creation (invoices, orders, POS) exists but has not had a full browser test pass. Collections are a read-only FIFO preview over the party ledger and cannot be pinned to a chosen invoice. Full list: `docs/KNOWN_LIMITATIONS.md`.
- The mobile app has no push notifications (the API has no FCM/APNs or device-token endpoint). It does have barcode scanning and offline PDF/text receipt sharing; it still needs a real-device test pass before field use.
- Mobile pull is a full snapshot (no incremental sync); fine for a route's customers and a catalogue, not for very large catalogues.
- Redis is used for shared rate-limit counters when `REDIS_URL` is set; an in-memory fallback keeps a single instance serving during a Redis outage.
- Only PostgreSQL is required. ETA, WhatsApp, Google Vision OCR and e-commerce webhooks are optional; their configuration can be checked at `GET /api/v1/health/integrations` (requires `settings:view`). Live sandbox approval and platform credentials are still needed before real submissions.

## Stack
TypeScript, NestJS 11, PostgreSQL 16, Prisma 5, decimal.js, Redis, Next.js 16 / React 19, Expo 52 (React Native), Electron (desktop). See `docs/architecture/`.

## Quick start (development)
Requirements: Node 20+ (22 recommended), Docker.

```bash
cp .env.example .env                      # replace every CHANGE_ME value
npm install
npm run db:up                             # PostgreSQL + Redis
npm run build --workspace @erp/shared-types --workspace @erp/accounting-engine
cd apps/api
npx prisma generate
npx prisma migrate deploy                 # applies the committed migrations
npm run prisma:seed                       # roles, permissions, EGP, chart of accounts, admin user
npm run start:dev                         # API on :3001, docs at http://localhost:3001/api/docs
```
In another terminal: `npm run dev --workspace @erp/web` (http://localhost:3000, expects the API at `http://localhost:3001/api/v1`; override with `API_URL`).
Mobile: `cd apps/mobile && npx expo start` (the API URL is `expo.extra.apiUrl` in `app.json`; Android emulators reach the host at `10.0.2.2`).

## Production
```bash
cp .env.example .env     # set strong secrets, admin credentials, POSTGRES_* values
docker compose -f infrastructure/docker/docker-compose.prod.yml --env-file .env up -d --build
```
Put a TLS-terminating reverse proxy in front of the web container. The API container applies migrations and seeds reference data on start (idempotent).
Backups: `infrastructure/scripts/backup.sh`, `restore.sh`, `verify-backup.sh` (see `docs/operations/runbook.md`).

### Health and observability
- `GET /api/v1/health/live` — process liveness (no database access).
- `GET /api/v1/health/ready` — database readiness; also the Render health check.
- `GET /api/v1/health/integrations` — optional integration configuration (names/booleans only).
- `GET /api/v1/health/metrics` — request counters and the last 100 samples.
Every response carries `x-request-id`; the same id appears in structured logs and error bodies.

### Secure e-commerce webhooks
Create a connection with a `webhookSecret`, then point the platform's webhook at
`/api/v1/ecommerce/webhooks/:platform?connectionId=<id>`. Shopify sends base64
HMAC-SHA256 in `x-shopify-hmac-sha256`; Salla and Zid send hex HMAC-SHA256 in
their signature headers. Signatures are verified against the raw body with a
constant-time comparison before any order is imported, and the route is rate limited.

## User management
Admins can create, edit, reassign roles, reset passwords, inspect/revoke sessions, deactivate, soft-delete and restore accounts from **Admin → Users** or through `/api/v1/users`.

- Passwords are never readable: only bcrypt hashes are stored, and no endpoint returns a hash. Omitting `password` in `POST /users` creates an **invitation** instead, returning a one-time `inviteToken`; `POST /users/:id/reset-password` does the same for an existing account. The administrator sends the link (valid one hour) and the user chooses their own password at `/reset-password`. Only the SHA-256 hash of that token is stored; the anonymous `POST /auth/forgot-password` route stays silent about whether an account exists.
- Changing a user's email or roles revokes their refresh tokens so stale identity/permissions cannot linger.
- `DELETE /users/:id` is a **soft delete** (`deletedAt`): the account is deactivated and hidden from the normal list, but every accounting, document and audit reference is preserved. `POST /users/:id/restore` reactivates it.
- Safety rules: nobody can delete/deactivate themselves or change their own roles, the last active `SYSTEM_ADMIN` cannot be removed, non-admins cannot modify administrators, and nobody can grant permissions they do not hold.
- Every sensitive change requires a reason and is written to the append-only audit log.

## Tests
```bash
npm run typecheck && npm run lint && npm test      # unit tests anywhere
```
API end-to-end suites need a seeded PostgreSQL (`DATABASE_URL`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`); without them they are skipped, and CI always provides them. Suites: database integrity, accounting, inventory, sales/purchases, treasury, representatives, reports, HR, sync, security, full-cycle invariants, performance/concurrency.

## Layout
```
apps/api                      NestJS API (one folder per module: controller, service, dto)
apps/web                      Next.js admin web app
apps/mobile                   Expo representative app (offline first)
desktop                       Electron Windows client for the web console
packages/accounting-engine    decimal money + journal validation/reversal
packages/shared-types         permission codes and roles
infrastructure                Dockerfiles, production compose, backup scripts
docs                          architecture decisions, accounting rules, operations
.github/workflows             CI
```

## License

Proprietary, all rights reserved. See [LICENSE](LICENSE).
