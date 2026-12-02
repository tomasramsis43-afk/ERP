import { Injectable } from '@nestjs/common';
import { Decimal, dec, roundMoney } from '@erp/accounting-engine';
import { PrismaService } from '../../database/prisma.service';
import { toDate } from '../accounting/dto/journal.dto';
import { AgingReportService } from './aging-report.service';
import { KpiQueryDto } from './dto/period-report-query.dto';
import { PeriodReportsService, ReportScope } from './period-reports.service';
import { StatementsService } from './statements.service';

/**
 * One-screen indicators for a range: sales and profit (posted invoices), purchases (posted
 * purchase documents), expenses (income statement, i.e. the GL) and debts (aging as of the end
 * date). Nothing is recalculated here: each figure comes from the service that owns the rule.
 */
@Injectable()
export class KpisService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly periods: PeriodReportsService,
    private readonly statements: StatementsService,
    private readonly aging: AgingReportService,
  ) {}

  async summary(q: KpiQueryDto, scope?: ReportScope) {
    const from = toDate(q.from);
    const to = toDate(q.to);
    const [sales, purchaseRows, income, receivables, payables] = await Promise.all([
      this.periods.salesTrend({ from: q.from, to: q.to, group: 'year' }, scope),
      this.prisma.purchaseInvoice.groupBy({
        by: ['kind'],
        where: { status: 'POSTED', invoiceDate: { gte: from, lte: to }, ...(scope?.branchId ? { warehouse: { branchId: scope.branchId } } : {}) },
        _sum: { vatTotal: true, total: true },
        _count: { _all: true },
      }),
      this.statements.incomeStatement(q.from, q.to),
      this.aging.report('CUSTOMER', q.to),
      this.aging.report('SUPPLIER', q.to),
    ]);

    let purchasesTotal: Decimal = new Decimal(0);
    let purchasesVat: Decimal = new Decimal(0);
    let purchaseDocs = 0;
    for (const r of purchaseRows) {
      const sign = r.kind === 'RETURN' ? -1 : 1;
      purchasesTotal = purchasesTotal.plus(dec(String(r._sum.total ?? 0)).times(sign));
      purchasesVat = purchasesVat.plus(dec(String(r._sum.vatTotal ?? 0)).times(sign));
      if (sign > 0) purchaseDocs += r._count._all;
    }

    return {
      from: q.from, to: q.to,
      sales: { invoices: sales.summary.invoices, netSales: sales.summary.netSales, grossProfit: sales.summary.profit, marginPct: sales.summary.marginPct },
      purchases: { documents: purchaseDocs, net: roundMoney(purchasesTotal.minus(purchasesVat)).toFixed(2), vat: roundMoney(purchasesVat).toFixed(2), total: roundMoney(purchasesTotal).toFixed(2) },
      expenses: { operating: income.totalOperatingExpenses },
      profit: { gross: income.grossProfit, net: income.netProfit },
      debts: { receivables: receivables.totals.total, payables: payables.totals.total, asOf: q.to },
    };
  }
}
