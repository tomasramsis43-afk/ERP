# Known limitations

- Not verified on a real device: camera scanner, SQLite transactions under crash, PDF Arabic shaping, RTL layout, sync.
- Pull is a full snapshot; large catalogues are slow to sync. No OS-level background sync.
- Push notifications not implemented (needs credentials and a token endpoint).
- Redis throttling exists on main but was not audited here.
- Local van stock is an estimate between syncs; the server decides.
- See `STATUS_AND_GAPS.md` (main's current list) for server-side gaps; it supersedes the README for this.
- VAT and the remaining reports were not audited. Accounting integrity (randomised debit = credit, period locks, double posting), IDOR across organizations and roles, web-to-API route/DTO consistency (`scripts/audit-web-api.mjs`, also run in CI) and query performance at 100k journal lines (`apps/api/prisma/perf`) were checked; the e2e specs need a seeded PostgreSQL and a generated Prisma client to run.
- Application id is `com.tomasramsis.erp` (changed 2026-12-01 while no builds were installed on real devices; changing it later breaks in-place updates).
- Branch isolation: sales, purchases and stock documents are scoped through their warehouse; treasury (cashboxes, vouchers, cheques, closings), journal entries, payroll and HR carry or inherit a `branchId` (migration 0032) and the ledger report filters by it. Rows created before 0032 whose owner could not be derived have no branch and are visible only to users without a branch; assign them a branch by hand. Dashboard and other report queries that bypass the Prisma middleware were not re-checked.
- Open dependency vulnerabilities need major upgrades (NestJS 11, Next.js, Expo); see `docs/DEPENDENCY_AUDIT.md`.
- Collection distribution is a read-only FIFO preview over the party ledger (same rule as aging); it is not stored per invoice, so a collection cannot be pinned to a chosen invoice.
- Opening balances and branches: `Account.openingDebit/openingCredit` belong to the organization. For a branch-scoped user the trial balance, account ledger and balance sheet now include an opening balance only for the GL accounts of that branch's cashboxes and banks (`PrismaService.openingAccountIds`, fixed 2026-12-01); shared accounts show branch movements only, so a branch user's balance sheet will not balance on its own. Organization-wide users are unchanged.
- Route visits now inherit their branch from the representative (fixed 2026-12-01); fixed assets, budgets and e-commerce orders remain organization-wide by design (`docs/BRANCH-ISOLATION-CLASSIFICATION.md`).
