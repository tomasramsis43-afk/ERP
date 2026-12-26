import { Decimal, dec } from '@erp/accounting-engine';

export interface RecipeLine { quantity: Decimal; wholeUnits: boolean }

/** Material needed for `planned` output units, waste included; countable pieces round up. */
export function requiredQuantity(line: RecipeLine, outputQty: Decimal, planned: Decimal, wastePercent: Decimal): Decimal {
  const raw = line.quantity.times(planned).times(wastePercent.plus(100)).div(outputQty.times(100));
  const qty = raw.toDecimalPlaces(line.wholeUnits ? 0 : 4, Decimal.ROUND_UP);
  return qty;
}

/** Actual cost of one good unit: the good units carry the cost of the wasted ones. */
export function unitCostOf(total: Decimal, goodQty: Decimal): Decimal {
  return total.div(goodQty).toDecimalPlaces(4);
}

