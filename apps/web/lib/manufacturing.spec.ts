import { recipeUnitCost } from './manufacturing';

describe('recipeUnitCost', () => {
  const base = { outputQty: '1', wastePercent: '2', labourPerUnit: '18', overheadPerUnit: '12', lines: [{ quantity: '1.5', avgCost: '90' }, { quantity: '0.1', avgCost: '320' }] };
  it('adds waste to materials only, then labour and overhead', () => {
    expect(recipeUnitCost(base)).toBeCloseTo(167 * 1.02 + 30, 4);
  });
  it('divides materials by the recipe output and survives an empty output', () => {
    expect(recipeUnitCost({ ...base, outputQty: '2' })).toBeCloseTo((167 * 1.02) / 2 + 30, 4);
    expect(recipeUnitCost({ ...base, outputQty: '' })).toBe(0);
  });
});
