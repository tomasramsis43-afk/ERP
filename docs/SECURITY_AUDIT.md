# Security audit (partial)

Method legend: STATIC = code read, not executed. TESTED = automated test ran.

| Item | Result |
|---|---|
| Authorization is enforced on the server | TESTED: global JWT + permission guards; `route-access.spec.ts` fails CI on any route without a rule |
| Fail-open guard | FIXED + TESTED: deny-by-default, `route-access.spec.ts` fails CI on any route without a rule |
| SQL injection | STATIC: raw SQL only via tagged templates |
| Rate limiting | TESTED: Redis-backed throttling with in-memory fallback, persistent login lockout, and per-route webhook/ auth throttles |
| Secrets | TESTED: env loader rejects placeholders, short secrets and malformed values; `.env` is not committed. Git history not scanned |
| CORS / headers | TESTED: helmet, explicit origin validation, wildcard rejected in production |
| Tenant isolation | TESTED: Prisma middleware scopes every business model; system-admin cross-tenant access requires `x-tenant-mode: all` and is logged (or disabled with `TENANT_CROSS_ACCESS=false`) |
| E-commerce webhooks | TESTED: HMAC-SHA256 over the raw body, constant-time comparison, connection must be active and configured, rate limited |
| Audit context | TESTED: every audit record inherits IP/user-agent from the request when the caller does not supply them |
| Observability | TESTED: request ids on responses/logs/errors, structured HTTP logs, readiness/liveness endpoints and metrics snapshot |
| Mobile token storage | SecureStore (not AsyncStorage). STATIC |
| Cleartext traffic | FIXED: production builds HTTPS-only; stored http address ignored in production |
| Device id | Label only, never authentication. TESTED (uuid) |
| IDOR, branch isolation (`branchScope` from main), user-data isolation | STATIC: guarded via tenant/branch scopes; not fully audited |
| Refresh-token rotation internals | STATIC: rotating/reuse-revocation implemented; not fully audited |
| File uploads, XSS/CSRF on web | NOT AUDITED |
| Dependency vulnerabilities | NOT RUN |

## Optional integration validation

`GET /api/v1/health/integrations` reports which of ETA, WhatsApp and Google Vision
are configured, without returning secret values. Unit tests cover ETA document
building/signing/token caching, WhatsApp message construction, OCR parsing and
webhook signature verification with mocked external responses. Real sandbox
acceptance still requires credentials and platform approval.
