# Execution progress

Resume by reading this file and `git status`. Do not redo finished work.

## Current phase
Implementation is complete for the automated stack: API, web, mobile logic, CI, security
hardening, tenant isolation, observability and optional-integration scaffolds. Remaining work
is real-world validation that needs credentials or hardware (ETA sandbox, Meta templates,
Google Vision key, marketplaces, a browser pass and an Android device pass).

## Done
See `MASTER_AUDIT_REPORT.md`, `STATUS_AND_GAPS.md` and the git log from `9c70c03` onward.
Recent passes added: FEFO alerts, PWA offline queue, multi-currency sales, password reset and
portal registration, Egyptian payroll, advanced accounting, full tenant isolation, production
migration recovery, contract tests for ETA/WhatsApp/OCR/webhooks, secure webhook signatures,
request ids/structured logs, readiness/liveness and metrics.

## Verification
Local `npm run typecheck`, `npm run build` and `npm test` pass (database-backed E2E suites are
skipped without `DATABASE_URL`; CI supplies PostgreSQL 16 and runs them). `prisma validate` and
`prisma generate` pass. Database-backed end-to-end suites and the server smoke test run in CI.

## Next steps (in order)
1. Watch the Render deploy after the tenant-migration recovery change; confirm `0026` applies.
2. Validate ETA sandbox signing/submission with a real eSeal and client credentials.
3. Get Meta approval/templates and a Google Vision key; validate live sends/OCR.
4. Configure Salla/Zid/Shopify webhook secrets and exercise the live signature path.
5. Run the real-device Android and browser passes; fix anything they reveal.
6. DONE (PR #28): representative data isolation; finding A (purchase-cancel costing) fixed with a database test.

## Engineering decisions
- App id is `com.erpfield.app` (never published). Replace with the company's own reverse-domain id before the first store release; it cannot change afterwards.
- HTTP is allowed only in development/preview builds (`app.config.js`); production is HTTPS-only.
- Permissions guard is deny-by-default; new routes must declare `@RequirePermissions`, `@Public` or `@AnyAuthenticated`.
- No accounting or costing rule was changed without database tests.
- E-commerce webhooks trust only an HMAC over the raw body, never the connection id alone.
