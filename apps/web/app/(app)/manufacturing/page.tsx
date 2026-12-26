'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useApp, useConfirm, useToast } from '@/components/Providers';
import { Alert, Badge, Button, Card, DataTable, DateText, DetailGrid, EmptyState, ErrorNote, Field, Input, Loading, Modal, Money, PageHeader, Pagination, Qty, Select, SummaryStrip, Tabs } from '@/components/ui';
import { can, useApi, useMe, usePaged } from '@/lib/hooks';
import { post, uuid } from '@/lib/api';
import { formatMoney, formatQty, queryString, today } from '@/lib/format';
import { Bom, MfgWarehouse, OrderFull, OrderRow, OrderStatus, statusLabel, statusTone } from '@/lib/manufacturing';

const STATUSES: OrderStatus[] = ['DRAFT', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];

export default function ProductionOrdersPage() {
  const { tr, lang } = useApp();
  const me = useMe();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const list = usePaged<OrderRow>(`manufacturing/orders${queryString({ page, pageSize: 20, status })}`);
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <>
      <PageHeader title={tr('أوامر الإنتاج', 'Production orders')} sub={tr('من صرف الخامات لحد دخول المنتج التام المخزن بتكلفته الفعلية', 'From issuing materials to receiving finished goods at their actual cost')}>
        <Link href="/manufacturing/boms" className="btn ghost">{tr('التركيبات', 'Recipes')}</Link>
        {can(me, 'manufacturing:create') ? <Button icon="plus" onClick={() => setCreating(true)}>{tr('أمر إنتاج', 'New order')}</Button> : null}
      </PageHeader>
      <div className="toolbar" style={{ marginBottom: 12 }}>
        <Select value={status} aria-label={tr('الحالة', 'Status')} onChange={(e) => { setStatus(e.target.value); setPage(1); }} style={{ width: 'auto', minWidth: 160 }}>
          <option value="">{tr('كل الحالات', 'All statuses')}</option>
          {STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s, tr)}</option>)}
        </Select>
      </div>
      <ErrorNote error={list.error} />
      {list.loading && !list.data ? <Loading /> : (
        <Card>
          <DataTable<OrderRow>
            rows={list.data?.items ?? []}
            rowKey={(r) => r.id}
            onRowClick={(r) => setOpenId(r.id)}
            columns={[
              { key: 'n', header: '#', width: '70px', render: (r) => r.number },
              { key: 'd', header: tr('التاريخ', 'Date'), render: (r) => <DateText value={r.orderDate} /> },
              { key: 'p', header: tr('المنتج', 'Product'), render: (r) => <span className="fw-600">{lang === 'ar' ? r.product.nameAr : r.product.nameEn}</span> },
              { key: 'q', header: tr('المطلوب', 'Planned'), align: 'end', render: (r) => <Qty value={r.plannedQty} /> },
              { key: 'g', header: tr('السليم', 'Good'), align: 'end', render: (r) => (r.goodQty ? <Qty value={r.goodQty} /> : '—') },
              { key: 'u', header: tr('تكلفة الوحدة', 'Unit cost'), align: 'end', render: (r) => (r.unitCost ? <Money bold value={r.unitCost} /> : '—') },
              { key: 's', header: tr('الحالة', 'Status'), align: 'center', render: (r) => <Badge tone={statusTone(r.status)}>{statusLabel(r.status, tr)}</Badge> },
            ]}
            empty={<EmptyState title={tr('لا توجد أوامر إنتاج', 'No production orders')} sub={tr('اعمل تركيبة للمنتج الأول، وبعدها أمر الإنتاج', 'Create the product recipe first, then a production order')} />}
          />
        </Card>
      )}
      {list.data ? <Pagination page={list.data.page} pageSize={list.data.pageSize} total={list.data.total} onPage={setPage} /> : null}
      {creating ? <CreateOrder onClose={() => setCreating(false)} onCreated={(id) => { setCreating(false); list.reload(); setOpenId(id); }} /> : null}
      {openId ? <OrderSheet key={openId} id={openId} onClose={() => { setOpenId(null); list.reload(); }} /> : null}
    </>
  );
}

