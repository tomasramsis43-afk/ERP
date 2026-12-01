# Current status (2026-12-01)

Single entry point for project status. Older point-in-time reports live in `docs/archive/` and the audit files under `docs/`; they are history, not current truth.

## Verified (local, 2026-12-01)
- accounting-engine 24 tests, web 16 tests + production build, mobile 143 tests + typecheck: pass.
- Web-to-API consistency (`npm run audit:web-api`): 281 routes, 182 calls, 0 unmatched.
- API unit and e2e suites need a generated Prisma client and PostgreSQL; CI is the authority.

## Security / dependencies
- Web on Next.js 16 / React 19; API on NestJS 11; `TENANT_CROSS_ACCESS` defaults to `false`.
- `npm audit --omit=dev`: 0 critical, 4 high (Expo tooling), 20 moderate. See `DEPENDENCY_AUDIT.md`.

## Open
1. Expo SDK upgrade plus a real-device test pass (camera, SQLite crash safety, Arabic PDF, RTL, sync).
2. Branch isolation: the dashboard and ledger/inventory raw-SQL queries were re-read (2026-12-01) and apply the branch predicate; route visits were found unscoped and now inherit the branch through their representative. Open design decision: `Account.openingDebit/openingCredit` are organization-wide, so a branch-scoped user's trial balance, ledger, income statement and balance sheet add the whole organization's opening balance to branch-only movements (see `KNOWN_LIMITATIONS.md`). Pre-0032 rows without a branch need manual assignment.
3. ETA, WhatsApp, OCR and e-commerce integrations need real sandbox/platform approval.
4. Placeholder app id `com.erpfield.app`; no push notifications.
5. Rotate any GitHub token that was ever pasted into a chat or environment.

Details: `STATUS_AND_GAPS.md`, `KNOWN_LIMITATIONS.md`.
