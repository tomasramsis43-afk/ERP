# Initial Forensic Findings

Repository: `tomasramsis43-afk/ERP`
Baseline: `main` (388 tracked blob paths observed during tree inspection)
Working branch: `claude/erp-forensic-audit-repair`
Status: static source inspection only; runtime tests intentionally deferred per owner instruction.

## Confirmed findings

### DOC-001 — README contains materially stale feature-status statements
Severity: MEDIUM
Category: DOCUMENTATION / RELEASE READINESS

Evidence:
- `README.md` claims the web app is read/report-only and document creation/editing is done through API only.
- Actual web implementation includes create/edit form infrastructure in `apps/web/components/ResourcePage.tsx` (create button, ResourceForm, POST/PATCH flow) and invoice creation UI in `apps/web/components/InvoicePage.tsx`.
- Sales and purchase routes mount InvoicePage: `apps/web/app/(app)/sales/page.tsx` and `apps/web/app/(app)/purchases/page.tsx`.

Impact:
Documentation understates actual web capabilities and can cause maintainers or automated coding agents to incorrectly classify working features as missing.

Action:
Update README only after a route-by-route inventory confirms the exact supported create/edit operations. Do not infer that every ERP module has full CRUD merely because shared form components exist.

### DOC-002 — README says mobile has no barcode scanning, but barcode scanning is implemented
Severity: MEDIUM
Category: DOCUMENTATION

Evidence:
- `apps/mobile/src/screens/BarcodeScanner.tsx` implements Expo Camera barcode scanning.
- `apps/mobile/src/core/barcode.ts` resolves product, unit, and product-code matches and handles ambiguous matches.
- `apps/mobile/src/screens/ProductPicker.tsx` imports and renders BarcodeScanner and calls lookupBarcode.

Impact:
README's blanket statement that barcode scanning is absent is false for the product-picker workflow.

Action:
Correct the documented limitation. Device-level camera permission and scan behavior still require physical-device testing.

### DOC-003 — README claims mobile catalogue pull is always a full snapshot, but product delta sync exists
Severity: MEDIUM
Category: DOCUMENTATION

Evidence:
- `apps/mobile/src/sync/syncEngine.ts` defines productsSince cursor behavior and FULL/DELTA snapshots.
- `apps/mobile/src/api/client.ts` sends productsSince to `/sync/pull` when available.
- `apps/mobile/src/db/database.ts` stores productsCursor/productsFullAt, requests deltas, and merges DELTA product snapshots.

Impact:
The README describes the sync strategy inaccurately. The implementation appears to support incremental product-catalogue sync, while other snapshot fields may still be refreshed as a snapshot.

Action:
Document the actual per-entity sync behavior after reviewing the server snapshot service. Do not describe the entire sync as incremental unless all entities are incremental.

### DOC-004 — README's Redis statement is too broad
Severity: LOW
Category: DOCUMENTATION

Evidence:
- `apps/api/src/config/throttler.ts` conditionally constructs Redis throttler storage when `REDIS_URL` is configured and falls back to in-memory storage on Redis errors.
- Without `REDIS_URL`, throttling uses in-memory storage.

Impact:
The statement that no code uses Redis is inaccurate for deployments that configure REDIS_URL. However, Redis is optional and not necessarily used by the current deployment.

Action:
Clarify that Redis-backed rate limiting is optional and requires REDIS_URL. Verify production environment configuration separately.

### DOC-005 — Arabic PDF export is documented as unsupported
Severity: LOW
Category: KNOWN LIMITATION

Evidence:
- `README.md` explicitly states Arabic PDF shaping is unsupported and Arabic reports are exported to Excel; English PDF is supported.

Impact:
This is a documented product limitation, not an inferred code defect. It should remain visible in release readiness until an Arabic-capable PDF solution is implemented and tested.

Action:
Do not claim Arabic PDF support. Evaluate a shaping-capable renderer only as a separately scoped feature.

### DOC-006 — Push notifications are not the same as the in-app notification center
Severity: LOW
Category: FEATURE SCOPE / DOCUMENTATION

Evidence:
- `apps/mobile/src/screens/NotificationCenterScreen.tsx` implements an in-app notification/alert center using local outbox, stock, sync and day-state data.
- `apps/mobile/package.json` does not declare expo-notifications.
- README states push notifications are not available.

Impact:
The app has an in-app notification center, but there is no evidence in the inspected files of remote push-notification registration/delivery.

Action:
Keep the distinction explicit: in-app alerts exist; remote push delivery remains unverified/not implemented based on current evidence.

## Important verification notes

- Purchase cancellation code calls `StockService.reverseMovements` and reverses the original journal lines. `StockService.ApplyMovementInput` includes a documented `removalCost` mechanism for reversing original receipt cost. This is evidence of an intentional fix, not proof that every cancellation edge case is correct. Validate with database-backed tests before raising or closing an accounting defect.
- Mobile automatic sync is triggered by connectivity changes and uses retry/backoff in `apps/mobile/src/sync/syncRunner.ts`. This is not proof of OS-managed background execution after the app is terminated.
- The mobile barcode workflow exists in the product picker, but camera behavior has not been exercised on a physical device.
- README states mobile screens have not been run on a device and web has not been exercised in a browser. These remain runtime verification gaps.
- No tests, builds, migrations, or production operations were run during this initial source-inspection phase, as requested: testing is deferred until the next stage.

## Next inspection targets

1. Trace all API controllers/services and corresponding web/mobile entry points.
2. Verify branch isolation and authorization at controller/service/database query boundaries.
3. Inspect the full stock reversal implementation and purchase cancellation tests.
4. Inspect server-side sync snapshot implementation and cursor correctness.
5. Inventory all mobile screens and determine which are reachable and backed by real API/local persistence.
6. Inventory every web route and determine exact create/edit/detail coverage.
7. Inspect accounting engine, posting invariants, and full-cycle tests.
8. Produce the final evidence-backed missing-feature and defect matrices before broad code changes.
