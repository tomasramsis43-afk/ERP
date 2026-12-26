'use client';

import React, { useState } from 'react';
import { useApp } from '@/components/Providers';
import { Badge, Card, DataTable, EmptyState, ErrorNote, Field, Input, Loading, Money, PageHeader, Qty, StatCard } from '@/components/ui';
import { useApi } from '@/lib/hooks';
import { monthStart, queryString, today } from '@/lib/format';
import { MfgProduct } from '@/lib/manufacturing';

interface Row {
  product: MfgProduct | null; orders: number; plannedQty: string; goodQty: string; yieldPercent: string; materialCost: string; labourCost: string; overheadCost: string;
  totalCost: string; plannedUnitCost: string; unitCost: string; varianceUnit: string;
}
interface Report { rows: Row[]; inProgress: { orders: number; value: string } }

export default function ProductionReportPage() {
  const { tr, lang } = useApp();
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(today());
  const { data, error, loading } = useApi<Report>(`manufacturing/report${queryString({ from, to })}`);
  const total = (data?.rows ?? []).reduce((s, r) => s + Number(r.totalCost), 0);
  const orders = (data?.rows ?? []).reduce((s, r) => s + r.orders, 0);

  return (
    <>
      <PageHeader title={tr('تقرير الإنتاج', 'Production report')} sub={tr('التكلفة الفعلية مقابل المخططة ونسبة السليم لكل منتج', 'Actual against planned cost, and yield per product')} />
      <div className="toolbar" style={{ marginBottom: 12 }}>
        <Field label={tr('من', 'From')}><Input type="date" dir="ltr" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label={tr('إلى', 'To')}><Input type="date" dir="ltr" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></Field>
      </div>
      <ErrorNote error={error} />
      {loading && !data ? <Loading /> : data ? (
        <>
          <div className="kpi-grid">
            <StatCard icon="check-circle" label={tr('تكلفة الإنتاج المكتمل', 'Completed production cost')} value={<Money value={total} />} hint={tr(`${orders} أمر في الفترة`, `${orders} orders in the period`)} />
            <StatCard icon="clock" tone="info" label={tr('تحت التشغيل الآن', 'In progress now')} value={<Money value={data.inProgress.value} />} hint={tr(`${data.inProgress.orders} أمر مفتوح`, `${data.inProgress.orders} open orders`)} />
          </div>
          <Card>
            <DataTable<Row>
              rows={data.rows}
              rowKey={(r, i) => r.product?.id ?? String(i)}
              columns={[
                { key: 'p', header: tr('المنتج', 'Product'), render: (r) => <span className="fw-600">{r.product ? (lang === 'ar' ? r.product.nameAr : r.product.nameEn) : '—'}</span> },
                { key: 'o', header: tr('الأوامر', 'Orders'), align: 'end', render: (r) => r.orders },
                { key: 'pl', header: tr('المخطط', 'Planned'), align: 'end', render: (r) => <Qty value={r.plannedQty} /> },
                { key: 'g', header: tr('السليم', 'Good'), align: 'end', render: (r) => <Qty value={r.goodQty} /> },
                { key: 'y', header: tr('نسبة السليم', 'Yield'), align: 'end', render: (r) => <span dir="ltr">{r.yieldPercent}%</span> },
                { key: 'm', header: tr('خامات', 'Materials'), align: 'end', render: (r) => <Money value={r.materialCost} /> },
                { key: 'l', header: tr('عمالة', 'Labour'), align: 'end', render: (r) => <Money value={r.labourCost} /> },
                { key: 'h', header: tr('تشغيل', 'Overhead'), align: 'end', render: (r) => <Money value={r.overheadCost} /> },
                { key: 'pu', header: tr('الوحدة مخطط', 'Planned unit'), align: 'end', render: (r) => <Money value={r.plannedUnitCost} /> },
                { key: 'u', header: tr('الوحدة فعلي', 'Actual unit'), align: 'end', render: (r) => <Money bold value={r.unitCost} /> },
                { key: 'v', header: tr('الفرق', 'Variance'), align: 'end', render: (r) => <Badge tone={Number(r.varianceUnit) > 0 ? 'danger' : 'ok'}><span dir="ltr">{Number(r.varianceUnit) > 0 ? '+' : ''}{r.varianceUnit}</span></Badge> },
              ]}
              empty={<EmptyState title={tr('لا يوجد إنتاج مكتمل في الفترة', 'No completed production in this period')} />}
            />
          </Card>
        </>
      ) : null}
    </>
  );
}
