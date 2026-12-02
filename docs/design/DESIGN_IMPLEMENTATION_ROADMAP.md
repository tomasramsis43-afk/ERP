# Mizan ERP — Design Implementation Roadmap

> Phase 0 deliverable.
> Branch: `feat/mizan-design-system` · Base: `5db4498`
> Direction decision: **keep FTC2 Blue** (`#2F6BFF` / `#6D5EFC` / navy sidebar) and elevate it to a premium enterprise system.

---

## Guiding principles

1. **Nothing fake.** No mock financial numbers, no decorative dead controls, no invented routes.
2. **Backend stays authoritative.** Frontend hiding is a convenience, never a security control.
3. **Additive, not destructive.** New components are additive; existing exports keep their names and props.
4. **Verify every stage.** `tsc --noEmit` + `next build` after each code stage; tests where they exist.
5. **RTL first.** Logical CSS properties, no manual mirroring.
6. **One source of truth.** Tokens live in CSS variables; components consume tokens; pages consume components.

---

## Stage map

| Stage | Scope | Deliverables | Verification |
|---|---|---|---|
| **0** | Discovery | `REPOSITORY_DESIGN_AUDIT.md`, `CURRENT_COMPONENT_INVENTORY.md`, this roadmap, `EXECUTION_PROGRESS.md` | Docs reviewed against code |
| **1** | Skills & governance | 20 `SKILL.md`, `AGENTS.md`, skill index, `DESIGN_GOVERNANCE.md`, `DESIGN_REVIEW_CHECKLIST.md` | Frontmatter valid, index links resolve |
| **2** | Brand identity | `BRAND_GUIDE.md`, `COLOR_SYSTEM.md`, `TYPOGRAPHY.md`, `ICONOGRAPHY_AND_LOGO.md`; token layer in CSS | Tokens applied, light+dark verified |
| **3** | Design system | New primitives + CSS: inputs, select/multi-select, date/range, number/currency, radio, switch, tabs, breadcrumbs, tooltip, menus, drawer, skeleton, progress, timeline, feed, upload, filter bar, charts | `tsc` + build pass; component playground page |
| **4** | App shell | Premium sidebar (brand, org/branch context, search, grouped nav, active indicator, collapse, mobile drawer), topbar (breadcrumbs, search, quick actions, notifications, theme, user) | Build; visual review light/dark; keyboard nav |
| **5** | Executive dashboard | KPI grid, revenue trend, sales vs expenses, branch performance, reps, recent activity, alerts, pending approvals, date range — **only real endpoints** | Build; empty/unavailable states verified |
| **6** | Modules | Sales, purchases, inventory, accounting, treasury, HR, roles, representatives — upgrade layouts using shared components, preserve logic | Build; flows smoke-tested |
| **7** | Advanced tables | Sorting, filter bar, column visibility, selection + bulk actions, sticky header, responsive cards, export where implemented | Build; large dataset check |
| **8** | RTL / i18n | Logical properties audit, icon direction, dropdown alignment, formatting audit | Visual RTL/LTR review |
| **9** | Motion | Tokenized transitions, reduced-motion support | `prefers-reduced-motion` check |
| **10** | Responsive | Breakpoint test at 1920/1440/1280/1024/768/390 | Screenshots per breakpoint |
| **11** | Accessibility | Focus trap, aria, labels, contrast, tab order, skip link | Manual keyboard + audit |
| **12** | QA | typecheck, lint, tests, build, route smoke, RTL, a11y | CI-equivalent locally |
| **13** | Review | `DESIGN_QUALITY_REPORT.md` | Report complete |

---

## Phase 3 component build order

1. **Tokens layer** — split semantic tokens; add motion/elevation/focus tokens.
2. **Accessibility core** — `Modal` focus trap + aria + restore; `Field` label wiring.
3. **Form primitives** — `Input` invalid state, `SearchInput`, `NumberInput`, `CurrencyInput`, `DateInput`, `DateRange`, `Select` (native + searchable), `MultiSelect`, `Radio`, `Switch`, `Checkbox` upgrade.
4. **Navigation** — `Breadcrumbs`, `Tabs` (keyboard), `DropdownMenu`, `ContextMenu`.
5. **Feedback** — `Tooltip`, `Drawer`, `ConfirmDialog` (via existing `useConfirm`), `Alert` upgrade, `Toast` (existing), `Skeleton`, `Progress`, `EmptyState` CTA, `ErrorState`.
6. **Data** — `DataTable` upgrade (sort/select/columns), `FilterBar`, `AdvancedFilter`, `Pagination` upgrade, `ChartCard` + `BarChart` + `LineChart` + `Legend`, `Timeline`, `ActivityFeed`, `FileUpload`.

Each new component must:
- accept `className` and spread rest props,
- render in RTL and LTR,
- work in light and dark,
- be keyboard operable,
- expose `aria-*` where relevant,
- have disabled/loading/error states where applicable.

---

## Phase 4 shell plan (incremental, behavior-preserving)

1. Keep `NAV` data and permission filtering exactly.
2. Restructure markup into: brand block → org/branch context → nav search → grouped nav → footer (user + collapse).
3. Add `aria-current="page"` on active links, `aria-expanded` on groups.
4. Topbar: breadcrumbs from route, global search trigger, quick-create menu, notifications, theme, language, user menu.
5. Mobile: reuse a shared `Drawer`; keep overlay + escape close + route-change close.
6. Verify no link target changes.

---

## Phase 5 dashboard plan

- Use `useApi`/`usePaged` against existing endpoints only.
- For each card: `loading` → `skeleton`; `error` → `ErrorState` with retry; empty → `EmptyState`.
- Date range state persisted in URL via `useUrlParam` where a filter exists today.
- Any metric without an endpoint gets an explicit "غير متوفر" state, documented in the quality report.

---

## Out of scope / documented gaps

- Creating brand-new backend endpoints.
- Replacing the accounting engine.
- Deployment (requires explicit approval).
- Copper theme (documented as optional alternative only).

---

## Definition of done (per stage)

- [ ] Code compiles (`tsc --noEmit`).
- [ ] Production build passes.
- [ ] No existing route broken.
- [ ] No permission check removed.
- [ ] No API contract changed.
- [ ] Docs updated.
- [ ] `EXECUTION_PROGRESS.md` updated.
