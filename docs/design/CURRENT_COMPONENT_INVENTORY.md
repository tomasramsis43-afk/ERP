# Mizan ERP — Current Component Inventory

> Phase 0 deliverable. Describes **what exists today** (not aspirations), so the design system can extend rather than duplicate.
> Source of truth: `apps/web/components/*`, `apps/web/app/globals.css`.

---

## 1. How components are organized

| Layer | Location | Notes |
|---|---|---|
| Primitives | `components/ui.tsx` | 25 exports: buttons, forms, table, modal, cards, badges, alerts, pagination… |
| Shell | `components/AppShell.tsx` | Sidebar, topbar, quick search, quick-create, user menu |
| Icons | `components/Icon.tsx` | Inline SVG registry, `<Icon name size />` |
| Providers | `components/Providers.tsx` | Language, direction, theme, toasts, confirm dialogs |
| Feature pages | `components/ResourcePage.tsx`, `InvoicePage.tsx`, `OrdersPage.tsx`, `PartyPage.tsx`, `HrTabs.tsx`, `HrExtras.tsx`, `ProductPicker.tsx`, `VisitsTab.tsx`, `PrintTemplates.tsx` | Large, page-specific compositions |
| Tokens / CSS | `app/globals.css` | Single stylesheet, semantic classes + utilities |
| Fonts | `app/fonts.css` | Self-hosted Cairo etc. |

**No third-party UI kit.** All components are owned by the repo. This is an advantage for a premium, consistent identity — and a responsibility to avoid drift.

---

## 2. Primitive inventory (`ui.tsx`)

| # | Component | Props | States / behavior | Gaps |
|---|---|---|---|---|
| 1 | `Button` | `variant: primary \| ghost \| soft \| danger \| danger-ghost`, `size: sm \| lg`, `icon`, `loading`, `block` | loading spinner, disabled | no `asChild`/link variant; primary is gradient |
| 2 | `IconButton` | `icon`, `title`, `danger` | hover/active | fixed size; no size prop |
| 3 | `Card` | `children`, `className`, `style` | — | no elevation/variant prop |
| 4 | `CardHead` | `title`, `sub`, `children` (actions) | — | title always renders the gradient bar via CSS |
| 5 | `PageHeader` | `title`, `sub`, `children` (actions) | — | no breadcrumbs slot |
| 6 | `Field` | `label`, `required`, `hint`, `error`, `className` (default `col-4`), `children` | error XOR hint | no `htmlFor` wiring; label not linked to control id |
| 7 | `Input` | native input props, forwarded ref | focus ring, disabled | no error/invalid styling prop |
| 8 | `Select` | native select props, forwarded ref | native option colors | no searchable/clearable |
| 9 | `Textarea` | native textarea props | auto min-height | — |
| 10 | `Check` | `checked`, `onChange`, `label`, `disabled` | controlled only | no indeterminate; no radio |
| 11 | `Modal` | `open`, `onClose`, `title`, `subtitle`, `children`, `footer`, `size: lg \| xl` | Escape closes, body scroll lock, backdrop click | **no focus trap, no `aria-labelledby`, no focus restore, no initial focus** |
| 12 | `DataTable<T>` | `columns`, `rows`, `rowKey`, `onRowClick`, `loading`, `empty`, `footer`, `compact` | loading row, empty row, clickable rows, sticky header (CSS) | no sorting, filtering, selection, bulk actions, column visibility, resize, export |
| 13 | `EmptyState` | `title`, `sub` | icon + text | no action/CTA slot |
| 14 | `Loading` | `label` | spinner + text | no skeletons |
| 15 | `Pagination` | `page`, `pageSize`, `total`, `onPage`, `onPageSize` | prev/next, page size select | no first/last, no page jump, no RTL-aware arrows check |
| 16 | `Money` | `value`, `className`, `bold` | LTR mono, negative red, em dash | currency from formatter |
| 17 | `Qty` | `value` | LTR mono | — |
| 18 | `DateText` | `value`, `time` | LTR mono | no relative time, no timezone label |
| 19 | `Badge` | `tone: ok \| warn \| danger \| info \| primary \| muted` | dot + label | no icon-only, no removable |
| 20 | `StatCard` | `label`, `value`, `hint`, `icon`, `tone`, `delta` | delta arrow + color inversion | no sparkline, no loading skeleton |
| 21 | `Tabs<T>` | `tabs[{id,label,badge}]`, `value`, `onChange` | `role=tablist`, `aria-selected` | no keyboard arrow navigation, no panels |
| 22 | `DetailGrid` | `items[{label,value}]` | responsive grid | — |
| 23 | `SummaryStrip` | `items[{label,value}]` | segmented strip | — |
| 24 | `Alert` | `tone: error \| ok \| info \| warn` | icon + message | no dismiss, no title/actions |
| 25 | `ErrorNote` | `error` | wraps `Alert` | — |

