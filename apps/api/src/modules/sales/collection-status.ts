import { Decimal, dec } from '@erp/accounting-engine';

export type CollectionStatus = 'PAID' | 'PARTIAL' | 'UNPAID';

export interface CollectionInput {
  /** Invoice total, VAT included. */
  total: string;
  /** Cash collected when the invoice was posted (SalesInvoice.paidAmount). */
  paidAtPosting: string;
  /** Receivable the invoice created in the customer ledger (its customer-tagged debit). */
  receivable: string;
  /** Part of that receivable still open after FIFO settlement across the customer's ledger. */
  openReceivable: string;
}

export interface CollectionResult {
  status: CollectionStatus;
  total: string;
  collected: string;
  remaining: string;
}

/**
 * Read-only collection status of one sales invoice. Nothing is stored: the status is derived from the
 * upfront cash and from how much of the invoice's receivable FIFO settlement has already covered.
 */
export function invoiceCollection(input: CollectionInput): CollectionResult {
  const total = dec(input.total);
  const receivable = dec(input.receivable);
  // Clamp so a stale or inconsistent input can never report more settled than was receivable.
  const open = Decimal.max(Decimal.min(dec(input.openReceivable), receivable), 0);
  const settled = receivable.minus(open);
  let collected = dec(input.paidAtPosting).plus(settled);
  // Overpayment is reported as unapplied credit on the customer, never as extra collection on the invoice.
  if (collected.gt(total)) collected = total;
  const remaining = total.minus(collected);
  const status: CollectionStatus = remaining.lte(0) ? 'PAID' : collected.gt(0) ? 'PARTIAL' : 'UNPAID';
  return {
    status,
    total: total.toFixed(2),
    collected: collected.toFixed(2),
    remaining: remaining.toFixed(2),
  };
}
