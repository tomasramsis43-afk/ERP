# ERP System

ERP for a distribution company, covering accounting, inventory, sales, purchases, treasury, distribution operations, HR/payroll, and Arabic/English web and mobile applications.

Base currency: **EGP**. UI languages: **Arabic (RTL)** and **English**. VAT is off by default (14% when enabled).

## Project status

The repository has one maintained status page: [docs/CURRENT_STATUS.md](docs/CURRENT_STATUS.md). It records verified checks and outstanding validation. Do not rely on old audit or progress reports.

## Stack

TypeScript, NestJS 11, PostgreSQL 16, Prisma 5, decimal.js, Redis, Next.js 16 / React 19, Expo (React Native), and Electron. See [architecture decisions](docs/architecture/).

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

## Deployment references

- [Server deployment guide](docs/SERVER_DEPLOYMENT_GUIDE.md)
- [Mobile release guide](docs/MOBILE_RELEASE_GUIDE.md)
- [Operations runbook](docs/operations/runbook.md)

## Production

```bash
cp .env.example .env     # set strong secrets, admin credentials, POSTGRES_* values
docker compose -f infrastructure/docker/docker-compose.prod.yml --env-file .env up -d --build
```

Put a TLS-terminating reverse proxy in front of the web container. The API container applies migrations and seeds reference data on start (idempotent).

Backups: `infrastructure/scripts/backup.sh`, `restore.sh`, and `verify-backup.sh` (see [operations runbook](docs/operations/runbook.md)).

## Health and observability

- `GET /api/v1/health/live` — process liveness.
- `GET /api/v1/health/ready` — database readiness.
- `GET /api/v1/health/integrations` — optional integration configuration (names/booleans only).
- `GET /api/v1/health/metrics` — request counters and recent samples.

Every response carries `x-request-id`; the same id appears in structured logs and error bodies.

## Security notes

- Configure strong secrets and credentials; never commit real secrets.
- Keep authorization checks and tenant/branch scoping on every data access path.
- Financial postings should remain immutable; correct posted entries through reversal workflows.
- Sensitive changes must remain auditable.

## Tests

Run the checks supported by the current workspace scripts:

```bash
npm run typecheck
npm run lint
npm test
```

API end-to-end tests require a seeded PostgreSQL database. See [CURRENT_STATUS.md](docs/CURRENT_STATUS.md) for the latest verified outcomes; if no fresh run is recorded there, treat the check as unverified.

## Repository layout

```
apps/api                      NestJS API (modules grouped by business domain)
apps/web                      Next.js web application
apps/mobile                   Expo mobile application
desktop                       Electron desktop client
packages/accounting-engine    Decimal money and journal validation/reversal
packages/shared-types         Shared permission codes and roles
infrastructure                Docker, deployment, and backup scripts
docs                          Maintained technical documentation
.github/workflows             CI and build workflows
```

## License

Proprietary, all rights reserved. See [LICENSE](LICENSE).