### Providers utilities (not in `ui.tsx`)

- `useApp()` — `lang`, `dir`, `tr(ar,en)`, `toggleLang`, `theme`, `setTheme`, `cycleTheme`.
- `useToast()` — toast API (types `ok \| error \| info`), rendered by `Providers`.
- `useConfirm()` — promise-based confirmation (rendered modal).
- `useT()` — shorthand `tr`.

> These are real and should be reused instead of `window.confirm`/ad-hoc toasts.

---

## 3. Shell & feature components

| Component | Size | Responsibility | Redesign risk |
|---|---|---|---|
| `AppShell` | ~25.6 KB | NAV groups, permission filtering, active state, sidebar collapse, mobile drawer, topbar, quick create, global search, user menu | High — central navigation; change in small steps |
| `Icon` | ~8.5 KB | SVG registry | Low — extend names, don't rename |
| `Providers` | ~6.2 KB | lang/dir/theme/toast/confirm | High — used everywhere |
| `PwaRegister` | ~1.8 KB | SW registration + offline banner | Low |
| `ResourcePage` | ~15.5 KB | Generic CRUD list page (filters, table, modal form) | High — reused by many modules |
| `InvoicePage` | ~46.3 KB | Sales/purchase invoice create/edit, lines, totals, tax | Very high — financial logic |
| `OrdersPage` | ~21.6 KB | Quotes/orders workflow | High |
| `PartyPage` | ~16.9 KB | Customers/suppliers profile + tabs | Medium |
| `HrTabs` | ~32.4 KB | HR sub-navigation | Medium |
| `HrExtras` | ~43.4 KB | HR-specific screens/modals | Medium |
| `ProductPicker` | ~8.6 KB | Product search/select with price/stock | High — POS/invoice use |
| `VisitsTab` | ~2.6 KB | Route visits | Low |
| `PrintTemplates` | ~16.7 KB | Thermal/A4 HTML documents | Very high — legal/print output; do not restyle without testing |

---

## 4. CSS component classes (current)

| Area | Classes |
|---|---|
| Layout | `.app`, `.sidebar`, `.main-wrap`, `.topbar`, `.content`, `.page-head`, `.form-grid`, `.row`, `.col-1…12` |
| Navigation | `.side-brand`, `.brand-mark`, `.brand-text`, `.brand-sub`, `.nav-group`, `.nav-group-title`, `.nav-item`, `.nav-badge`, `.side-foot`, `.user-chip`, `.avatar` |
| Buttons | `.btn`, `.btn.ghost`, `.btn.soft`, `.btn.danger`, `.btn.danger-ghost`, `.btn.sm`, `.btn.lg`, `.btn.block`, `.icon-btn`, `.mini-btn`, `.link` |
| Cards | `.card`, `.card-head`, `.card-title`, `.card-sub`, `.card-body`, `.card-actions`, `.panel` (legacy), `.summary-strip`, `.summary-cell` |
| KPI | `.kpi-grid`, `.kpi`, `.kpi-icon`, `.kpi-label`, `.kpi-value`, `.kpi-hint` |
| Forms | `.field`, `.label`, `.input`, `.select`, `.textarea`, `.check`, `.hint`, `.err-text`, `.req`, `.form-section`, `.callout` |
| Tables | `.toolbar`, `.table-wrap`, `.table`, `.num`, `.actions`, `.row-actions`, `.pager` |
| Feedback | `.badge`, `.dot`, `.alert`, `.toast-stack`, `.toast`, `.spinner`, `.loading-box`, `.empty` |
| Overlays | `.modal-backdrop`, `.modal`, `.modal-head`, `.modal-body`, `.modal-foot`, `.tabs`, `.tab`, `.segmented` |
| Data display | `.detail-grid`, `.detail-item`, `.detail-label`, `.detail-value`, `.tree`, `.chart-bars`, `.legend` |
| Auth | `.login-page`, `.login-art`, `.login-form-wrap`, `.login-card`, `.login-feat` |
| Utilities | `.mono`, `.muted`, `.pos`, `.neg`, `.nowrap`, `.flex`, `.between`, `.wrap`, `.gap-*`, `.mt-*`, `.mb-*`, `.text-sm`, `.text-lg`, `.fw-600` |

