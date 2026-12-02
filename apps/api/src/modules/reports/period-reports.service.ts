import { BadRequestException, Injectable } from '@nestjs/common';
import { Decimal, dec, roundMoney } from '@erp/accounting-engine';
import { PrismaService } from '../../database/prisma.service';
import { toDate } from '../accounting/dto/journal.dto';
import { PaymentsReportQueryDto, PeriodReportQueryDto } from './dto/period-report-query.dto';
import { bucketOf } from './period-buckets';

const MAX_RANGE_DAYS = 3660;

function range(fromStr: string, toStr: string) {
  const from = toDate(fromStr);
  const to = toDate(toStr);
  if (from > to) throw new BadRequestException('from must not be after to');
  if ((to.getTime() - from.getTime()) / 86_400_000 > MAX_RANGE_DAYS) {
    throw new BadRequestException('date range is too large');
  }
  return { from, to };
}

const D0 = () => new Decimal(0);
const money = (v: Decimal) => roundMoney(v).toFixed(2);

@Injectable()
export class PeriodReportsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Sales by day/week/month/year. Returns are netted out; net sales exclude VAT; profit is
   * net sales minus the cost captured on the invoices at posting time (never an estimate).
   * Aggregation runs in the database (one row per day and kind); only buckets are built here.
   */
  async salesTrend(q: PeriodReportQueryDto) {
    const { from, to } = range(q.from, q.to);
    const group = q.group ?? 'day';
    const rows = await this.prisma.salesInvoice.groupBy({
      by: ['invoiceDate', 'kind'],
      where: {
        status: 'POSTED',
        invoiceDate: { gte: from, lte: to },
        ...(q.customerId ? { customerId: q.customerId } : {}),
        ...(q.representativeId ? { representativeId: q.representativeId } : {}),
        ...(q.warehouseId ? { warehouseId: q.warehouseId } : {}),
        ...(q.createdById ? { createdById: q.createdById } : {}),
      },
      _sum: { subtotal: true, discountTotal: true, vatTotal: true, total: true, paidAmount: true, costTotal: true },
      _count: { _all: true },
    });

    const buckets = new Map<string, {
      period: string; invoices: number; returns: number; gross: Decimal; discount: Decimal;
      returnsAmount: Decimal; vat: Decimal; total: Decimal; paid: Decimal; cost: Decimal;
    }>();
    for (const r of rows) {
      const { key } = bucketOf(r.invoiceDate, group);
      const b = buckets.get(key) ?? {
        period: key, invoices: 0, returns: 0, gross: D0(), discount: D0(),
        returnsAmount: D0(), vat: D0(), total: D0(), paid: D0(), cost: D0(),
      };
      const sign = r.kind === 'RETURN' ? -1 : 1;
      const sum = (v: unknown) => dec(String(v ?? 0)).times(sign);
      if (sign > 0) b.invoices += r._count._all;
      else {
        b.returns += r._count._all;
        b.returnsAmount = b.returnsAmount.plus(dec(String(r._sum.total ?? 0)));
      }
      b.gross = b.gross.plus(sum(r._sum.subtotal));
      b.discount = b.discount.plus(sum(r._sum.discountTotal));
      b.vat = b.vat.plus(sum(r._sum.vatTotal));
      b.total = b.total.plus(sum(r._sum.total));
      b.paid = b.paid.plus(sum(r._sum.paidAmount));
      b.cost = b.cost.plus(sum(r._sum.costTotal));
      buckets.set(key, b);
    }

    const out = [...buckets.values()]
      .sort((a, b) => a.period.localeCompare(b.period))
      .map((b) => {
        const net = b.total.minus(b.vat);
        const profit = net.minus(b.cost);
        return {
          period: b.period,
          invoices: b.invoices,
          returns: b.returns,
          gross: money(b.gross),
          discount: money(b.discount),
          returnsAmount: money(b.returnsAmount),
          netSales: money(net),
          vat: money(b.vat),
          total: money(b.total),
          paid: money(b.paid),
          outstanding: money(b.total.minus(b.paid)),
          cost: money(b.cost),
          profit: money(profit),
          marginPct: net.isZero() ? '0.00' : profit.div(net).times(100).toFixed(2),
        };
      });

    const sumOf = (k: 'netSales' | 'vat' | 'total' | 'paid' | 'outstanding' | 'cost' | 'profit' | 'discount' | 'returnsAmount') =>
      money(out.reduce((a, r) => a.plus(r[k]), D0()));
    const net = out.reduce((a, r) => a.plus(r.netSales), D0());
    const profit = out.reduce((a, r) => a.plus(r.profit), D0());
    return {
      from: q.from, to: q.to, group,
      summary: {
        invoices: out.reduce((a, r) => a + r.invoices, 0),
        returns: out.reduce((a, r) => a + r.returns, 0),
        netSales: sumOf('netSales'), vat: sumOf('vat'), total: sumOf('total'), discount: sumOf('discount'),
        returnsAmount: sumOf('returnsAmount'), paid: sumOf('paid'), outstanding: sumOf('outstanding'),
        cost: sumOf('cost'), profit: sumOf('profit'),
        marginPct: net.isZero() ? '0.00' : profit.div(net).times(100).toFixed(2),
      },
      rows: out,
    };
  }

  /** Receipts and payments by period (transfers between own accounts are not payments). */
  async paymentsTrend(q: PaymentsReportQueryDto) {
    const { from, to } = range(q.from, q.to);
    const group = q.group ?? 'day';
    const rows = await this.prisma.voucher.groupBy({
      by: ['voucherDate', 'type'],
      where: {
        status: 'POSTED',
        type: q.type ?? { in: ['RECEIPT', 'PAYMENT'] },
        voucherDate: { gte: from, lte: to },
        ...(q.financialAccountId ? { financialAccountId: q.financialAccountId } : {}),
        ...(q.partyId ? { partyId: q.partyId } : {}),
        ...(q.representativeId ? { representativeId: q.representativeId } : {}),
        ...(q.createdById ? { createdById: q.createdById } : {}),
      },
      _sum: { amount: true },
      _count: { _all: true },
    });
    const buckets = new Map<string, { period: string; receipts: Decimal; payments: Decimal; count: number }>();
    for (const r of rows) {
      const { key } = bucketOf(r.voucherDate, group);
      const b = buckets.get(key) ?? { period: key, receipts: D0(), payments: D0(), count: 0 };
      const amt = dec(String(r._sum.amount ?? 0));
      if (r.type === 'RECEIPT') b.receipts = b.receipts.plus(amt);
      else b.payments = b.payments.plus(amt);
      b.count += r._count._all;
      buckets.set(key, b);
    }
    const out = [...buckets.values()]
      .sort((a, b) => a.period.localeCompare(b.period))
      .map((b) => ({
        period: b.period, count: b.count,
        receipts: money(b.receipts), payments: money(b.payments), net: money(b.receipts.minus(b.payments)),
      }));
    const tot = (k: 'receipts' | 'payments' | 'net') => money(out.reduce((a, r) => a.plus(r[k]), D0()));
    return {
      from: q.from, to: q.to, group,
      summary: { count: out.reduce((a, r) => a + r.count, 0), receipts: tot('receipts'), payments: tot('payments'), net: tot('net') },
      rows: out,
    };
  }
}
