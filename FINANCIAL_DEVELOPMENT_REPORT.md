# Financial management development report

Branch: `feature/complete-financial-management` · PR: [#40](https://github.com/tomasramsis43-afk/ERP/pull/40) ·
Baseline: `4a047db` · Final branch head: `0d2394e` (verified against `refs/pull/40/head`).

## 1. Objective and rules followed

Audit and complete the ERP's financial/accounting areas without replacing the existing accounting engine.
Every change was implemented on the feature branch, committed and pushed separately, with the following constraints:

- Existing engine `packages/accounting-engine`, existing data, module layout and API compatibility are preserved.
- No duplicate modules/tables/APIs, fake numbers, placeholder buttons, hardcoded data, permission bypasses,
  direct edits/deletes of posted entries, or double posting.
- `EGP` and invoice-level `14%` VAT remain unchanged; no tax, depreciation or approval policy was invented.
- No destructive database or production operation was executed from this workspace.
- UI visibility always follows backend enforcement; a screen alone is never treated as a completed module.

Four audit passes (schema/tests, treasury/parties, accounting backend, web UI) informed the implementation order.
Findings are tracked in `docs/FINANCIAL_PREWORK_AUDIT.md` and `FINANCIAL_MODULES_STATUS.md`.

## 2. Implementation log

### 2.1 Pre-work audit — `2a6f216`

Recorded baseline commit, branch strategy, environment limits (no local Docker/PostgreSQL, no `gh`, CI has PostgreSQL 16),
and the preservation rules before any source edit.

### 2.2 Granular finance permissions — `9c363cd`

- Added finance workflow codes to `packages/shared-types/src/permissions.ts`:
  `finance:view/create/update/approve/post/cancel/reverse/export/close_period/reopen_period`,
  `treasury:review/post/reverse`, `banks:reconcile/post`, `cheques:deposit/clear/bounce`.
- Seeded them into role definitions in `apps/api/prisma/seed-data.ts` without granting period reopening to accountants.
- Added `apps/api/src/config/finance-permissions.spec.ts` (3 passing tests). API typecheck passed.

### 2.3 Treasury and party fixes — `0b941f6`

- Cheque date/party checks and distinct settlement vs bounce journal idempotency keys.
- Voucher validation hardening and aging export correction.
- Added `apps/api/src/modules/treasury/treasury-validation.spec.ts` (5 passing tests). API typecheck passed.

### 2.4 Accounting backend corrections — `d7e8a79`

- Fixed-asset create/depreciation transaction reads and system-account mapping.
- VAT return subtraction (sales returns reduce output VAT; purchase returns reduce input VAT).
- Budget variance scoped to the annual period.
- COGS resolved through `SystemAccountsService`.
- Zero-rate VAT handling in `vat.service.ts`.
- Raw ledger SQL now has an explicit tenant predicate via `PrismaService.tenantId()`.
- Arabic PDF e2e expectation corrected.
- New unit specs passed (6 + 1); full `npm run typecheck` passed.

### 2.5 Web action repairs — `388d6a9`

- Ecommerce delete and asset disposal now use the correct HTTP verbs/routes.
- Risky actions gained confirmations; navigation is fail-closed when permissions cannot be loaded.
- Trial-balance footer totals corrected. Web typecheck passed.

### 2.6 Dashboard financial KPIs — `ee67f1d`

- Aging, profitability, cash-flow and VAT KPIs added to `apps/web/app/(app)/dashboard/page.tsx`.
- API errors are visible instead of silently rendering empty states; empty sales trend handled.
- Arabic/English names aligned. Web typecheck passed.

### 2.7 Reports UI — `f939050`

- VAT declaration tab with output/input/net VAT and explanatory note.
- Warehouse, customer, area, route and supplier filters added across trade reports.
- Inventory warehouse filter and top-row trade bar chart added.
- Export hint corrected: both Excel and PDF support Arabic. Web typecheck passed.

### 2.8 Silent UI failures and guarded actions — `fafc195`

- POS: product-search errors, save-validation error, print-failure warning (invoice is already saved),
  error banner and responsive single-column grid at ≤1000px.
- Inventory batches: suggested-PO validation error surfaced.
- AI OCR: configuration/image errors and empty result state visible.
- Fiscal-period close now requires destructive confirmation.
- Commission deactivation and HR leave decisions show busy state and block double clicks.
- Web typecheck and lint passed.

### 2.9 Database ledger guards — `b268a81`

- New migration `0027_ledger_guards` installs append-only/immutability triggers and the positive unit-factor check
  in every database (previously only applied by `prisma/seed.ts`). Idempotent and safe to retry.
- `npx prisma validate` passed with a stub `DATABASE_URL`.

### 2.10 Manual journal subledger validation — `4ce8098`

- `JournalPostingService` now requires both `partyType` and `partyId` for a tag, only permits tags on the
  configured receivables/payables control account, and validates that the party exists and is active.
- Prevents manual journals from fabricating AR/AP aging without a source document.
- Added `journal-posting.spec.ts` (3 passing tests). API typecheck passed.

### 2.11 Production migration recovery — `ec16f20`

Render/Neon deploys failed with P3009 on `0026_tenant_isolation`. Investigation showed the failure was not only
the old non-idempotent migration but also the recovery script: it selected a `success` column that Prisma's
`_prisma_migrations` table does not have, caught the resulting error as "fresh database", and never marked the
failed attempt as rolled back.

- `recover-failed-migration.js` now checks table existence with `to_regclass('_prisma_migrations')`,
  detects a failed row as `finished_at == null && rolled_back_at == null`, passes an explicit schema path to
  `prisma migrate resolve --rolled-back`, and fails loudly on unexpected errors.
- Added `migration-recovery.spec.ts` (4 passing tests). No production database was touched from this workspace.

### 2.12 Cashbox, workflow permission and statement controls — `0d2394e`

- Sales and purchase cash documents now lock the selected financial account with a tenant-scoped raw-SQL row lock,
  enforce `CashboxClosingService.assertDayOpen`, and check available funds when cash leaves the box
  (purchase invoices, cash sales returns). Representative custody postings are unaffected.
- Purchase freight is credited to the same settlement account as the invoice (tagged to the supplier on credit),
  removing the silent default-`CASH` fallback.
- Treasury workflow permissions seeded in 2.2 are now route-enforced: voucher create/close require `treasury:post`,
  cancel/reopen require `treasury:reverse`, closing preview requires `treasury:review`, cheque settlement requires
  both `cheques:deposit` and `cheques:clear`, bounce requires `cheques:bounce`, reconciliation requires
  `banks:reconcile`.
- Bank reconciliation rejects statements dated on/before the previous statement and lines dated after the
  statement date.
- Added four specs (cashbox controls for sales/purchases, treasury permission metadata, reconciliation statement
  controls). API typecheck passed.

### 2.13 CI schema drift fix

CI exposed three differences between the committed migrations and `schema.prisma`: the `AssetDepreciation.assetId`
foreign key delete action and the two `etaUuid` indexes added by migration `0016_eta_einvoicing`. The schema did not
declare what the applied migrations already created. The schema now declares `onDelete: Cascade` for the asset
relation and `@@index([etaUuid])` on both invoice models, so no production DDL or data change is needed.

With that drift removed, CI reached the database-backed suites and exposed two latent bugs:

1. The seed created the admin user without `organizationId`, so the tenant middleware could not update
   `lastLoginAt` on the first successful login and e2e logins returned 401. `seedAdmin()` now assigns the default
   organization to newly created admins.
2. Tenant scoping converts `findUnique` to `findFirst`, but left Prisma composite selectors such as
   `customerId_productId` and `representativeId_closingDate` in the `where` clause. Prisma rejected those queries
   with 500 errors. `PrismaService.flattenUniqueWhere()` now expands composite selectors to flat fields for both
   reads and write ownership checks, with a new unit spec.
3. The same ownership pre-check treated every `upsert` of a not-yet-existing row (attendance, route visits,
   customer prices, budgets, settings) as a cross-tenant 404. Tenant-aware upserts now convert to an explicitly
   stamped `create` when no owned row exists; existing rows still take the validated update path.
4. Two database-backed e2e suites still asserted pre-social-insurance and pre-agreement expectations. They now
   check net pay with the 11% employee social-insurance share and treat credit freight as part of the supplier
   payable (the policy already asserted by `purchase-cash-control.spec.ts`), instead of expecting a cash outflow.

`prisma validate`, `prisma generate`, API typecheck and the new middleware spec passed locally.

### 2.15 CI completion and merge to `main`

- `f51ffdf` aligned `schema.prisma` with the committed migrations; `migrate diff --exit-code` reports
  `No difference detected.` in CI.
- `3fd669c` scoped newly seeded admins to the default organization, clearing the e2e login 401s.
- `144be4a` flattened composite unique selectors before tenant rewrites, clearing the 500s.
- `1742b50` made tenant upserts create their row when none exists and added a unit spec.
- `43dfbb2` aligned the remaining DB-backed expectations with the already-implemented social-insurance and
  credit-freight policies. CI on the PR head passed both `verify` and `docker`.
- PR #40 was merged into `main` on 2026-11-29; the merge commit is `ea2cc51`. Post-merge `verify`, `docker` and
  `build` checks all passed on `main`. No production database was touched from this workspace.

## 3. Verification

Executed locally on 2026-11-29 with test JWT secrets and a stub `DATABASE_URL` where the CLI required one:

| Check | Result |
|---|---|
| `npx prisma validate` | PASS |
| `npx prisma generate` | PASS |
| `npm run typecheck` (all 5 workspaces) | PASS |
| `npm run lint` (all 5 workspaces) | PASS |
| `npm run build` (API, web, mobile, engine, shared) | PASS — Next.js generated 42 pages |
| `npm test` | API 30/57 suites passed (113 tests), 27 DB-backed suites skipped; mobile 16 suites/85 tests; web 3/11; engine 2/11 |
| GitHub CI on PR head `43dfbb2` | `verify=success`, `docker=success` |
| GitHub CI on `main` merge `ea2cc51` | `verify=success`, `docker=success`, `build=success` |
| PR #40 / `main` | PR merged; both refs at `ea2cc51` |

The 27 skipped API suites require PostgreSQL. No local Docker daemon, `psql`, `pg_ctl` or server is installed;
CI supplies PostgreSQL 16 and is the authority for those suites. Skips are reported rather than hidden.

## 4. Production deployment status

Earlier Render/Neon deploy logs showed P3009 on `0026_tenant_isolation` with `26 migrations found` and the old
`migration history not present yet (fresh database)` message because `main` was pinned to `4a047db` while the
fixes lived only in PR #40. PR #40 is now merged into `main` at `ea2cc51`, which contains all 27 migrations,
the corrected recovery detection and `0027_ledger_guards`. `render.yaml` has `autoDeploy: true` with no branch
override, so Render should pick up the merge automatically; a successful start must report `27 migrations found`
and must not print the old fresh-database message. If the service is pinned to another branch, set both
`erp-api` and `erp-web` back to `main` and trigger a deploy. No direct SQL, seed reset or production mutation was
run from this workspace.

## 5. Residual risks and owner decisions

- Fiscal-period reopening, approval/reversal policies and budget approval workflow need explicit owner policy;
  no policy was invented.
- Depreciation methods/useful lives remain configurable; no default was imposed.
- `banks:post` is seeded but not yet attached to a dedicated bank-posting route; bank workflow coverage is partial.
- Cash invoices without a selected `financialAccountId` still post to the default `CASH` GL account and therefore
  cannot be checked against a cashbox balance or closed day. Requiring account selection is a UX/policy change and
  was not introduced without approval.
- Cost-center allocation, discount and credit-note policies are not implemented.
- Live ETA/eSeal, Meta templates, Google Vision and marketplace webhook credentials are needed for external
  validation; only mocked tests currently cover those paths.
- CI database-backed results should be reviewed before marking ledger, statement or aging modules complete.

## 6. Review guidance

Review PR #40 commit by commit in the order listed in section 2. Each commit is independently buildable and was
pushed after its own typecheck/tests. The module-by-module evidence and honest status labels are in
`FINANCIAL_MODULES_STATUS.md`; the original baseline constraints are in `docs/FINANCIAL_PREWORK_AUDIT.md`.
