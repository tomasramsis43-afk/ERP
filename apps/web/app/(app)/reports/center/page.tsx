'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/Providers';
import { Button, Card, CardHead, Column, DataTable, EmptyState, ErrorNote, Field, Input, Loading, Money, PageHeader, Select, SummaryStrip } from '@/components/ui';
import { useApi } from '@/lib/hooks';
import { del, download, post } from '@/lib/api';
import { queryString } from '@/lib/format';

type Group = 'day' | 'week' | 'month' | 'year';
type Kind = 'sales-trend' | 'payments-trend' | 'rep' | 'creator' | 'customer';
type Preset = 'today' | 'yesterday' | 'week' | 'month' | 'prevMonth' | 'year' | 'prevYear' | 'custom';

interface SalesRow { period: string; invoices: number; returns: number; gross: string; discount: string; returnsAmount: string; netSales: string; vat: string; total: string; paid: string; outstanding: string; cost: string; profit: string; marginPct: string }
interface SalesTrend { summary: Record<string, string | number>; rows: SalesRow[] }
interface PayRow { period: string; count: number; receipts: string; payments: string; net: string }
interface PayTrend { summary: Record<string, string | number>; rows: PayRow[] }
interface DimRow { id: string | null; code: string; nameAr: string | null; nameEn: string | null; invoices: number; returns: number; netSales: string; vat: string; total: string; paid: string; outstanding: string; cost: string; profit: string; marginPct: string }
interface Kpis { sales: { invoices: number; netSales: string; grossProfit: string; marginPct: string }; purchases: { documents: number; net: string; vat: string; total: string }; expenses: { operating: string }; profit: { gross: string; net: string }; debts: { receivables: string; payables: string; asOf: string } }
interface CmpMetric { key: string; current: string; previous: string; change: string; changePct: string | null }
interface Cmp { compare: string; current: { from: string; to: string }; previous: { from: string; to: string }; metrics: CmpMetric[] }
interface Saved { id: string; name: string; kind: string; params: { preset?: Preset; group?: Group; compare?: 'previous' | 'lastYear'; from?: string; to?: string }; isShared: boolean; mine: boolean }
interface Dim { summary: Record<string, string | number>; rows: DimRow[] }

const iso = (d: Date) => d.toISOString().slice(0, 10);
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));

function presetRange(p: Preset): { from: string; to: string } | null {
  const n = new Date();
  const y = n.getUTCFullYear(), m = n.getUTCMonth(), d = n.getUTCDate();
  const dow = (n.getUTCDay() + 6) % 7;
  switch (p) {
    case 'today': return { from: iso(utc(y, m, d)), to: iso(utc(y, m, d)) };
    case 'yesterday': return { from: iso(utc(y, m, d - 1)), to: iso(utc(y, m, d - 1)) };
    case 'week': return { from: iso(utc(y, m, d - dow)), to: iso(utc(y, m, d)) };
    case 'month': return { from: iso(utc(y, m, 1)), to: iso(utc(y, m, d)) };
    case 'prevMonth': return { from: iso(utc(y, m - 1, 1)), to: iso(utc(y, m, 0)) };
    case 'year': return { from: iso(utc(y, 0, 1)), to: iso(utc(y, m, d)) };
    case 'prevYear': return { from: iso(utc(y - 1, 0, 1)), to: iso(utc(y - 1, 11, 31)) };
    default: return null;
  }
}

interface Entry { kind: Kind; group?: Group; ar: string; en: string }
interface Section { id: string; ar: string; en: string; color: string; entries: Entry[] }