---

## 5. Mapping to the required 40-component system

Legend: ✅ exists and usable · 🟡 partial / needs upgrade · ❌ missing

| # | Required | Status | Notes |
|---|---|---|---|
| 1 | Buttons | ✅ | Add loading/link/icon-only consistency |
| 2 | Icon buttons | ✅ | Add sizes + tooltip |
| 3 | Inputs | 🟡 | Needs invalid/disabled/loading and label association |
| 4 | Search inputs | ❌ | Repeated ad-hoc `<input>` in toolbars |
| 5 | Selects | 🟡 | Native only; needs searchable/clearable for large lists |
| 6 | Multi-selects | ❌ | — |
| 7 | Date pickers | ❌ | Native `type=date` used ad hoc |
| 8 | Date ranges | ❌ | — |
| 9 | Number inputs | 🟡 | Native number used ad hoc |
| 10 | Currency inputs | ❌ | Money formatting exists, input does not |
| 11 | Textareas | ✅ | — |
| 12 | Checkboxes | ✅ | `Check` |
| 13 | Radio buttons | ❌ | — |
| 14 | Switches | ❌ | — |
| 15 | Tabs | 🟡 | Needs keyboard arrows + panels |
| 16 | Breadcrumbs | 🟡 | Plain text in topbar, not a component |
| 17 | Badges | ✅ | — |
| 18 | Status indicators | ✅ | `Badge` + `.dot` |
| 19 | Tooltips | ❌ | `title` attributes only |
| 20 | Dropdown menus | 🟡 | Quick-create menu is bespoke |
| 21 | Context menus | ❌ | — |
| 22 | Dialogs | 🟡 | Needs focus trap/aria |
| 23 | Confirmation dialogs | ✅ | `useConfirm()` exists |
| 24 | Drawers | ❌ | Mobile sidebar is a drawer, not reusable |
| 25 | Toasts | ✅ | `useToast()` |
| 26 | Alerts | ✅ | — |
| 27 | Cards | ✅ | — |
| 28 | KPI cards | ✅ | Add skeleton/sparkline options |
| 29 | Data tables | 🟡 | Core table exists; advanced features missing |
| 30 | Pagination | ✅ | Add jump/first/last |
| 31 | Filters | 🟡 | Ad-hoc toolbar inputs |
| 32 | Advanced filter builder | ❌ | — |
| 33 | Empty states | ✅ | Add CTA |
| 34 | Loading skeletons | 🟡 | CSS classes exist, no components |
| 35 | Error states | ✅ | `Alert` + `ErrorNote` |
| 36 | Progress indicators | 🟡 | Spinner only; no bar |
| 37 | Charts | 🟡 | CSS bars only; no axis/tooltip/legend component |
| 38 | Timelines | ❌ | — |
| 39 | Activity feeds | ❌ | — |
| 40 | File upload | ❌ | — |

---

## 6. Duplication & drift observations

1. Toolbars repeat `<input className="search">` + `<select>` + date filters across pages; extract `SearchInput`, `FilterBar`.
2. Status labels are sometimes raw `.badge` classes, sometimes `Badge` component; standardize.
3. Page headers are a mix of `PageHeader` and hand-written markup.
4. Tables are a mix of `DataTable` and hand-written `<table className="table">`; migrate gradually.
5. Inline styles set colors/sizes that bypass tokens (e.g., chart heights are data-driven and fine, but colors should use tokens).
6. Modal lacks accessibility semantics; this is the highest-priority primitive fix.
7. `Money`/`Qty`/`DateText` correctly centralize formatting — reuse them, never format inline.

---

## 7. Extension strategy (no rewrites)

