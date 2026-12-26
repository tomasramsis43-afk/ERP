# Manufacturing + distribution — design

**Intent.** The company both manufactures and distributes. One continuous cycle: raw materials -> production -> finished goods -> representative vehicles -> sale. There is no "business type" switch and nothing existing is removed.

**Decided with the owner (interactive mockup approved 2026-12-26)**
- New "التصنيع" section: product recipe (BOM), production order, cost, reports.
- An order cannot start while a material is short.
- Actual unit cost = (materials + labour + overhead) / good quantity, so waste is carried by the good units.
- Every step posts its own journal entry.
- Finished goods use the existing warehouses, vehicle transfers, representatives and sales invoices.

**Approach.** A new API module that moves stock only through `StockService` and posts only through `JournalPostingService`. Rejected: reusing goods issues/receipts (no link between inputs, cost and output); a separate stock ledger (breaks valuation).

**Rules**
| Step | Status | Stock | Journal |
|---|---|---|---|
| Create | DRAFT | – | – |
| Issue materials | IN_PROGRESS | PRODUCTION_OUT at average cost | Dr 181 WIP / Cr 13 Inventory |
| Labour / overhead (repeatable) | IN_PROGRESS | – | Dr 181 WIP / Cr 631 or 632 absorbed |
| Receive | COMPLETED | PRODUCTION_IN at actual unit cost | Dr 13 Inventory / Cr 181 WIP |
| Cancel (with reason) | CANCELLED | equal and opposite movements | equal and opposite entries |

- Accounts 631/632 are credit-balance expense accounts: payroll and utilities are still booked where they are today, and the absorbed share moves to stock.
- Required quantity = recipe quantity / recipe output x planned x (1 + waste %); a line marked "whole pieces" rounds up.
- Recipe lines are copied to the order, so editing a recipe never changes an existing order.
- Vehicle warehouses cannot be a materials source or a production destination: vehicles are loaded by the existing transfer.
- Cancelling a completed order fails when its goods already left the warehouse.

**Builder's calls.** `Product.itemType` (trade goods by default) is a label and filter; it does not restrict selling. A recipe is per base unit. Receiving more than planned is allowed after confirmation.

**Out of scope now.** Machines, maintenance, quality control, line scheduling, by-products, mobile screens.
