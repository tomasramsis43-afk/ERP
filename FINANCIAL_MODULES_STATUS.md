# Financial modules status

Status values: **complete**, **partial**, **incomplete**, **needs decision**, **needs extra testing**.
A module is never marked complete only because a UI screen exists: backend enforcement and tests are required.
Last updated after PR #40 was merged into `main` at `ea2cc51` on 2026-11-29.

| Module | Status | Evidence / remaining gap |
|---|---|---|
| Authentication & RBAC | Partial | Global deny-by-default permission guard verified by spec. Granular finance/treasury/bank/cheque workflow permissions seeded and now enforced on treasury voucher, closing, cheque settlement/bounce and bank reconciliation routes (`treasury-permissions.spec.ts`). Broader workflow-permission adoption outside treasury remains. |
| Audit log | Partial | Append-only database trigger is now installed by migration `0027_ledger_guards`, not only by seed. Previous-values capture is implemented for key workflows only. |
| Chart of accounts | Partial | Tree, active/postable flags, Arabic/English names, CRUD API and web screen exist. Account-level statement drill-down still needs DB-backed verification. |
| Journal entries | Partial | Posting engine (balanced validation, period checks, idempotency), immutability triggers and party-subledger validation are in place with unit tests. Draft/review/approve lifecycle and reopen policy remain owner decisions. |
| General ledger | Partial | Account statement endpoint reads posted lines; raw-SQL tenant predicate fixed in `ledger-reports.service.ts`. Full cross-tenant DB-backed regression still needs CI. |
| Trial balance | Partial | Report reads posted journals; web footer totals corrected. Invariant test against deliberately unbalanced data is still needed. |
| Opening balances | Complete | Balanced, idempotent, party-tagged journals; covered by tests and unchanged by this mission. |
| Recurring journals | Partial | API + web screen exist; execution schedule/approval controls need DB-backed verification. |
| Fiscal periods / year-end close | Partial | Posting respects period status; destructive close action now requires confirmation in the UI. Reopening remains guarded by a sensitive permission and an owner decision. |
| Financial statements (income statement, balance sheet, cash flow) | Partial | Built from posted journal data; VAT-return subtraction, COGS mapping and annual budget scope corrected with specs. Statement invariants need CI database verification. |
| VAT | Partial | Invoice-level 14% VAT preserved; zero-rate handling, sales-return output VAT and purchase-return input VAT corrected; declaration tab exposed in reports with English/Arabic export hint fixed. ETA live sandbox validation still requires credentials/eSeal. |
| Customers / AR | Partial | Statements, aging, credit limits and collections exist; aging export fixed; manual subledger tags now only allowed on the receivables control account with an active customer. DB-backed aging scenarios remain in CI. |
| Suppliers / AP | Partial | Statements, aging and payment flows exist; manual tags restricted to the active payables control account; credit purchase freight now stays on the tagged payable line. Discount policy remains unverified. |
| Sales / revenue | Partial | Invoice/return posting, credit-limit override reasons and price permission checks exist. Cash invoices now lock the selected cashbox, respect closed days, and cash returns check available funds. Default-CASH postings without a selected financial account remain a documented limitation. |
| Purchases / expenses | Partial | Invoice/return posting, landed-cost spread and VAT input handling exist. Cash purchases now lock the cashbox, respect closed days and check funds; freight uses the selected settlement account instead of the default CASH account. |
| Treasury (cashboxes, vouchers, transfers, closing) | Partial | Voucher idempotency, closed-day freeze, cashbox non-negative checks, workflow permissions and tests (`treasury-validation.spec.ts`) are in place. Draft/review/approve workflow is not yet enforced beyond permissions. |
| Banks / bank accounts | Partial | Balances and statements read posted journals; raw-SQL row lock is tenant-scoped. Bank workflow permission `banks:post` is seeded but not yet attached to a dedicated route. |
| Cheques | Partial | Incoming/outgoing lifecycle, distinct settlement/bounce journal keys and date validation tested. Settlement now requires both deposit and clearing workflow permissions. Due-date alerts need DB-backed verification. |
| Bank reconciliation | Partial | Statement balance must match selected posted lines; statement dates must advance and cannot include post-statement lines (`reconciliation-statement.spec.ts`). Automatic statement import/suggestions are not implemented. |
| Budgets | Partial | Annual-scope variance calculation fixed and covered by spec. Approval/revision workflow remains a policy decision. |
| Fixed assets / depreciation | Partial | Asset create/depreciation transaction reads and system-account mapping fixed with spec. Depreciation methods/useful lives remain configurable owner decisions. |
| Branches / cost centers | Partial | Branches and user/warehouse assignment exist; cost-center allocation into statements is not implemented. |
| Dashboard / KPIs / charts | Partial | Aging, profitability, cash-flow and VAT KPIs, visible API errors and empty sales-trend state added; web typecheck/lint/build pass. No UI interaction tests cover the dashboard yet. |
| Excel / PDF / printing | Partial | Arabic RTL PDF fonts, Excel export and print styles exist; both export formats now correctly advertise Arabic support. Report-specific headers/signatures remain unverified. |
| e-invoicing (ETA), WhatsApp, OCR, webhooks | Partial | Code paths and mocked tests exist. Live validation needs ETA sandbox credentials/eSeal, Meta approval/templates, Google Vision key and real marketplace webhook secrets. |

## Validation evidence (local, 2026-11-29)

- `npx prisma validate`: PASS. `npx prisma generate`: PASS.
- Full `npm run typecheck` and `npm run lint`: PASS in all five workspaces.
- Full `npm run build`: PASS, including Next.js static generation (42 pages).
- Full `npm test`: PASS — API 30 suites / 113 tests, mobile 16 / 85, web 3 / 11, accounting engine 2 / 11.
- 27 API suites / 160 tests are skipped locally because no PostgreSQL/`DATABASE_URL` is available; GitHub CI on
  `43dfbb2` and on the `main` merge `ea2cc51` ran them against PostgreSQL 16: `verify`, `docker` and `build` all
  passed. CI is the authority for those suites.

## Production deployment note

The old P3009 on `0026_tenant_isolation` was caused by the recovery script querying a non-existent `success`
column and misclassifying that error as a fresh database. Fixed in `ec16f20` and now merged to `main` at
`ea2cc51` together with all 27 migrations and `0027_ledger_guards`. Earlier logs reported `26 migrations found`
because Render was still deploying `4a047db`; with `autoDeploy: true` it should now start from `main`. A correct
start reports `27 migrations found` and does not print `migration history not present yet (fresh database)`.
If the service is pinned elsewhere, set `erp-api` and `erp-web` back to `main` and redeploy. No direct production
database mutation was performed from this workspace.

## Decisions requiring owner input

- No currency, VAT rate or accounting policy was changed: defaults remain `EGP` and invoice-level `14%` VAT.
- Fiscal-period reopening and approval policies (who may approve/reverse/post) remain owner decisions.
- Depreciation methods/useful lives are configurable; no default policy was invented.
- Cost-center allocation and discount/credit-note policies need owner sign-off before implementation.
- Meta template approval, ETA sandbox credentials, Google Vision key and marketplace webhook secrets are required for live integration validation.