- **Add**, don't replace: new components in `components/ui/` or `components/ui.tsx` with backward-compatible exports.
- Keep existing export names/props; add optional props only.
- New CSS should be layered after the current tokens, or added as semantic classes that reuse existing tokens.
- Migrate pages one module at a time, verifying typecheck/build after each.
- For financial/print components: visual changes only if verified against print output and API DTOs.

---

## 8. Priority upgrades for Phase 3

1. Modal accessibility (focus trap, aria, restore).
2. `Field` label/control association + invalid states.
3. `DataTable` sorting, selection, bulk actions, column visibility.
4. `SearchInput`, `FilterBar`, `DateRange`, `Select` (searchable), `MultiSelect`.
5. `Switch`, `Radio`, `CurrencyInput`, `NumberInput`.
6. `Tooltip`, `DropdownMenu`, `Drawer`, `ConfirmDialog` (reuse `useConfirm`).
7. `Skeleton`, `Progress`, `Timeline`, `ActivityFeed`, `FileUpload`.
8. Chart primitives (`ChartCard`, `BarChart`, `LineChart`, `Legend`) using tokens.

---

## 9. Design-system layer added (`components/system.tsx`)

Implemented in Phase 3. All are client components, token-based, RTL/LTR and light/dark aware.

| # | Component | Props (summary) | States / behavior |
|---|---|---|---|
| 1 | `SearchInput` | `value`, `onChange`, `placeholder` | clear button, focus ring |
| 2 | `NumberInput` | native input props | mono, LTR, numeric keypad |
| 3 | `CurrencyInput` | `value`, `onChange`, `currency` | format on blur, suffix affix |
| 4 | `DateInput` | native input props | date type, mono |
| 5 | `DateRange` | `from`, `to`, `onChange` | min/max linking |
| 6 | `MultiSelect` | `options`, `value`, `onChange` | popover, outside-click, Escape, ARIA listbox |
| 7 | `Switch` | `checked`, `onChange`, `label` | `role="switch"`, focus ring, disabled |
| 8 | `RadioGroup` | `name`, `value`, `options` | fieldset/legend, native radios |
| 9 | `Tooltip` | `label`, `side` | hover/focus, `title` fallback |
| 10 | `DropdownMenu` | `trigger`, `items` | menu roles, outside-click, Escape |
| 11 | `Drawer` | `open`, `onClose`, `title` | overlay, Escape, scroll lock |
| 12 | `Skeleton` | `width`, `height`, `radius` | shimmer, reduced-motion off |
| 13 | `SkeletonTable` | `rows`, `cols` | layout-matching rows |
| 14 | `Progress` | `value`, `max`, `tone` | `role="progressbar"` |
| 15 | `Timeline` | `items[]` | tone dots, connector line |
| 16 | `ActivityFeed` | `items[]` | alias of Timeline |
| 17 | `ErrorState` | `message`, `onRetry` | alert role + retry |
| 18 | `FileUpload` | `onFiles`, `accept`, `multiple` | drag/drop, keyboard, disabled |
| 19 | `FilterBar` | `children`, `onClear` | shared toolbar |
| 20 | `Breadcrumbs` | `items[]` | `aria-current`, link/none |
| 21 | `ChartCard` | `title`, `sub`, `actions` | card wrapper |
| 22 | `BarChart` | `data[]`, `height`, `format` | `role="img"`, LTR axis |
| 23 | `LineChart` | `data[]`, `height` | SVG line + area, `role="img"` |
| 24 | `Legend` | `items[]` | swatches |

### Upgraded existing primitives

| Component | Upgrade |
|---|---|
| `Modal` | focus trap, initial focus, focus restore, `aria-modal`, `aria-labelledby`, Escape |
| `Field` | auto `htmlFor`/`id`, `aria-describedby`, `aria-invalid`, `role="alert"` errors |
| `EmptyState` | `icon` + `action` slots |
| `Tabs` | arrow-key navigation (RTL-aware), roving tabindex |

### Still pending (do not claim complete)

- `DataTable` sorting, row selection, bulk actions, column visibility, export.
- Advanced filter builder.
- Date picker **calendar** (native date input only).
- Searchable single `Select` (multi-select exists).
- Component unit tests (requires a DOM test setup not currently installed).
