# Project status

**Snapshot date:** 2026-12-02  
**Baseline branch:** `main`  
**Baseline commit inspected:** `6f5510b9e07ca962122d62ef46462aef1ef5dd45`

This is the single maintained status page for the repository. Previous point-in-time audit, repair, progress, and test-result reports have been removed so they cannot be mistaken for the current state.

## What is known from repository structure

- The repository is a TypeScript monorepo.
- Main applications present: API, web application, Expo mobile application, and Electron desktop client.
- Shared packages include the accounting engine and shared types.
- PostgreSQL and Prisma schema/migrations are part of the API.
- Infrastructure, deployment configuration, operational scripts, and GitHub Actions workflows are present.
- Technical references retained in this repository include architecture decisions, accounting rules, design standards, deployment guides, and the operations runbook.

These are inventory observations, not a claim that every feature has been independently tested or verified.

## Validation status for this cleanup

Local application commands were not run directly during this maintenance session. GitHub Actions CI run **507** completed successfully on commit `62dc536c2869c06188c3ad47e440ae90688b9e41`. It passed dependency installation, shared-package builds, Prisma generation/migrations/seed, typecheck, workspace lint scripts, web/API consistency audit, automated tests, API smoke checks, backup/restore verification, baseline migration generation, and API/web Docker image builds. Later commits after this verified code snapshot contain documentation-only changes. A separate CI run is checking the final documentation snapshot. No production database migration or deployment was performed.

**Tooling note:** workspace `lint` scripts currently invoke `tsc --noEmit`, duplicating the typecheck rather than running a dedicated ESLint/style-lint pass. The root `.editorconfig` provides basic whitespace/line-ending consistency; it is not an auto-formatter.

## Required verification

1. Install dependencies from the lockfile.
2. Run TypeScript checks; introduce a dedicated linter/formatter after agreeing on rules and applying them incrementally.
3. Run unit tests for shared packages, API, web, and mobile.
4. Run API integration/end-to-end tests against a disposable PostgreSQL database.
5. Build web, API, mobile, and desktop targets using the repository's documented CI workflows.
6. Review tenant and branch isolation, authorization, audit logging, and financial posting/reversal invariants.
7. Test mobile workflows on physical Android devices, including offline sync and Arabic RTL.
8. Validate external integrations only with approved sandbox credentials.

## Maintenance rules

- Update this page only after checks have actually been run; include the date, exact commands/workflows, and pass/fail outcome.
- Keep operational instructions and architecture decisions in their dedicated documents; do not duplicate project status across multiple reports.
- Never remove accounting source records, journal entries, audit history, schema migrations, or business logic as part of documentation cleanup.
- Do not describe a feature as complete based only on the presence of its files or screens.

## Useful technical references

- [Known limitations](KNOWN_LIMITATIONS.md)
- [Architecture decisions](architecture/)
- [Accounting rules](accounting/rules.md)
- [Server deployment guide](SERVER_DEPLOYMENT_GUIDE.md)
- [Mobile release guide](MOBILE_RELEASE_GUIDE.md)
- [Operations runbook](operations/runbook.md)
