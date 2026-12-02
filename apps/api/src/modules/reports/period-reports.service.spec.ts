import { renderCsv } from './exporters';
import { PeriodReportsService } from './period-reports.service';

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
const sum = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { toString: () => v }]));

describe('PeriodReportsService.salesTrend', () => {
  it('nets returns, excludes VAT and uses the posted cost for profit', async () => {
    const groupBy = jest.fn().mockResolvedValue([
      { invoiceDate: d('2026-03-02'), kind: 'SALE', _count: { _all: 2 }, _sum: sum({ subtotal: '1100', discountTotal: '100', vatTotal: '140', total: '1140', paidAmount: '1000', costTotal: '600' }) },
      { invoiceDate: d('2026-03-03'), kind: 'RETURN', _count: { _all: 1 }, _sum: sum({ subtotal: '114', discountTotal: '0', vatTotal: '14', total: '114', paidAmount: '114', costTotal: '60' }) },
    ]);
    const svc = new PeriodReportsService({ salesInvoice: { groupBy } } as any);
    const r = await svc.salesTrend({ from: '2026-03-01', to: '2026-03-31', group: 'month' });
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]).toMatchObject({ period: '2026-03-01', invoices: 2, returns: 1, vat: '126.00', total: '1026.00', netSales: '900.00', cost: '540.00', profit: '360.00', paid: '886.00', outstanding: '140.00', marginPct: '40.00' });
    expect(groupBy.mock.calls[0][0].where.status).toBe('POSTED');
  });

  it('passes filters to the query and rejects bad ranges', async () => {
    const groupBy = jest.fn().mockResolvedValue([]);
    const svc = new PeriodReportsService({ salesInvoice: { groupBy } } as any);
    await svc.salesTrend({ from: '2026-01-01', to: '2026-01-31', customerId: 'c1', representativeId: 'r1' });
    expect(groupBy.mock.calls[0][0].where).toMatchObject({ customerId: 'c1', representativeId: 'r1' });
    await expect(svc.salesTrend({ from: '2026-02-01', to: '2026-01-01' })).rejects.toThrow('from must not be after to');
    await expect(svc.salesTrend({ from: '1990-01-01', to: '2026-01-01' })).rejects.toThrow('too large');
  });
});

describe('PeriodReportsService.paymentsTrend', () => {
  it('splits receipts and payments per bucket', async () => {
    const groupBy = jest.fn().mockResolvedValue([
      { voucherDate: d('2026-03-02'), type: 'RECEIPT', _count: { _all: 3 }, _sum: sum({ amount: '500' }) },
      { voucherDate: d('2026-03-04'), type: 'PAYMENT', _count: { _all: 1 }, _sum: sum({ amount: '120.50' }) },
    ]);
    const svc = new PeriodReportsService({ voucher: { groupBy } } as any);
    const r = await svc.paymentsTrend({ from: '2026-03-01', to: '2026-03-31', group: 'week' });
    expect(r.rows).toEqual([{ period: '2026-03-02', count: 4, receipts: '500.00', payments: '120.50', net: '379.50' }]);
    expect(r.summary).toMatchObject({ receipts: '500.00', payments: '120.50', net: '379.50', count: 4 });
  });
});

describe('PeriodReportsService.salesByDimension', () => {
  it('resolves names in one lookup and groups missing ids under null', async () => {
    const prisma = {
      salesInvoice: { groupBy: jest.fn().mockResolvedValue([
        { customerId: 'c1', kind: 'SALE', _count: { _all: 1 }, _sum: sum({ vatTotal: '10', total: '110', paidAmount: '110', costTotal: '60' }) },
        { customerId: null, kind: 'SALE', _count: { _all: 1 }, _sum: sum({ vatTotal: '0', total: '50', paidAmount: '50', costTotal: '20' }) },
      ]) },
      customer: { findMany: jest.fn().mockResolvedValue([{ id: 'c1', code: 'C1', nameAr: 'عميل', nameEn: 'Client' }]) },
    } as any;
    const r = await new PeriodReportsService(prisma).salesByDimension({ from: '2026-03-01', to: '2026-03-31', dimension: 'customer' });
    expect(prisma.customer.findMany).toHaveBeenCalledTimes(1);
    expect(r.rows.map((x) => [x.id, x.netSales, x.profit])).toEqual([['c1', '100.00', '40.00'], [null, '50.00', '30.00']]);
  });
});

describe('renderCsv', () => {
  it('adds a BOM, quotes special characters and neutralises formulas in text cells only', () => {
    const out = renderCsv({
      title: 'T', columns: [{ header: 'Name', key: 'n', width: 10 }, { header: 'Amt', key: 'a', width: 10, numeric: true }],
      rows: [{ n: '=HYPERLINK("x")', a: '-5.00' }, { n: 'a,b', a: '1.00' }],
    }).toString('utf8');
    expect(out.charCodeAt(0)).toBe(0xfeff);
    expect(out).toContain("\"'=HYPERLINK(\"\"x\"\")\",-5.00");
    expect(out).toContain('"a,b",1.00');
  });
});

