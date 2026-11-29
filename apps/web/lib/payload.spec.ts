import { buildPayload, isEmptyValue } from './payload';

const fields = [
  { name: 'nameAr', required: true },
  { name: 'phone', clearable: true },
  { name: 'routeId', type: 'select', clearable: true },
  { name: 'address' }, // optional but NOT clearable: never nulled
  { name: 'isActive', type: 'checkbox', clearable: true },
  { name: 'allowance', type: 'money' },
];

describe('buildPayload', () => {
  it('create: omits empty values and keeps real ones', () => {
    const p = buildPayload(fields, { nameAr: 'أحمد', phone: '', routeId: '', address: '', isActive: true, allowance: 0 }, 'create');
    expect(p).toEqual({ nameAr: 'أحمد', isActive: true, allowance: 0 });
  });

  it('edit: a cleared clearable field that had a value is sent as null', () => {
    const p = buildPayload(fields, { nameAr: 'أحمد', phone: '', routeId: '' }, 'edit', { phone: '0100', routeId: 'r1' });
    expect(p).toEqual({ nameAr: 'أحمد', phone: null, routeId: null });
  });

  it('edit: a clearable field that was already empty is not sent', () => {
    const p = buildPayload(fields, { nameAr: 'أحمد', phone: '', routeId: '' }, 'edit', { phone: null, routeId: undefined });
    expect(p).toEqual({ nameAr: 'أحمد' });
  });

  it('edit: non-clearable and required fields are never nulled', () => {
    const p = buildPayload(fields, { nameAr: '', address: '' }, 'edit', { nameAr: 'قديم', address: 'قديم' });
    expect(p).toEqual({});
  });

  it('edit: checkbox false and money 0 are real values, not empty', () => {
    const p = buildPayload(fields, { nameAr: 'x', isActive: false, allowance: 0 }, 'edit', { isActive: true, allowance: 500 });
    expect(p).toEqual({ nameAr: 'x', isActive: false, allowance: 0 });
  });

  it('whitespace-only text counts as empty', () => {
    expect(isEmptyValue('   ')).toBe(true);
    expect(isEmptyValue('0')).toBe(false);
    expect(isEmptyValue(0)).toBe(false);
    expect(isEmptyValue(false)).toBe(false);
  });

  it('applies transform before deciding emptiness', () => {
    const f = [{ name: 'code', clearable: true, transform: (v: unknown) => String(v ?? '').trim() }];
    expect(buildPayload(f, { code: '  ' }, 'edit', { code: 'A1' })).toEqual({ code: null });
  });
});
