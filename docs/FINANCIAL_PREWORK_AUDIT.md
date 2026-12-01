# Financial development — pre-work audit

Created before any source change on branch `feature/complete-financial-management`.

## Repository state
- Source of truth worked on locally: `D:\ERP-main`.
- Git mirror used for commits: `C:\Users\tomas\AppData\Local\Temp\opencode\erp-repo`.
- Baseline commit: `4a047db` (pushed to `main` before this mission).
- `git status` on the mirror was clean before creating the branch.
- New branch created: `feature/complete-financial-management`. No work on `main`.

## Environment constraints
- No Docker daemon, `psql`, `pg_ctl` or local PostgreSQL server is installed on this machine.
- Database-backed E2E suites cannot be executed locally without a separate test database.
- CI already provides PostgreSQL 16; the real database tests will be reported from CI when available.
- GitHub CLI is not installed, but the GitHub REST API is reachable with the existing git credential, so a pull request can be opened without pushing directly to `main`.

## Rules applied
- Existing accounting engine in `packages/accounting-engine` is reused; no replacement engine will be created.
- No destructive migration, seed reset, production connection, or direct edit of posted financial documents.
- Existing currency (`EGP`) and VAT defaults remain unchanged.
- Module-by-module findings and the implementation log are recorded in `archive/FINANCIAL_DEVELOPMENT_REPORT.md` and `archive/FINANCIAL_MODULES_STATUS.md`.
