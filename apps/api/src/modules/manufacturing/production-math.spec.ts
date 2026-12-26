import { dec } from '@erp/accounting-engine';
import { requiredQuantity, unitCostOf } from './production-math';

describe('production math', () => {
  it('scales the recipe to the planned quantity and adds the expected waste', () => {
    expect(requiredQuantity({ quantity: dec('1.5'), wholeUnits: false }, dec(1), dec(100), dec(2)).toString()).toBe('153');
    expect(requiredQuantity({ quantity: dec('10'), wholeUnits: false }, dec(4), dec(6), dec(0)).toString()).toBe('15');
  });

  it('rounds countable pieces up, and keeps exact counts exact', () => {
    expect(requiredQuantity({ quantity: dec(12), wholeUnits: true }, dec(1), dec(7), dec(2)).toString()).toBe('86');
    expect(requiredQuantity({ quantity: dec(12), wholeUnits: true }, dec(1), dec(100), dec(2)).toString()).toBe('1224');
  });

  it('charges the waste to the good units', () => {
    expect(unitCostOf(dec('27990'), dec(98)).toString()).toBe('285.6122');
  });
});
