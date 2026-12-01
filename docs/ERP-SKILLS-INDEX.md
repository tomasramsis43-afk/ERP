# ERP — Skills Index

**Location:** `.opencode/skills/`
**Branch:** `feature/erp-complete-audit-and-repair`
**Date:** 2026-12-01

This project-local OpenCode skills library contains 12 specialized skills. Each skill has a valid `SKILL.md` following official OpenCode skill conventions, with detailed practical instructions, acceptance criteria, testing requirements, and references to related skills. No third-party skills were downloaded.

OpenCode can discover these skills because each lives in its own folder under `.opencode/skills/<name>/SKILL.md`.

---

## Skill list

| # | Skill | Purpose | Key references |
|---|-------|---------|----------------|
| 1 | `erp-architecture` | Complete ERP architecture, module integration, business workflows and system boundaries | All domain skills |
| 2 | `nestjs-backend` | NestJS architecture, services, controllers, DTOs, validation, guards, middleware and API design | `erp-architecture`, `postgres-prisma`, `rbac-security` |
| 3 | `postgres-prisma` | PostgreSQL, Prisma, migrations, indexing, transactions, concurrency and database optimization | `erp-architecture`, `accounting-finance`, `inventory-warehouse`, `treasury-banking` |
| 4 | `accounting-finance` | Chart of accounts, journal entries, general ledger, trial balance, financial statements and period closing | `postgres-prisma`, `treasury-banking`, `inventory-warehouse`, `hr-management` |
| 5 | `treasury-banking` | Cashboxes, bank accounts, receipts, payments, transfers, checks and bank reconciliation | `accounting-finance`, `postgres-prisma`, `inventory-warehouse`, `hr-management` |
| 6 | `inventory-warehouse` | Products, warehouses, stock movements, inventory valuation, stocktaking and adjustments | `postgres-prisma`, `accounting-finance`, `treasury-banking`, `rbac-security` |
| 7 | `rbac-security` | Authentication, users, roles, permissions, authorization and audit trails | `erp-architecture`, `nestjs-backend`, `accounting-finance`, `inventory-warehouse`, `hr-management` |
| 8 | `hr-management` | Employees, departments, contracts, attendance, leave, payroll, deductions and employee records | `accounting-finance`, `treasury-banking`, `postgres-prisma`, `rbac-security`, `egypt-localization` |
| 9 | `frontend-ui` | Professional interfaces, accessibility, responsive layouts, forms, tables, RTL and Arabic UX | `erp-architecture`, `nestjs-backend`, `egypt-localization`, `testing-qa`, `performance-audit` |
| 10 | `testing-qa` | Unit, integration, E2E, regression and automated testing | All domain skills, `performance-audit`, `rbac-security`, `postgres-prisma` |
| 11 | `performance-audit` | Load testing, database performance, concurrency, caching and resource optimization | `postgres-prisma`, `erp-architecture`, `nestjs-backend`, `testing-qa` |
| 12 | `egypt-localization` | Egyptian pound, Arabic, RTL, local date formats, timezone and Egyptian business localization | `accounting-finance`, `hr-management`, `frontend-ui`, `erp-architecture` |

---

## How to use

When working on a task, load the relevant skill(s) with the OpenCode `skill` tool, e.g.:

```
skill id: nestjs-backend
skill id: accounting-finance
skill id: testing-qa
```

Use the skills throughout the mission — not just at creation. Each skill defines acceptance criteria and testing requirements that must be satisfied before the related work is considered complete.

---

## Verification

All 12 `SKILL.md` files exist under `.opencode/skills/` and were created in commit `08b3a8d`. OpenCode can discover them by skill folder name.
