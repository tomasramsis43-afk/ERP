# ERP Accounting Audit

## Fixed
- FiscalPeriod and Setting are now per-organization (were global: one tenant's VAT rate / period close affected all).
- Sales multi-currency: default (product) price is base currency and is not multiplied by exchange rate; only user-entered price and discount are converted to base.
- Discount approval threshold now compared on base-currency amounts.
- Stock balances correctly stamped with owning organization.

## Not changed (by design)
- Accounting engine not rebuilt; journal posting logic preserved.
- Global unique account/product codes retained (documented limitation; per-org refactor deferred).
- Posted financial data never edited directly; migration uses re-attribution, not data edits.