const SECTIONS: Section[] = [
  { id: 'sales', ar: 'تقارير المبيعات', en: 'Sales reports', color: '#2F6BFF', entries: [
    { kind: 'sales-trend', group: 'day', ar: 'المبيعات اليومية', en: 'Daily sales' },
    { kind: 'sales-trend', group: 'week', ar: 'المبيعات الأسبوعية', en: 'Weekly sales' },
    { kind: 'sales-trend', group: 'month', ar: 'المبيعات الشهرية', en: 'Monthly sales' },
    { kind: 'sales-trend', group: 'year', ar: 'المبيعات السنوية', en: 'Annual sales' },
    { kind: 'customer', ar: 'المبيعات حسب العميل', en: 'Sales by customer' },
    { kind: 'rep', ar: 'المبيعات حسب المندوب', en: 'Sales by representative' },
    { kind: 'creator', ar: 'المبيعات حسب منشئ الفاتورة', en: 'Sales by invoice creator' },
  ] },
  { id: 'payments', ar: 'تقارير المدفوعات', en: 'Payment reports', color: '#16A34A', entries: [
    { kind: 'payments-trend', group: 'day', ar: 'المدفوعات اليومية', en: 'Daily payments' },
    { kind: 'payments-trend', group: 'week', ar: 'المدفوعات الأسبوعية', en: 'Weekly payments' },
    { kind: 'payments-trend', group: 'month', ar: 'المدفوعات الشهرية', en: 'Monthly payments' },
    { kind: 'payments-trend', group: 'year', ar: 'المدفوعات السنوية', en: 'Annual payments' },
  ] },
  { id: 'profit', ar: 'تقارير الأرباح', en: 'Profit reports', color: '#D97706', entries: [
    { kind: 'sales-trend', group: 'day', ar: 'الأرباح اليومية', en: 'Daily profit' },
    { kind: 'sales-trend', group: 'week', ar: 'الأرباح الأسبوعية', en: 'Weekly profit' },
    { kind: 'sales-trend', group: 'month', ar: 'الأرباح الشهرية', en: 'Monthly profit' },
    { kind: 'sales-trend', group: 'year', ar: 'الأرباح السنوية', en: 'Annual profit' },
  ] },
];

const num = (v: unknown) => Number(v ?? 0) || 0;

