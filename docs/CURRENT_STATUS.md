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

No application build, automated test suite, database migration, or deployment was run as part of the documentation cleanup. The last recorded test summaries were in the reports removed by this cleanup and must not be treated as current verification.

## Required verification

1. Install dependencies from the lockfile.
2. Run formatting, lint, and TypeScript checks.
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
- [Deployment guide](DEPLOYMENT_GUIDE.md)
- [Operations runbook](operations/runbook.md)
