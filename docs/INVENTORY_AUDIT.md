# Inventory audit (static only)

Reviewed `modules/inventory/stock.service.ts` and its 11 call sites (re-checked finding A after merging main 35156d1). Nothing executed.

PASS (by reading)
- Single writer of `StockBalance`/`StockMovement`; guarded `UPDATE ... quantity >= qty` prevents negative stock unless the actor holds `inventory:override_negative` with a recorded reason (added on main).
- Idempotency key prevents a movement twice; average cost updated under a `Product` row lock.
- Lock order is consistent: every caller of `apply` calls `lockBalances` first (balances sorted, then product).
- FEFO layer consumption is best-effort for legacy stock.

RESOLVED (finding A)
- Purchase cancellation previously let stock valuation and the INVENTORY ledger account diverge. Now the cancelled receipt
  leaves at its original cost (`removalCost`) and the average is recomputed without it (`averageCostAfterRemoval`, unit-tested
  in `packages/accounting-engine`). The e2e test 'cancelling a purchase takes its cost out of the average, so stock value
  keeps equal to the ledger' (`apps/api/test/sales-purchases.e2e.spec.ts`) checks value == ledger movement.

NOT REVIEWED: stock counts, transfers, closing differences, batch/expiry, valuation report SQL.