export default function ReportsCenterPage() {
  const { tr, lang } = useApp();
  const [active, setActive] = useState<Entry | null>(null);
  const [preset, setPreset] = useState<Preset>('month');
  const initial = presetRange('month')!;
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [group, setGroup] = useState<Group>('day');
  const [search, setSearch] = useState('');
  const [compare, setCompare] = useState<'' | 'previous' | 'lastYear'>('');
  const [saveName, setSaveName] = useState('');
  const [saveShared, setSaveShared] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  function pick(p: Preset) {
    setPreset(p);
    const r = presetRange(p);
    if (r) { setFrom(r.from); setTo(r.to); }
  }
  function open(e: Entry) {
    setActive(e);
    if (e.group) setGroup(e.group);
    setSearch('');
  }

  const path = useMemo(() => {
    if (!active || !from || !to || from > to) return null;
    if (active.kind === 'sales-trend') return `reports/sales-trend${queryString({ from, to, group })}`;
    if (active.kind === 'payments-trend') return `reports/payments-trend${queryString({ from, to, group })}`;
    const dimension = active.kind === 'rep' ? 'representative' : active.kind;
    return `reports/sales-by-dimension${queryString({ from, to, dimension })}`;
  }, [active, from, to, group]);

  const sales = useApi<SalesTrend>(path && active?.kind === 'sales-trend' ? path : null);
  const pays = useApi<PayTrend>(path && active?.kind === 'payments-trend' ? path : null);
  const dim = useApi<Dim>(path && active && ['rep', 'creator', 'customer'].includes(active.kind) ? path : null);
  const exportName = active ? (active.kind === 'rep' ? 'sales-by-representative' : active.kind === 'creator' ? 'sales-by-creator' : active.kind === 'customer' ? 'sales-by-customer' : active.kind) : '';
  const canExport = !!path && from <= to;
  const exportAs = (format: 'pdf' | 'xlsx' | 'csv') =>
    download(`reports/export/${exportName}${queryString({ format, lang, from, to, group: active?.kind === 'sales-trend' || active?.kind === 'payments-trend' ? group : undefined })}`);
  const kpis = useApi<Kpis>(!active && from <= to ? `reports/kpis${queryString({ from, to })}` : null);
  const cmp = useApi<Cmp>(active?.kind === 'sales-trend' && compare && path ? `reports/period-comparison${queryString({ from, to, compare })}` : null);
  const saved = useApi<Saved[]>('reports/saved');
  const KIND_TO_ENTRY: Record<string, Entry> = {
    'sales-trend': { kind: 'sales-trend', ar: 'المبيعات والأرباح', en: 'Sales and profit' },
    'payments-trend': { kind: 'payments-trend', ar: 'المدفوعات', en: 'Payments' },
    'sales-by-representative': { kind: 'rep', ar: 'المبيعات حسب المندوب', en: 'Sales by representative' },
    'sales-by-creator': { kind: 'creator', ar: 'المبيعات حسب منشئ الفاتورة', en: 'Sales by invoice creator' },
    'sales-by-customer': { kind: 'customer', ar: 'المبيعات حسب العميل', en: 'Sales by customer' },
  };
  function openSaved(r: Saved) {
    const e = KIND_TO_ENTRY[r.kind];
    if (!e) return;
    const pr = r.params;
    setActive(e);
    setSearch('');
    setGroup(pr.group ?? 'day');
    setCompare(pr.compare ?? '');
    if (pr.preset && pr.preset !== 'custom') pick(pr.preset);
    else if (pr.from && pr.to) { setPreset('custom'); setFrom(pr.from); setTo(pr.to); }
  }
  async function saveCurrent() {
    setSaveError(null);
    try {
      await post('reports/saved', {
        name: saveName.trim(),
        kind: exportName,
        isShared: saveShared,
        params: { preset, group: active?.kind === 'sales-trend' || active?.kind === 'payments-trend' ? group : undefined, compare: active?.kind === 'sales-trend' ? compare : undefined, ...(preset === 'custom' ? { from, to } : {}) },
      });
      setSaveName('');
      saved.reload();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : String(err));
    }
  }
  async function removeSaved(id: string) {
    try { await del(`reports/saved/${id}`); saved.reload(); } catch (err) { setSaveError(err instanceof Error ? err.message : String(err)); }
  }

  const state = active?.kind === 'sales-trend' ? sales : active?.kind === 'payments-trend' ? pays : dim;

  const presets: { id: Preset; ar: string; en: string }[] = [
    { id: 'today', ar: 'اليوم', en: 'Today' }, { id: 'yesterday', ar: 'أمس', en: 'Yesterday' },
    { id: 'week', ar: 'هذا الأسبوع', en: 'This week' }, { id: 'month', ar: 'هذا الشهر', en: 'This month' },
    { id: 'prevMonth', ar: 'الشهر السابق', en: 'Previous month' }, { id: 'year', ar: 'هذه السنة', en: 'This year' },
    { id: 'prevYear', ar: 'السنة السابقة', en: 'Previous year' }, { id: 'custom', ar: 'مخصص', en: 'Custom' },
  ];

  const salesCols: Column<SalesRow>[] = [
    { key: 'p', header: tr('الفترة', 'Period'), render: (r) => r.period },
    { key: 'i', header: tr('الفواتير', 'Invoices'), align: 'end', render: (r) => r.invoices },
    { key: 'r', header: tr('المرتجعات', 'Returns'), align: 'end', render: (r) => <Money value={r.returnsAmount} /> },
    { key: 'd', header: tr('الخصم', 'Discount'), align: 'end', render: (r) => <Money value={r.discount} /> },
    { key: 'n', header: tr('صافي المبيعات', 'Net sales'), align: 'end', render: (r) => <Money value={r.netSales} bold /> },
    { key: 'v', header: tr('الضريبة', 'VAT'), align: 'end', render: (r) => <Money value={r.vat} /> },
    { key: 'pd', header: tr('المحصّل', 'Paid'), align: 'end', render: (r) => <Money value={r.paid} /> },
    { key: 'o', header: tr('المتبقي', 'Outstanding'), align: 'end', render: (r) => <Money value={r.outstanding} /> },
    { key: 'c', header: tr('التكلفة', 'Cost'), align: 'end', render: (r) => <Money value={r.cost} /> },
    { key: 'pf', header: tr('الربح', 'Profit'), align: 'end', render: (r) => <Money value={r.profit} bold /> },
    { key: 'm', header: tr('الهامش %', 'Margin %'), align: 'end', render: (r) => `${r.marginPct}%` },
  ];
  const payCols: Column<PayRow>[] = [
    { key: 'p', header: tr('الفترة', 'Period'), render: (r) => r.period },
    { key: 'c', header: tr('عدد السندات', 'Vouchers'), align: 'end', render: (r) => r.count },
    { key: 'r', header: tr('المقبوضات', 'Receipts'), align: 'end', render: (r) => <Money value={r.receipts} /> },
    { key: 'py', header: tr('المدفوعات', 'Payments'), align: 'end', render: (r) => <Money value={r.payments} /> },
    { key: 'n', header: tr('الصافي', 'Net'), align: 'end', render: (r) => <Money value={r.net} bold /> },
  ];
  const dimName = (r: DimRow) => (lang === 'ar' ? r.nameAr : r.nameEn ?? r.nameAr) ?? tr('بدون', 'None');
  const dimCols: Column<DimRow>[] = [
    { key: 'c', header: tr('الكود', 'Code'), render: (r) => r.code || '—' },
    { key: 'n', header: tr('الاسم', 'Name'), render: dimName },
    { key: 'i', header: tr('الفواتير', 'Invoices'), align: 'end', render: (r) => r.invoices },
    { key: 'ns', header: tr('صافي المبيعات', 'Net sales'), align: 'end', render: (r) => <Money value={r.netSales} bold /> },
    { key: 'pd', header: tr('المحصّل', 'Paid'), align: 'end', render: (r) => <Money value={r.paid} /> },
    { key: 'o', header: tr('المتبقي', 'Outstanding'), align: 'end', render: (r) => <Money value={r.outstanding} /> },
    { key: 'pf', header: tr('الربح', 'Profit'), align: 'end', render: (r) => <Money value={r.profit} bold /> },
    { key: 'm', header: tr('الهامش %', 'Margin %'), align: 'end', render: (r) => `${r.marginPct}%` },
  ];

  const dimRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = dim.data?.rows ?? [];
    return q ? rows.filter((r) => `${r.code} ${r.nameAr ?? ''} ${r.nameEn ?? ''}`.toLowerCase().includes(q)) : rows;
  }, [dim.data, search]);

  const metricLabel = (k: string) => ({ invoices: tr('الفواتير', 'Invoices'), netSales: tr('صافي المبيعات', 'Net sales'), discount: tr('الخصم', 'Discount'), returnsAmount: tr('المرتجعات', 'Returns'), vat: tr('الضريبة', 'VAT'), paid: tr('المحصّل', 'Paid'), outstanding: tr('المتبقي', 'Outstanding'), cost: tr('التكلفة', 'Cost'), profit: tr('الربح', 'Profit'), marginPct: tr('الهامش %', 'Margin %') } as Record<string, string>)[k] ?? k;

  const summaryItems = (s: Record<string, string | number> | undefined, keys: [string, string, string][]) =>
    s ? keys.map(([k, ar, en]) => ({ label: tr(ar, en), value: typeof s[k] === 'string' && k !== 'marginPct' ? <Money value={s[k] as string} bold /> : k === 'marginPct' ? `${s[k]}%` : num(s[k]) })) : [];

  return (
    <div>
      <PageHeader title={tr('مركز التقارير', 'Reports Center')} sub={tr('تقارير حية من الفواتير والسندات', 'Live reports from invoices and vouchers')}>
        <Link href="/reports"><Button variant="ghost" icon="trending">{tr('القوائم المالية', 'Financial statements')}</Button></Link>
      </PageHeader>

      {!active ? (
        <>
          <Card>
            <CardHead title={tr('مؤشرات الفترة', 'Period indicators')}>
              <Select value={preset} onChange={(e) => pick(e.target.value as Preset)}>
                {presets.map((p) => <option key={p.id} value={p.id}>{tr(p.ar, p.en)}</option>)}
              </Select>
            </CardHead>
            {preset === 'custom' ? (
              <div className="form-grid">
                <Field label={tr('من', 'From')} className="col-3"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
                <Field label={tr('إلى', 'To')} className="col-3"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
              </div>
            ) : null}
            {from > to ? <ErrorNote error={tr('تاريخ البداية بعد تاريخ النهاية', 'Start date is after end date')} /> : null}
            {kpis.loading ? <Loading /> : null}
            {kpis.error ? <div className="muted">{tr('المؤشرات غير متاحة لحسابك', 'Indicators are not available for your account')}</div> : null}
            {kpis.data ? (
              <SummaryStrip items={[
                { label: tr('صافي المبيعات', 'Net sales'), value: <Money value={kpis.data.sales.netSales} bold /> },
                { label: tr('المشتريات', 'Purchases'), value: <Money value={kpis.data.purchases.net} bold /> },
                { label: tr('إجمالي الربح', 'Gross profit'), value: <Money value={kpis.data.profit.gross} bold /> },
                { label: tr('المصروفات', 'Expenses'), value: <Money value={kpis.data.expenses.operating} bold /> },
                { label: tr('صافي الربح', 'Net profit'), value: <Money value={kpis.data.profit.net} bold /> },
                { label: tr('مديونيات العملاء', 'Receivables'), value: <Money value={kpis.data.debts.receivables} bold /> },
                { label: tr('مستحقات الموردين', 'Payables'), value: <Money value={kpis.data.debts.payables} bold /> },
              ]} />
            ) : null}
          </Card>
          {saved.data && saved.data.length > 0 ? (
            <Card>
              <CardHead title={tr('تقاريري المحفوظة', 'Saved reports')} />
              <ErrorNote error={saveError} />
              <div>
                {saved.data.map((r) => (
                  <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <button type="button" className="btn btn-ghost" onClick={() => openSaved(r)}>
                      {r.name}{r.isShared ? ` · ${tr('مشترك', 'Shared')}` : ''}
                    </button>
                    {r.mine ? <Button variant="ghost" size="sm" onClick={() => removeSaved(r.id)}>{tr('حذف', 'Delete')}</Button> : null}
                  </div>
                ))}
              </div>
            </Card>
          ) : null}
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
          {SECTIONS.map((s) => (
            <Card key={s.id}>
              <CardHead title={<span style={{ borderInlineStart: `4px solid ${s.color}`, paddingInlineStart: 8 }}>{tr(s.ar, s.en)}</span>} />
              <div>
                {s.entries.map((e) => (
                  <button key={`${s.id}-${e.ar}`} type="button" onClick={() => open(e)} className="btn btn-ghost" style={{ display: 'flex', width: '100%', justifyContent: 'space-between' }}>
                    <span>{tr(e.ar, e.en)}</span>
                  </button>
                ))}
              </div>
            </Card>
          ))}
        </div>
        </>
      ) : (
        <>
          <Card>
            <CardHead title={tr(active.ar, active.en)}>
              <Button variant="ghost" icon="download" disabled={!canExport} onClick={() => exportAs('xlsx')}>Excel</Button>
              <Button variant="ghost" icon="download" disabled={!canExport} onClick={() => exportAs('csv')}>CSV</Button>
              <Button variant="ghost" icon="download" disabled={!canExport} onClick={() => exportAs('pdf')}>PDF</Button>
              <Button variant="ghost" onClick={() => setActive(null)}>{tr('رجوع للمركز', 'Back to center')}</Button>
            </CardHead>
            <div className="form-grid">
              <Field label={tr('الفترة', 'Range')} className="col-3">
                <Select value={preset} onChange={(e) => pick(e.target.value as Preset)}>
                  {presets.map((p) => <option key={p.id} value={p.id}>{tr(p.ar, p.en)}</option>)}
                </Select>
              </Field>
              <Field label={tr('من', 'From')} className="col-3"><Input type="date" value={from} onChange={(e) => { setPreset('custom'); setFrom(e.target.value); }} /></Field>
              <Field label={tr('إلى', 'To')} className="col-3"><Input type="date" value={to} onChange={(e) => { setPreset('custom'); setTo(e.target.value); }} /></Field>
              {active.kind === 'sales-trend' || active.kind === 'payments-trend' ? (
                <Field label={tr('التجميع', 'Group by')} className="col-3">
                  <Select value={group} onChange={(e) => setGroup(e.target.value as Group)}>
                    <option value="day">{tr('يومي', 'Daily')}</option>
                    <option value="week">{tr('أسبوعي', 'Weekly')}</option>
                    <option value="month">{tr('شهري', 'Monthly')}</option>
                    <option value="year">{tr('سنوي', 'Annual')}</option>
                  </Select>
                </Field>
              ) : (
                <Field label={tr('بحث', 'Search')} className="col-3"><Input value={search} onChange={(e) => setSearch(e.target.value)} /></Field>
              )}
              {active.kind === 'sales-trend' ? (
                <Field label={tr('مقارنة بـ', 'Compare with')} className="col-3">
                  <Select value={compare} onChange={(e) => setCompare(e.target.value as '' | 'previous' | 'lastYear')}>
                    <option value="">{tr('بدون', 'None')}</option>
                    <option value="previous">{tr('الفترة السابقة', 'Previous period')}</option>
                    <option value="lastYear">{tr('نفس الفترة العام الماضي', 'Same period last year')}</option>
                  </Select>
                </Field>
              ) : null}
            </div>
            <div className="form-grid">
              <Field label={tr('حفظ هذا التقرير باسم', 'Save this report as')} className="col-6"><Input value={saveName} maxLength={100} onChange={(e) => setSaveName(e.target.value)} /></Field>
              <Field label={tr('مشاركة مع المؤسسة', 'Share with organization')} className="col-3">
                <Select value={saveShared ? '1' : '0'} onChange={(e) => setSaveShared(e.target.value === '1')}>
                  <option value="0">{tr('لا', 'No')}</option>
                  <option value="1">{tr('نعم', 'Yes')}</option>
                </Select>
              </Field>
              <Field label=" " className="col-3"><Button variant="ghost" disabled={!saveName.trim()} onClick={saveCurrent}>{tr('حفظ', 'Save')}</Button></Field>
            </div>
            <ErrorNote error={saveError} />
            {from > to ? <ErrorNote error={tr('تاريخ البداية بعد تاريخ النهاية', 'Start date is after end date')} /> : null}
          </Card>

          <ErrorNote error={state.error} />
          {state.loading ? <Loading /> : null}

          {active.kind === 'sales-trend' && sales.data ? (
            <>
              <SummaryStrip items={summaryItems(sales.data.summary, [['invoices', 'الفواتير', 'Invoices'], ['netSales', 'صافي المبيعات', 'Net sales'], ['vat', 'الضريبة', 'VAT'], ['paid', 'المحصّل', 'Paid'], ['outstanding', 'المتبقي', 'Outstanding'], ['profit', 'الربح', 'Profit'], ['marginPct', 'الهامش', 'Margin']])} />
              <Card><DataTable<SalesRow> columns={salesCols} rows={sales.data.rows} rowKey={(r) => r.period} empty={<EmptyState title={tr('لا توجد بيانات في الفترة', 'No data in range')} />} /></Card>
              {compare ? (
                <Card>
                  <CardHead title={tr('مقارنة الفترات', 'Period comparison')} sub={cmp.data ? `${cmp.data.current.from} → ${cmp.data.current.to}  vs  ${cmp.data.previous.from} → ${cmp.data.previous.to}` : undefined} />
                  {cmp.loading ? <Loading /> : null}
                  <ErrorNote error={cmp.error} />
                  {cmp.data ? (
                    <DataTable<CmpMetric>
                      columns={[
                        { key: 'k', header: tr('المؤشر', 'Metric'), render: (r) => metricLabel(r.key) },
                        { key: 'c', header: tr('الحالية', 'Current'), align: 'end', render: (r) => (r.key === 'invoices' ? r.current : r.key === 'marginPct' ? `${r.current}%` : <Money value={r.current} />) },
                        { key: 'p', header: tr('السابقة', 'Previous'), align: 'end', render: (r) => (r.key === 'invoices' ? r.previous : r.key === 'marginPct' ? `${r.previous}%` : <Money value={r.previous} />) },
                        { key: 'd', header: tr('الفرق', 'Change'), align: 'end', render: (r) => (r.key === 'invoices' ? r.change : r.key === 'marginPct' ? `${r.change}` : <Money value={r.change} bold />) },
                        { key: 'x', header: '%', align: 'end', render: (r) => (r.changePct === null ? '—' : `${r.changePct}%`) },
                      ]}
                      rows={cmp.data.metrics}
                      rowKey={(r) => r.key}
                    />
                  ) : null}
                </Card>
              ) : null}
            </>
          ) : null}
          {active.kind === 'payments-trend' && pays.data ? (
            <>
              <SummaryStrip items={summaryItems(pays.data.summary, [['count', 'السندات', 'Vouchers'], ['receipts', 'المقبوضات', 'Receipts'], ['payments', 'المدفوعات', 'Payments'], ['net', 'الصافي', 'Net']])} />
              <Card><DataTable<PayRow> columns={payCols} rows={pays.data.rows} rowKey={(r) => r.period} empty={<EmptyState title={tr('لا توجد بيانات في الفترة', 'No data in range')} />} /></Card>
            </>
          ) : null}
          {dim.data && active && ['rep', 'creator', 'customer'].includes(active.kind) ? (
            <>
              <SummaryStrip items={summaryItems(dim.data.summary, [['rows', 'عدد الصفوف', 'Rows'], ['netSales', 'صافي المبيعات', 'Net sales'], ['paid', 'المحصّل', 'Paid'], ['outstanding', 'المتبقي', 'Outstanding'], ['profit', 'الربح', 'Profit']])} />
              <Card><DataTable<DimRow> columns={dimCols} rows={dimRows} rowKey={(r) => r.id ?? 'none'} empty={<EmptyState title={tr('لا توجد بيانات في الفترة', 'No data in range')} />} /></Card>
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
