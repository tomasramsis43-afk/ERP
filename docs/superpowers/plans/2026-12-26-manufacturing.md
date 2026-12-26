# Manufacturing Implementation Plan

**Goal:** Production orders from recipe to finished stock, with real cost and journals, feeding the existing distribution flow.
**Architecture:** NestJS module `manufacturing`; migration `0049_manufacturing`; web screens under `/manufacturing`.
**Spec:** `docs/superpowers/specs/2026-12-26-manufacturing-design.md`

## Global Constraints
- No committed migration is edited; no existing route or response changes except the additive `itemType` on products.
- Stock only via `StockService`, journals only via `JournalPostingService`, tenant and branch isolation kept.

## Review Focus
- Two people issue the same order at once -> stock moves once.
- Goods already loaded on a vehicle -> cancelling the order is refused and nothing changes.
- A recipe edited after the order was created -> the order keeps its quantities.
- Another organization's order id -> 404.
- A retry with the same key -> no duplicate cost.

## Tasks
- [x] 1. Schema, migration, accounts, permissions, seed roles
- [x] 2. API: recipes, orders, issue, costs, complete, cancel, report — `test/manufacturing.e2e.spec.ts`
- [x] 3. Products: `itemType` in DTOs, list filter, form
- [x] 4. Web: recipes, orders, report, navigation, movement labels
- [x] 5. Full checks, browser run, status docs
