# Mizan ERP — Repository & Design Audit

> **Status:** Phase 0 deliverable.
> **Branch:** `feat/mizan-design-system`
> **Baseline commit:** `5db4498` (FTC2 blue theme applied on `main`)
> **Audit date:** 2026-12-02
> **Method:** direct inspection of the cloned repository, `package.json` files, route tree, components, API modules, Prisma schema, CI workflows, and a real `typecheck` + `next build` run. README claims were verified against code.

---

## 0. Executive summary (Arabic)

- المشروع Monorepo حقيقي: واجهة **Next.js 16 + React 19**، باك إند **NestJS 11 + Prisma/Postgres**، تطبيق موبايل **Expo/React Native**، وتطبيق سطح مكتب **Electron** يحمّل واجهة الويب.
- الواجهة مبنية بـ **CSS خام** (ملف `globals.css` واحد) وبدون Tailwind أو مكتبة مكوّنات جاهزة، ومكوّنات React مخصّصة في `components/ui.tsx` وباقي الملفات.
- المصادقة تعتمد **JWT في كوكيز httpOnly** عبر بروكسي same-origin داخلي (`/api/proxy/[...path]`) + `middleware.ts`، والصلاحيات تُفحص بـ `can(me, permission)` وتُخفى عناصر التنقل غير المصرّح بها.
- يوجد **86 موديل Prisma**، **43 migration**، **30+ API module**، **55 صفحة**، **85 اختبار API/e2e**، و6 GitHub workflows.
- الثيم الحالي هو **FTC2 Blue** (أزرق `#2F6BFF` + بنفسجي `#6D5EFC` + شريط كحلي)، وهو الأساس المعتمد للعمل القادم بحسب قرار المستخدم.
- أكبر فجوة تصميمية: لا توجد مكتبة مكوّنات موحّدة كاملة (Multi-select، Date range، Switch، Tooltip، Dropdown/Context menu، Drawer، Skeleton، Timeline، Activity feed، File upload، Filter builder…) ولا طبقة tokens منفصلة، ولا مهارات تصميم من الـ20 المطلوبة.
- لا يجوز كسر: عقود الـAPI، الكوكيز/البروكسي، الصلاحيات، القيود المحاسبية، طباعة الفواتير، الـPWA/offline، ومزامنة الموبايل.

---

## 1. Stack matrix (verified from code)

| Layer | Technology | Version | Evidence |
|---|---|---|---|
| Web | Next.js (App Router) | `^16.4.6` | `apps/web/package.json` |
| Web | React / React DOM | `^19.3.1` | `apps/web/package.json` |
| Web | TypeScript | `^5.6.3` | `apps/web/package.json` |
| Web build | Turbopack production build, `output: 'standalone'` | — | `apps/web/next.config.mjs`, build output |
| API | NestJS | `^11.2.12` | `apps/api/package.json` |
| API | Prisma Client | `^5.22.0` | `apps/api/package.json` |
| API | PostgreSQL | 16 (CI service) | `.github/workflows/ci.yml` |
| API | Redis client | `ioredis ^5.4.2` | `apps/api/package.json` |
| API | Auth | `@nestjs/jwt`, `passport-jwt`, `bcryptjs` | `apps/api/src/modules/auth/*` |
| API | Docs | `@nestjs/swagger` | `apps/api/package.json` |
| API | Files | `exceljs`, `pdfkit`, `arabic-persian-reshaper`, `bidi-js` | `apps/api/package.json` |
| Mobile | Expo / React Native | see `apps/mobile/package.json` | mobile app |
| Desktop | Electron + electron-updater | see `desktop/package.json` | `desktop/main.js` |
| Monorepo | npm workspaces (`apps/*`, `packages/*`) | Node ≥20 | root `package.json` |

**No UI dependencies:** no Tailwind, no shadcn, no MUI, no Radix, no chart library, no icon package. Icons are an inline SVG set. Charts are hand-built CSS bars. This is important: every new component must be authored and owned by this repository.

---

## 2. Routing architecture

