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
