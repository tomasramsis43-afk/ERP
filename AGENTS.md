# AGENTS.md — Mizan ERP

This repository is **Mizan ERP** (ميزان لإدارة الأعمال): a production monorepo with a Next.js web app, NestJS API, Expo mobile app, and Electron desktop wrapper.

All agents working in this repository must follow this file and the design governance documents it references.

---

## 1. Product identity

- **Name:** Mizan ERP — ميزان لإدارة الأعمال
- **Visual identity:** FTC2 Blue premium enterprise theme
  - Primary `#2F6BFF`, secondary/accent `#6D5EFC`
  - Navy sidebar, warm off-white canvas, Cairo typeface
  - Full light + dark support, Arabic RTL first
- **Source of truth for visuals:** `apps/web/app/globals.css` tokens + `docs/design/BRAND_GUIDE.md`
- **Source of truth for components:** `apps/web/components/`

Do **not** introduce a second visual identity. Copper/ivory/charcoal is documented as an optional future theme only.

---

## 2. Non-negotiable rules

1. **Never break working functionality.** Preserve auth, RBAC, accounting rules, inventory valuation, treasury, HR flows, PWA, mobile sync, and print output.
2. **Never change API contracts** (`scripts/audit-web-api.mjs` enforces DTO field usage).
3. **Never use mock data** in production screens. Missing endpoints → explicit unavailable/empty state.
4. **Never bypass authorization.** Frontend hiding is not security; the backend remains authoritative.
5. **Never commit secrets** or real credentials.
6. **Never run destructive DB operations** without explicit approval.
7. **Never deploy** without explicit approval.
8. **No decorative dead controls.** Every button either works or shows an explicit unavailable state.
9. **RTL first.** Logical CSS properties only; no manual mirroring.
10. **Verify before claiming done:** typecheck + build for any code change.

---

## 3. Repository layout

```
apps/web        Next.js 16 App Router, React 19, TypeScript
apps/api        NestJS 11, Prisma 5, PostgreSQL
apps/mobile     Expo / React Native field app
desktop         Electron wrapper (loads the web app)
packages/       shared types, accounting engine
docs/           audits, guides, design docs
.opencode/skills  agent skills (operational + design)
```

Key web paths:
- `apps/web/app/(app)/…` — authenticated routes (55 pages)
- `apps/web/app/login`, `reset-password` — public
- `apps/web/app/api/…` — login/logout/reset + same-origin proxy
- `apps/web/components/ui.tsx` — shared primitives
- `apps/web/components/AppShell.tsx` — navigation shell
- `apps/web/lib/api.ts`, `hooks.ts`, `format.ts` — data + formatting
- `apps/web/app/globals.css` — tokens + component CSS
- `apps/web/app/fonts.css` — self-hosted fonts

---

## 4. Design system rules

- **Tokens only.** No raw hex outside `:root` blocks and native `<select>` options.
- **Reuse primitives.** Extend `ui.tsx` components; do not copy-paste UI.
- **States are mandatory:** hover, focus, disabled, loading, empty, error.
- **Accessibility:** native semantics first, visible focus, labels, keyboard support, `prefers-reduced-motion`.
- **Numbers:** use `Money`, `Qty`, `DateText` (or `lib/format.ts`); mono + LTR.
- **Arabic:** start-aligned, logical properties, correct icon direction.

New design components live in `apps/web/components/system.tsx` (or extend `ui.tsx`) and are registered in `docs/design/DESIGN_GOVERNANCE.md`.

---

## 5. Skills

Skills live in `.opencode/skills/<name>/SKILL.md` with YAML frontmatter (`name`, `description`).

- **Index:** `.opencode/skills/README.md`
- **Design authority:** `design-director`
- **System mechanics:** `design-system-engineer`
- **RTL:** `rtl-arabic-expert`
- **Accessibility:** `accessibility-audit`
- **Audit:** `design-consistency-auditor`
- Operational skills (`accounting-finance`, `nestjs-backend`, `rbac-security`, …) remain valid for domain logic.

Load the narrowest skill(s) that match the task. Do not load all skills at once.

---

## 6. Workflow for any change

1. `git status` — check for uncommitted user work; never overwrite it.
2. Create/confirm a branch; do not commit directly to `main` for large work.
3. Read existing files before editing.
4. Make the smallest coherent change.
5. Run `npm run typecheck --workspace @erp/web` and `npm run build --workspace @erp/web`.
6. Update docs (`docs/design/EXECUTION_PROGRESS.md` for design stages).
7. Report what changed, what was verified, and what remains.

---

## 7. Verification commands

```bash
npm run typecheck --workspace @erp/web
npm run build --workspace @erp/web
npm test --workspace @erp/web          # jest specs
npm run typecheck --workspace @erp/api
npm test --workspace @erp/api          # requires DB
```

If a command cannot run (missing DB, network), say so explicitly and explain why.

---

## 8. Documentation

- Design audit: `docs/design/REPOSITORY_DESIGN_AUDIT.md`
- Component inventory: `docs/design/CURRENT_COMPONENT_INVENTORY.md`
- Roadmap: `docs/design/DESIGN_IMPLEMENTATION_ROADMAP.md`
- Progress: `docs/design/EXECUTION_PROGRESS.md`
- Governance: `docs/design/DESIGN_GOVERNANCE.md`
- Review checklist: `docs/design/DESIGN_REVIEW_CHECKLIST.md`
- Brand: `docs/design/BRAND_GUIDE.md`, `COLOR_SYSTEM.md`, `TYPOGRAPHY.md`
- Quality report: `docs/design/DESIGN_QUALITY_REPORT.md`

Keep docs accurate. Never claim unfinished work is complete.