describe('PeriodReportsService.comparison', () => {
  it('compares against the previous range with deltas and a null pct for a zero base', async () => {
    const groupBy = jest.fn()
      .mockResolvedValueOnce([{ invoiceDate: d('2026-03-02'), kind: 'SALE', _count: { _all: 2 }, _sum: sum({ subtotal: '0', discountTotal: '0', vatTotal: '0', total: '300', paidAmount: '300', costTotal: '200' }) }])
      .mockResolvedValueOnce([{ invoiceDate: d('2026-02-02'), kind: 'SALE', _count: { _all: 1 }, _sum: sum({ subtotal: '0', discountTotal: '0', vatTotal: '0', total: '200', paidAmount: '100', costTotal: '200' }) }]);
    const r = await new PeriodReportsService({ salesInvoice: { groupBy } } as any).comparison({ from: '2026-03-01', to: '2026-03-31', compare: 'previous' });
    expect(r.previous).toEqual({ from: '2026-01-29', to: '2026-02-28' });
    expect(groupBy.mock.calls[1][0].where.invoiceDate.gte.toISOString().slice(0, 10)).toBe('2026-01-29');
    const m = Object.fromEntries(r.metrics.map((x) => [x.key, x]));
    expect(m.netSales).toMatchObject({ current: '300.00', previous: '200.00', change: '100.00', changePct: '50.00' });
    expect(m.profit).toMatchObject({ current: '100.00', previous: '0.00', changePct: null });
  });
});

describe('report scoping', () => {
  const user = (over: Record<string, unknown> = {}) => ({ id: 'u1', email: 'a@b', roles: ['ACCOUNTANT'], permissions: ['reports:view'], branchId: 'b1', organizationId: 'o1', ...over }) as any;

  it('branch users are limited to their branch, admins to nothing', async () => {
    const svc = new PeriodReportsService({} as any);
    await expect(svc.scopeFor(user())).resolves.toEqual({ branchId: 'b1' });
    await expect(svc.scopeFor(user({ roles: ['SYSTEM_ADMIN'] }))).resolves.toEqual({ branchId: null });
  });

  it('representatives are limited to themselves', async () => {
    const prisma = { representative: { findUnique: jest.fn().mockResolvedValue({ id: 'r1', routeId: null, vehicle: null }) } } as any;
    await expect(new PeriodReportsService(prisma).scopeFor(user({ roles: ['REPRESENTATIVE'] }))).resolves.toEqual({ branchId: 'b1', repId: 'r1' });
  });

  it('salesTrend forces the representative and branch filters, ignoring a spoofed representativeId', async () => {
    const groupBy = jest.fn().mockResolvedValue([]);
    const svc = new PeriodReportsService({ salesInvoice: { groupBy } } as any);
    await svc.salesTrend({ from: '2026-01-01', to: '2026-01-31', representativeId: 'someone-else' }, { branchId: 'b1', repId: 'r1' });
    expect(groupBy.mock.calls[0][0].where).toMatchObject({ representativeId: 'r1', warehouse: { branchId: 'b1' } });
  });

  it('salesByDimension and paymentsTrend apply the scope too', async () => {
    const sg = jest.fn().mockResolvedValue([]);
    const vg = jest.fn().mockResolvedValue([]);
    const svc = new PeriodReportsService({ salesInvoice: { groupBy: sg }, voucher: { groupBy: vg } } as any);
    await svc.salesByDimension({ from: '2026-01-01', to: '2026-01-31', dimension: 'customer' }, { branchId: 'b1', repId: 'r1' });
    expect(sg.mock.calls[0][0].where).toMatchObject({ representativeId: 'r1', warehouse: { branchId: 'b1' } });
    await svc.paymentsTrend({ from: '2026-01-01', to: '2026-01-31', representativeId: 'x' }, { branchId: 'b1', repId: 'r1' });
    expect(vg.mock.calls[0][0].where).toMatchObject({ representativeId: 'r1', branchId: 'b1' });
  });

  it('no scope means no extra filters', async () => {
    const groupBy = jest.fn().mockResolvedValue([]);
    await new PeriodReportsService({ salesInvoice: { groupBy } } as any).salesTrend({ from: '2026-01-01', to: '2026-01-31' });
    expect(groupBy.mock.calls[0][0].where.warehouse).toBeUndefined();
    expect(groupBy.mock.calls[0][0].where.representativeId).toBeUndefined();
  });
});
