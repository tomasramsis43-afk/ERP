# Dependency audit (production dependencies, 2026-11-29)

`npm audit --omit=dev`: 2 critical, 12 high, 20 moderate. `npm audit fix` (non-breaking) changes nothing; every remaining fix needs a major upgrade, so none was applied unattended.

| Severity | Package | Where | Action needed |
| --- | --- | --- | --- |
| critical | `next` (<=16.3.0-preview.10, installed 14.2.18) | web | Plan a Next.js major upgrade and test the web app |
| critical | `tar` (<=7.5.20, via Expo/EAS tooling) | mobile build tooling | Upgrade Expo SDK; not shipped in the API |
| high | `@nestjs/platform-express`, `@nestjs/config`, `@nestjs/swagger`, `multer`, `body-parser` | API | Upgrade NestJS 10 -> 11 together; re-run all e2e |
| high | `lodash`, `js-yaml`, `postcss`, `@xmldom/xmldom`, `image-size`, `cacache` | transitive | Cleared by the upgrades above, check afterwards |
| high | `@expo/cli` | mobile tooling | Upgrade Expo SDK |

Recommended order: NestJS 11 upgrade (API exposure, highest priority), then Next.js, then Expo. Run `npm audit --omit=dev` after each and the full e2e suite against a seeded database.

## Update 2026-12-01
- Web upgraded to Next.js 16.4.6 / React 19 (clears the critical `next` and `postcss` advisories). `cookies()` and route `params` are now awaited; web typecheck, build and 14 unit tests pass.
- NOT done: NestJS 10 -> 12 (`@nestjs/platform-express`, `config`, `swagger`, multer, body-parser) and Expo SDK upgrade. They could not be verified without a generated Prisma client and a seeded PostgreSQL; do them on a branch with CI e2e as the gate.
- `npm audit --omit=dev` now: 2 critical (`tar`, `cross-spawn`; Expo tooling only), 12 high, 22 moderate.
- `TENANT_CROSS_ACCESS` now defaults to `false` in `.env.example` and `render.yaml`.

## Update 2026-12-01 (branch fix/nestjs-upgrade)
- API upgraded to NestJS 11 (NestJS 12 is ESM-only and breaks the CommonJS build and Jest; moving to ESM is a separate task). Only code change: `expiresIn` cast to `JwtSignOptions['expiresIn']` in `auth.service.ts`. Root `overrides` pins `@nestjs/common` ^11.2.12 (avoids a duplicate v10 copy via `@nestjs/jwt`).
- `tar` and `cross-spawn` forced to patched versions via root `overrides` (Expo tooling only).
- `npm audit --omit=dev`: 0 critical, 4 high (`@xmldom/xmldom`, `image-size`, `js-yaml`, `postcss` inside Expo tooling), 20 moderate.
- Verified locally: API type errors unchanged vs. before the upgrade (the Prisma client cannot be generated in the sandbox), web build/tests, mobile typecheck/143 tests. NOT verified: API boot and e2e tests; CI with PostgreSQL must pass before merging.
- Expo SDK upgrade is still open and is the only way to clear the remaining high items; it needs a real-device test pass.