- **App Router**, `apps/web/app`.
- Root layout: `app/layout.tsx` — `<html lang="ar" dir="rtl">`, imports `fonts.css` + `globals.css`, `Providers`, `PwaRegister`.
- Authenticated shell: `app/(app)/layout.tsx` — wraps `AppShell` in `Suspense`.
- Public routes: `/login`, `/reset-password`.
- **55 `page.tsx` routes**, including:
  - Overview: `/dashboard`, `/portal`, `/reports`, `/ai`, `/branches`, `/ecommerce`, `/commission-rules`, `/catalog`.
  - Sales: `/sales`, `/sales/orders`, `/pos`, `/customers`.
  - Purchases: `/purchases`, `/purchases/orders`, `/suppliers`.
  - Inventory: `/inventory`, `/inventory/batches`, `/inventory/counts`, `/products`, `/warehouses`, `/routes`, `/vehicles`.
  - Accounting: `/accounting/accounts`, `/accounting/assets`, `/accounting/budgets`, `/accounting/journal`, `/accounting/ledger`, `/accounting/opening-balances`, `/accounting/recurring`, `/accounting/year-end`.
  - Treasury: `/treasury`.
  - Representatives: `/representatives`, `/representatives/monitor`.
  - HR: `/hr` + 22 sub-routes (employees, attendance, leaves, payroll, advances, documents, reviews, promotions, end-of-service, fingerprint, shifts, vacancies, applicants…).
  - Administration: `/admin`.
- **Internal Next API routes (4):**
  - `app/api/auth/login/route.ts`
  - `app/api/auth/logout/route.ts`
  - `app/api/auth/reset-password/route.ts`
  - `app/api/proxy/[...path]/route.ts` (the only path to the backend; keeps cookies server-side)
- `middleware.ts` guards authenticated segments.
- No route groups per module; the shell is a single `AppShell` with a large `NAV`/`TITLES` configuration.

**Rule for the redesign:** do not invent routes. The roadmap may mark missing modules as "documented gap", never as fake pages.

---

## 3. Current shell

`components/AppShell.tsx` (~25.6 KB):

- `NAV: NavGroup[]` — grouped navigation with `href`, Arabic/English label, icon, optional `perm`, `exact`.
- Filters groups by `can(me, perm)` (fail-closed before `me` loads).
- Active-route detection follows prefix rules.
- Sidebar: brand, collapse, groups with chevrons, links, user chip.
- Header/topbar: title, breadcrumb, global search (`Ctrl/⌘+K`), quick-create menu, language, theme, logout.
- `QuickSearch` modal: debounced search across customers/suppliers/products/employees, permission-aware.
- Mobile: overlay + drawer; `useEffect` closes drawer on route change.

The current shell already has the right functional skeleton; the redesign should upgrade hierarchy, spacing, and visual grouping rather than rewrite behavior.

---

## 4. Styling system

- One global stylesheet: `apps/web/app/globals.css` (~766 lines after the FTC2 theme).
- Local fonts: `apps/web/app/fonts.css` + `public/fonts/ftc2/*.woff2` (Cairo, IBM Plex Sans Arabic, IBM Plex Mono, JetBrains Mono, Tajawal).
- Design tokens are CSS custom properties on `:root` and `:root[data-theme='dark']`; system dark mode supported via `prefers-color-scheme`.
- Theme switching: `Providers.tsx` sets `data-theme="light|dark"` on `<html>` or removes it for `system`.
- Components use semantic classes: `.btn`, `.card`, `.kpi`, `.table`, `.badge`, `.modal`, `.tabs`, `.input`, `.field`, `.toast`, `.alert`, `.pager`, `.summary-strip`, `.detail-grid`, `.tree`, `.chart-bars`, `.login-page`…
- Utility classes: `.mono`, `.muted`, `.pos/.neg`, `.flex/.between/.gap-*`, `.col-1..12`, etc.
- No CSS Modules, no styled-components, no CSS-in-JS except occasional inline styles on pages.

**Technical constraints:**
- `color-mix()` and `backdrop-filter` are used; modern Chromium/Safari/Firefox required (the desktop app is Electron, the web target is evergreen).
- `<select>` option colors must stay literal hex (variables do not resolve inside native option popups).
- RTL is global (`dir="rtl"`); use logical properties (`inset-inline-*`, `margin-inline-*`), not manual flipping.

---

## 5. Component inventory (summary)

Full detail: `docs/design/CURRENT_COMPONENT_INVENTORY.md`.

