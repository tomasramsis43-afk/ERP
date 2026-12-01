# ERP — Performance Report

**Branch:** `feature/erp-complete-audit-and-repair`
**Date:** 2026-12-01
**Target:** More than 20 concurrent employees

---

## 1. Performance testing performed in this mission

No live load test was executed on this Windows host because:
- No PostgreSQL/Redis database is running locally (Docker was not used).
- No load-testing tool (k6/artillery/autocannon) was executed against a live server.

Therefore **no claim is made** that 20 or 30 concurrent users are supported based on a test run in this mission.

---

## 2. Performance evidence from prior session (2026-11-28)

Per `docs/TEST_RESULTS.md` (run against local PostgreSQL 16):

| Suite | Result | Detail |
|-------|--------|--------|
| Performance E2E | PASS | 3 suites — 150 concurrent sales, reports, paged lists |
| `@erp/api database suites` | PASS | 187 passed, 0 failed (performance suite passes when run isolated) |

These results were obtained in a prior session and are documented here for reference; they were not re-executed in this mission.

---

## 3. Performance-relevant design (from actual code)

| Area | Implementation |
|------|----------------|
| Rate limiting concurrency caps | `RateLimitStore.acquire()` limits simultaneous in-flight requests per user (`concurrency.max`, `leaseMs`) — prevents a single user from starving others |
| Reference cache | `ReferenceCacheService` with TTL and max value bytes (`REFERENCE_CACHE_TTL_SECONDS=300`, `REFERENCE_CACHE_MAX_VALUE_BYTES=262144`) |
| Compression | `compressionMiddleware()` — gzip/brotli for JSON and text; already-compressed payloads (PDF/XLSX) bypassed |
| Prisma transaction timeouts | `maxWait: 10_000`, `timeout: 30_000` (Neon high-latency tolerance) |
| Database indexes | Migration `0036_performance_indexes` adds composite indexes; indexes on `organizationId`, `status`, dates, foreign keys |
| Connection handling | Prisma client connection pool; Redis optional with in-memory fallback (outage degrades to per-instance limits, never fails requests) |
| External HTTP resilience | Circuit breaker with timeout/retries/backoff for ETA, WhatsApp, Google Vision, e-commerce |
| Stock balance row locking | `StockService.lockBalances` locks rows in global order to prevent deadlocks under concurrent multi-line operations |
| Cashbox closing guard | At most one POSTED closing per `(financialAccountId, closingDate)` under row lock |

---

## 4. Metrics that should be measured (recommended for production rollout)

When a live environment is available, run progressive load tests and record:

| Metric | Target |
|--------|--------|
| Concurrent users | 5 → 10 → 20 → 30 |
| Average latency (login, dashboard, reads, writes) | < 500 ms (reads), < 1 s (writes) |
| P95 / P99 latency | Document actual values |
| Error rate | Near 0% at 20 concurrent users |
| Memory usage | Within container limits |
| CPU usage | Within container limits |
| Database connections | Stable (no leaks) |
| Rate-limit false positives | None under normal load |

**Do not claim 30-user support unless a real test demonstrates it.**

---

## 5. Conclusion

Performance-relevant safeguards are in place (rate limiting, caching, compression, indexing, transaction timeouts, row locking, circuit breakers). Prior-session results showed 150-concurrency performance E2E passing. No load test was re-executed in this mission; the 30-user claim remains unverified and must not be asserted without a real test.