function CreateOrder({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const { tr, lang } = useApp();
  const boms = usePaged<Bom>('manufacturing/boms?pageSize=100&active=true');
  const warehouses = useApi<(MfgWarehouse & { type: string; isActive: boolean })[]>('warehouses');
  const usable = (warehouses.data ?? []).filter((w) => w.type !== 'VEHICLE' && w.isActive);
  const [form, setForm] = useState({ bomId: '', plannedQty: '', materialWarehouseId: '', outputWarehouseId: '', orderDate: today(), note: '' });
  const [key] = useState(uuid);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const { note, ...rest } = form;
      const o = await post<OrderFull>('manufacturing/orders', { ...rest, idempotencyKey: key, ...(note.trim() ? { note: note.trim() } : {}) });
      onCreated(o.id);
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }
  const warehouseField = (name: 'materialWarehouseId' | 'outputWarehouseId', label: string) => (
    <Field label={label} required className="col-6">
      <Select required value={form[name]} onChange={(e) => setForm({ ...form, [name]: e.target.value, ...(name === 'materialWarehouseId' && !form.outputWarehouseId ? { outputWarehouseId: e.target.value } : {}) })}>
        <option value="">{tr('اختر…', 'Select…')}</option>
        {usable.map((w) => <option key={w.id} value={w.id}>{`${w.code} · ${lang === 'ar' ? w.nameAr : w.nameEn}`}</option>)}
      </Select>
    </Field>
  );

  return (
    <Modal open onClose={onClose} title={tr('أمر إنتاج جديد', 'New production order')} footer={<Button type="submit" form="mo-form" loading={busy}>{tr('إنشاء', 'Create')}</Button>}>
      <form id="mo-form" onSubmit={submit}>
        <ErrorNote error={error ?? boms.error ?? warehouses.error} />
        {boms.data && boms.data.total === 0 ? <Alert tone="warn">{tr('مفيش تركيبات نشطة. ', 'There are no active recipes. ')}<Link href="/manufacturing/boms" className="btn soft sm">{tr('أضف تركيبة', 'Add a recipe')}</Link></Alert> : null}
        <div className="form-grid">
          <Field label={tr('التركيبة', 'Recipe')} required className="col-6">
            <Select required value={form.bomId} onChange={(e) => setForm({ ...form, bomId: e.target.value })}>
              <option value="">{tr('اختر…', 'Select…')}</option>
              {(boms.data?.items ?? []).map((b) => <option key={b.id} value={b.id}>{`${lang === 'ar' ? b.product.nameAr : b.product.nameEn} · ${b.name}`}</option>)}
            </Select>
          </Field>
          <Field label={tr('الكمية المطلوبة', 'Planned quantity')} required className="col-6" hint={tr('بالوحدة الأساسية للمنتج', 'In the product base unit')}>
            <Input required type="number" min="0.0001" step="0.0001" dir="ltr" value={form.plannedQty} onChange={(e) => setForm({ ...form, plannedQty: e.target.value })} />
          </Field>
          {warehouseField('materialWarehouseId', tr('مخزن الخامات', 'Materials warehouse'))}
          {warehouseField('outputWarehouseId', tr('مخزن المنتج التام', 'Finished goods warehouse'))}
          <Field label={tr('التاريخ', 'Date')} required className="col-6"><Input required type="date" dir="ltr" value={form.orderDate} onChange={(e) => setForm({ ...form, orderDate: e.target.value })} /></Field>
          <Field label={tr('ملاحظات', 'Note')} className="col-6"><Input value={form.note} maxLength={500} onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field>
        </div>
      </form>
    </Modal>
  );
}

function OrderSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { tr, lang } = useApp();
  const toast = useToast();
  const confirm = useConfirm();
  const me = useMe();
  const { data, error, loading, reload } = useApi<OrderFull>(`manufacturing/orders/${id}`);
  const [tab, setTab] = useState<'work' | 'journal'>('work');
  const [actual, setActual] = useState<Record<string, string>>({});
  const [date, setDate] = useState(today());
  const [cost, setCost] = useState<{ kind: 'LABOUR' | 'OVERHEAD'; amount: string }>({ kind: 'LABOUR', amount: '' });
  const [costKey, setCostKey] = useState(uuid);
  const [done, setDone] = useState({ goodQty: '', batchNo: '', expiryDate: '' });
  const [reason, setReason] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const name = (x: { nameAr: string; nameEn: string }) => (lang === 'ar' ? x.nameAr : x.nameEn);

  const update = can(me, 'manufacturing:update');
  const draft = data?.status === 'DRAFT';
  const running = data?.status === 'IN_PROGRESS';
  const total = data ? Number(data.materialCost) + Number(data.labourCost) + Number(data.overheadCost) : 0;
  const plannedUnit = data ? Number(data.estimatedCost) / Number(data.plannedQty) : 0;
  const suggested = data ? Number((Number(cost.kind === 'LABOUR' ? data.bom.labourPerUnit : data.bom.overheadPerUnit) * Number(data.plannedQty)).toFixed(2)) : 0;
  const wanted = (l: OrderFull['lines'][number]) => actual[l.productId] ?? l.requiredQty;
  const short = useMemo(() => (draft ? (data?.lines ?? []).filter((l) => Number(actual[l.productId] ?? l.requiredQty) > Number(l.onHand)) : []), [data, draft, actual]);

  async function run(path: string, body: unknown, message: string): Promise<boolean> {
    setBusy(true); setErr(null);
    try { await post(`manufacturing/orders/${id}/${path}`, body); toast.success(message); reload(); return true; }
    catch (e) { setErr((e as Error).message); return false; }
    finally { setBusy(false); }
  }
  const issue = () => run('issue', { date, lines: Object.entries(actual).filter(([, v]) => Number(v) > 0).map(([productId, quantity]) => ({ productId, quantity })) }, tr('تم صرف الخامات', 'Materials issued'));
  async function addCost(e: React.FormEvent) {
    e.preventDefault();
    if (await run('costs', { ...cost, date, idempotencyKey: costKey }, tr('تم تسجيل التكلفة', 'Cost recorded'))) { setCost({ ...cost, amount: '' }); setCostKey(uuid()); }
  }
  async function complete(e: React.FormEvent) {
    e.preventDefault();
    if (!data) return;
    const good = Number(done.goodQty);
    const diff = good - Number(data.plannedQty);
    const noCosts = data.costs.length === 0 ? tr(' تنبيه: مفيش عمالة أو تشغيل متسجلين على الأمر.', ' Note: no labour or overhead is recorded on this order.') : '';
    const over = diff > 0 ? tr(` الكمية أكبر من المطلوب بـ ${formatQty(diff)}.`, ` That is ${formatQty(diff)} more than planned.`) : '';
    const ok = await confirm({
      title: tr('استلام المنتج التام', 'Receive finished goods'),
      message: tr(`هيدخل المخزن ${formatQty(good)} بتكلفة ${formatMoney(total / good)} للوحدة.${over}${noCosts}`, `${formatQty(good)} will enter stock at ${formatMoney(total / good, 'en')} per unit.${over}${noCosts}`),
      confirmLabel: tr('استلام', 'Receive'), danger: diff > 0,
    });
    if (!ok) return;
    await run('complete', { goodQty: done.goodQty, date, ...(done.batchNo.trim() ? { batchNo: done.batchNo.trim() } : {}), ...(done.expiryDate ? { expiryDate: done.expiryDate } : {}) }, tr('دخل المنتج المخزن', 'Goods received'));
  }

  return (
    <Modal open onClose={onClose} size="xl" title={data ? `${tr('أمر إنتاج', 'Production order')} #${data.number} · ${name(data.product)}` : tr('أمر إنتاج', 'Production order')}
      subtitle={data ? `${name(data.materialWarehouse)} ← ${name(data.outputWarehouse)}` : undefined}
      footer={data && data.status !== 'CANCELLED' && can(me, 'manufacturing:cancel') && reason === null
        ? <Button variant="danger-ghost" onClick={() => setReason('')}>{tr('إلغاء الأمر', 'Cancel order')}</Button> : undefined}>
      <ErrorNote error={err ?? error} />
      {loading && !data ? <Loading /> : data ? (
        <>
          {reason !== null && data.status !== 'CANCELLED' ? (
            <form className="toolbar" style={{ marginBottom: 14, alignItems: 'flex-end' }} onSubmit={(e) => { e.preventDefault(); void run('cancel', { reason: reason.trim() }, tr('تم إلغاء الأمر', 'Order cancelled')).then((ok) => ok && setReason(null)); }}>
              <Field label={tr('سبب الإلغاء (المخزون والقيود هتترجع زي ما كانت)', 'Reason (stock and entries are reversed)')} required>
                <Input autoFocus required minLength={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
              </Field>
              <Button type="submit" variant="danger" loading={busy}>{tr('تأكيد الإلغاء', 'Confirm cancellation')}</Button>
              <Button type="button" variant="ghost" onClick={() => setReason(null)}>{tr('رجوع', 'Back')}</Button>
            </form>
          ) : null}
          <SummaryStrip items={[
            { label: tr('الحالة', 'Status'), value: <Badge tone={statusTone(data.status)}>{statusLabel(data.status, tr)}</Badge> },
            { label: tr('المطلوب', 'Planned'), value: <Qty value={data.plannedQty} /> },
            { label: tr('السليم', 'Good'), value: data.goodQty ? <Qty value={data.goodQty} /> : '—' },
            { label: tr('الوحدة مخطط', 'Planned unit'), value: <Money value={plannedUnit} /> },
            { label: tr('الوحدة فعلي', 'Actual unit'), value: data.unitCost ? <Money bold value={data.unitCost} /> : '—' },
          ]} />
          <div className="mt-16">
            <Tabs tabs={[{ id: 'work', label: tr('التنفيذ', 'Work') }, { id: 'journal', label: tr('القيود', 'Journal'), badge: data.journal.length || undefined }]} value={tab} onChange={setTab} />
          </div>
          {tab === 'journal' ? (
            <div className="mt-16">
              <DataTable
                rows={data.journal.flatMap((j) => j.lines.map((l, i) => ({ j, l, i })))}
                rowKey={(r) => `${r.j.id}-${r.i}`}
                columns={[
                  { key: 'n', header: tr('القيد', 'Entry'), render: (r) => (r.i === 0 ? `#${r.j.number}` : '') },
                  { key: 'd', header: tr('التاريخ', 'Date'), render: (r) => (r.i === 0 ? <DateText value={r.j.entryDate} /> : '') },
                  { key: 'a', header: tr('الحساب', 'Account'), render: (r) => `${r.l.account.code} · ${name(r.l.account)}` },
                  { key: 'dr', header: tr('مدين', 'Debit'), align: 'end', render: (r) => (Number(r.l.debit) ? <Money value={r.l.debit} /> : '') },
                  { key: 'cr', header: tr('دائن', 'Credit'), align: 'end', render: (r) => (Number(r.l.credit) ? <Money value={r.l.credit} /> : '') },
                ]}
                empty={<EmptyState title={tr('مفيش قيود لسه', 'No entries yet')} />}
              />
            </div>
          ) : (
            <div className="mt-16">
              {data.status === 'CANCELLED' ? <Alert tone="warn">{tr('سبب الإلغاء: ', 'Cancelled: ')}{data.cancelReason}</Alert> : null}
              {short.length > 0 ? (
                <Alert tone="warn">
                  {tr('الأمر مش هيبدأ قبل توفير: ', 'The order cannot start until these are available: ')}
                  {short.map((l) => `${name(l.product)} (${formatQty((Number(wanted(l)) - Number(l.onHand)).toFixed(4))})`).join('، ')}{' '}
                  <Link href="/purchases" className="btn soft sm">{tr('سجّل شراء', 'Record a purchase')}</Link>
                </Alert>
              ) : null}
              {data.status === 'COMPLETED' ? <Alert tone="ok">{tr('المنتج في المخزن وجاهز للتوزيع. ', 'The goods are in stock and ready to distribute. ')}<Link href="/inventory?op=transfer" className="btn soft sm">{tr('حمّل سيارة مندوب', 'Load a representative vehicle')}</Link></Alert> : null}
              <div className="mt-16">
                <DataTable<OrderFull['lines'][number]>
                  rows={data.lines}
                  rowKey={(l) => l.id}
                  columns={[
                    { key: 'm', header: tr('الخامة', 'Material'), render: (l) => <span className="fw-600">{name(l.product)}</span> },
                    { key: 'r', header: tr('المطلوب', 'Required'), align: 'end', render: (l) => <><Qty value={l.requiredQty} /> {l.product.baseUnit ? name(l.product.baseUnit) : ''}</> },
                    ...(draft ? [
                      { key: 'h', header: tr('في المخزن', 'On hand'), align: 'end' as const, render: (l: OrderFull['lines'][number]) => <Qty value={l.onHand} /> },
                      { key: 'a', header: tr('المصروف فعلاً', 'Actually issued'), align: 'end' as const, width: '150px', render: (l: OrderFull['lines'][number]) => <Input type="number" min="0.0001" step="0.0001" dir="ltr" disabled={!update} aria-label={`${tr('المصروف من', 'Issued')} ${name(l.product)}`} value={wanted(l)} onChange={(e) => setActual({ ...actual, [l.productId]: e.target.value })} /> },
                    ] : [
                      { key: 'i', header: tr('المصروف', 'Issued'), align: 'end' as const, render: (l: OrderFull['lines'][number]) => (l.issuedQty ? <Qty value={l.issuedQty} /> : '—') },
                      { key: 'c', header: tr('القيمة', 'Value'), align: 'end' as const, render: (l: OrderFull['lines'][number]) => (l.issuedQty ? <Money value={Number(l.issuedQty) * Number(l.unitCost)} /> : '—') },
                    ]),
                  ]}
                />
              </div>
              {update && (draft || running) ? (
                <div className="toolbar" style={{ marginTop: 14 }}>
                  <Field label={tr('تاريخ العملية', 'Operation date')}><Input type="date" dir="ltr" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
                  {draft ? <Button loading={busy} disabled={short.length > 0 || data.lines.some((l) => !(Number(wanted(l)) > 0))} onClick={() => void issue()} style={{ alignSelf: 'flex-end' }}>{tr('صرف الخامات وبدء الإنتاج', 'Issue materials and start')}</Button> : null}
                </div>
              ) : null}
              {!draft && data.status !== 'CANCELLED' ? (
                <div className="mt-16">
                  <DetailGrid items={[
                    { label: tr('خامات', 'Materials'), value: <Money value={data.materialCost} /> },
                    { label: tr('عمالة', 'Labour'), value: <Money value={data.labourCost} /> },
                    { label: tr('مصاريف تشغيل', 'Overhead'), value: <Money value={data.overheadCost} /> },
                    { label: tr('إجمالي التكلفة', 'Total cost'), value: <Money bold value={total} /> },
                  ]} />
                </div>
              ) : null}
              {running && update ? (
                <>
                  <form className="toolbar" style={{ marginTop: 14, alignItems: 'flex-end' }} onSubmit={(e) => void addCost(e)}>
                    <Field label={tr('إضافة تكلفة', 'Add a cost')}>
                      <Select value={cost.kind} onChange={(e) => setCost({ ...cost, kind: e.target.value as 'LABOUR' | 'OVERHEAD' })}>
                        <option value="LABOUR">{tr('عمالة', 'Labour')}</option>
                        <option value="OVERHEAD">{tr('مصاريف تشغيل', 'Overhead')}</option>
                      </Select>
                    </Field>
                    <Field label={tr('المبلغ', 'Amount')} required><Input required type="number" min="0.01" step="0.01" dir="ltr" placeholder={String(suggested)} value={cost.amount} onChange={(e) => setCost({ ...cost, amount: e.target.value })} /></Field>
                    {suggested > 0 ? <Button type="button" variant="ghost" onClick={() => setCost({ ...cost, amount: String(suggested) })}>{tr(`حسب التركيبة ${formatMoney(suggested)}`, `From recipe ${formatMoney(suggested, 'en')}`)}</Button> : null}
                    <Button type="submit" variant="soft" loading={busy}>{tr('إضافة', 'Add')}</Button>
                  </form>
                  <form className="toolbar" style={{ marginTop: 14, alignItems: 'flex-end' }} onSubmit={(e) => void complete(e)}>
                    <Field label={tr('الكمية السليمة', 'Good quantity')} required><Input required type="number" min="0.0001" step="0.0001" dir="ltr" value={done.goodQty} onChange={(e) => setDone({ ...done, goodQty: e.target.value })} /></Field>
                    <Field label={tr('رقم التشغيلة', 'Batch number')}><Input dir="ltr" maxLength={60} value={done.batchNo} onChange={(e) => setDone({ ...done, batchNo: e.target.value })} /></Field>
                    <Field label={tr('تاريخ الصلاحية', 'Expiry date')}><Input type="date" dir="ltr" value={done.expiryDate} onChange={(e) => setDone({ ...done, expiryDate: e.target.value })} /></Field>
                    <Button type="submit" icon="check" loading={busy}>{tr('استلام المنتج التام', 'Receive finished goods')}</Button>
                  </form>
                </>
              ) : null}
            </div>
          )}
        </>
      ) : null}
    </Modal>
  );
}