Shared primitives in `components/ui.tsx`:

`Button`, `IconButton`, `Card`, `CardHead`, `PageHeader`, `Field`, `Input`, `Select`, `Textarea`, `Check`, `Modal`, `DataTable`, `EmptyState`, `Loading`, `Pagination`, `Money`, `Qty`, `DateText`, `Badge`, `StatCard`, `Tabs`, `DetailGrid`, `SummaryStrip`, `Alert`, `ErrorNote`.

Feature-level components:

`AppShell`, `Icon` (inline SVG set), `Providers`, `PwaRegister`, `ResourcePage` (generic CRUD list), `InvoicePage`, `OrdersPage`, `PartyPage`, `HrTabs`, `HrExtras`, `ProductPicker`, `VisitsTab`, `PrintTemplates`.

**Missing from the required 40-component system:** multi-select, date picker, date range, number/currency inputs, radio group, switch, tooltip, dropdown menu, context menu, confirmation dialog, drawer, skeleton (only CSS class exists), timeline, activity feed, file upload, advanced filter builder, progress indicator (only spinner), dedicated search input, chart primitives beyond CSS bars.

---

## 6. Authentication & authorization

- API: `apps/api/src/modules/auth/` — `auth.controller.ts`, `auth.service.ts`, `jwt.strategy.ts`, `auth.dto.ts`, `auth.service.spec.ts`.
- JWT access/refresh tokens; refresh tokens persisted (`RefreshToken` model); login lockout (`LoginAttempt`).
- Web: login/logout/reset via internal route handlers; all other calls go through `/api/proxy/...` so httpOnly cookies never reach client JS.
- `api.ts` redirects to `/login` on 401.
- `useMe()` + `can(me, code)` drive UI visibility; the backend remains authoritative.
- `middleware.ts` + `(app)` layout gate authenticated pages.
- RBAC models: `Role`, `Permission`, `UserRole`, `RolePermission`, `AuditLog`.
- Tenant/branch scoping exists (`Branch`, `Organization`, tenant isolation e2e tests, `TENANT_CROSS_ACCESS`).

**Never** trade security for UI: hiding a button is not authorization. Keep all permission checks and API contracts.

---

## 7. Data & API integration

- `lib/api.ts`: `api<T>()`, `get/post/patch/put/del`, `download()`, `ApiError`, `uuid()`. All requests are same-origin proxied and `cache: 'no-store'`.
- `lib/hooks.ts`: `useApi`, `usePaged`, `useArray`, `useOptions`, `useMe`, `can`, `useUrlParam`, `useDebounced`, `useForm`.
- Pagination shape `Paged<T>` used by tables.
- `lib/format.ts`: money/date/qty formatting (with Jest specs).
- `lib/offlineQueue.ts`, `lib/session.ts`, `lib/refresh-dedup.ts`, `lib/visits.ts`.
- Mobile has its own `src/core/*` sync/offline engine and `src/api/client.ts`.

**Rule:** no mock financial data in production screens. When an endpoint is missing, render an explicit unavailable/empty state.

---

## 8. Icons, fonts, charts

| Asset | Implementation |
|---|---|
| Icons | Custom inline SVG map in `components/Icon.tsx` (~8.5 KB), used as `<Icon name="…" />` |
| Fonts | Cairo (primary), IBM Plex Sans Arabic, IBM Plex Mono, JetBrains Mono, Tajawal — self-hosted `woff2` |
| Charts | No library. `components/ui.tsx` + pages render CSS bar charts (`.chart-bars`) and simple div bars |
| Logo | Text brand mark (chart icon in a square); no dedicated SVG logo file in web |
| Print | `PrintTemplates.tsx` builds standalone HTML documents (thermal + A4) |

---

## 9. Tests & CI

- **API:** 85 `*.spec.ts` (unit + e2e) under `apps/api/src` and `apps/api/test`, covering accounting, inventory, batches, treasury, HR, RBAC, IDOR, tenant isolation, negative stock, valuation, year-end, reports, routes, sync, performance.
- **Web:** 3 Jest specs (`lib/format.spec.ts`, `lib/refresh-dedup.spec.ts`, `lib/visits.spec.ts`). No component/UI tests yet.
- **CI:** `.github/workflows/ci.yml` runs Postgres 16, `npm ci`, shared package builds, Prisma generate/migrate/seed + schema diff, typecheck, lint, `scripts/audit-web-api.mjs`, full tests, and a real-server smoke test (health, security headers, login, integrations/metrics).
- Other workflows: `build-apps.yml`, `desktop-build.yml`, `mobile-build.yml`, `mobile-expo-setup.yml`, `mobile-update.yml`.

**Baseline verification performed during this audit:**

- `npm run typecheck --workspace @erp/web` → pass.
- `npm run build --workspace @erp/web` → pass (55 routes, Turbopack, `output: standalone`).
- Live login page rendered from the production build and verified in light/dark.

---

## 10. Existing skills vs. required library

Existing `.opencode/skills/` (12): `accounting-finance`, `egypt-localization`, `erp-architecture`, `frontend-ui`, `hr-management`, `inventory-warehouse`, `nestjs-backend`, `performance-audit`, `postgres-prisma`, `rbac-security`, `testing-qa`, `treasury-banking`.

Gaps:
- None of the 20 requested design skills exist.
- `frontend-ui/SKILL.md` is **stale**: it claims Next.js 14.2.18 / React 18.3.1 and `themeColor #0f766e`, while the repo is Next 16.4.6 / React 19.3.1 / FTC2 blue. It must not be treated as authoritative until corrected.
- No `AGENTS.md`, no central skill index, no design governance, no design review checklist.

---

## 11. Functionality that must be preserved

1. Authentication: login/logout/reset, httpOnly cookies, proxy, 401 redirect, lockout.
2. RBAC: `can()` visibility, backend authorization, tenant/branch isolation.
3. API contracts and DTO field names (checked by `scripts/audit-web-api.mjs`).
4. Accounting posting/reversal rules and all `@erp/accounting-engine` behavior.
5. Inventory valuation, batches, stock counts, transfers, goods receipts/issues.
6. Treasury vouchers, cheques, reconciliation, cashbox closing.
7. Sales/purchases invoices, orders, returns, discounts/tax rules.
8. HR module routes and payroll/attendance flows.
9. PWA: service worker, offline page, `PwaRegister`, cache versioning.
10. Mobile field app + offline sync.
11. Print templates (thermal/A4) and export downloads.
12. All existing 55 routes and their page-level behavior.
13. RTL Arabic and English switching.
14. CI checks (typecheck, lint, tests, schema diff, smoke test).

---

## 12. Risks & open issues

| Risk | Impact | Mitigation |
|---|---|---|
| Service worker cache-first | Users may see stale UI | Cache version bumps on every visual release (already `v2`) |
| Large `globals.css` single file | Hard to scale component system | Introduce token file + component layer without breaking cascade |
| Inline styles on pages | Visual drift | Move repeated patterns into shared components gradually |
| Outdated skill docs | Agents implement wrong versions | Phase 1 rewrites/extends skills; mark `frontend-ui` stale |
| Next config warning (`experimental.outputFileTracingRoot`) | Noise only | Move key to top-level in a separate housekeeping change |
| No web component tests | Regressions in UI | Add Vitest/Jest + Testing Library for new primitives |
| Money/date formatting differences | Trust in financial UI | Reuse `lib/format.ts`, never hand-format in components |
| Arabic encoding in some docs/scripts | Mojibake | Keep UTF-8; verify with `read` tool, not terminal output |

---

## 13. Design direction decision (recorded)

Per user decision on 2026-12-02:

- Keep the **FTC2 Blue** identity (`#2F6BFF` / `#6D5EFC` / navy sidebar) as the canonical Mizan theme.
- Elevate it to a premium enterprise system via typography, hierarchy, density, component completeness, RTL polish, accessibility, and motion — **without** switching to the copper/ivory direction.
- The copper/charcoal/ivory palette remains documented as an optional future theme, not the default.

---

## 14. Phase 0 conclusion

The repository is a real, working, security-conscious ERP with a strong backend and a functional but visually under-systematized frontend. The correct strategy is **incremental systematization**: tokens → primitives → shell → dashboard → modules → tables → QA, preserving every contract and permission, on a feature branch, with verification after each stage.

**Next stage:** Phase 1 — the 20-skill design library, `AGENTS.md`, skill index, governance, and review checklist.
