'use client';

import React, { useState } from 'react';
import { useApp, useConfirm, useToast } from '@/components/Providers';
import { Badge, Button, Card, CardHead, DataTable, EmptyState, ErrorNote, Field, Input, Loading, Modal, Money, PageHeader } from '@/components/ui';
import { useApi } from '@/lib/hooks';
import { patch, post, uuid } from '@/lib/api';
import { today } from '@/lib/format';

type Asset = {
  id: string;
  code: string;
  nameAr: string;
  nameEn?: string | null;
  category?: string | null;
  purchaseDate: string;
  cost: string;
  salvageValue: string;
  usefulLifeMonths: number;
  accumulatedDepreciation: string;
  status: 'ACTIVE' | 'DISPOSED';
  disposalDate?: string | null;
};

export default function AssetsPage() {
  const { tr, lang } = useApp();
  const toast = useToast();
  const confirm = useConfirm();
  const assets = useApi<Asset[]>('accounting/assets');
  const [creating, setCreating] = useState(false);
  const [depreciating, setDepreciating] = useState<Asset | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ code: '', nameAr: '', nameEn: '', category: '', purchaseDate: today(), cost: '', salvageValue: '0', usefulLifeMonths: '60' });
  const [period, setPeriod] = useState(new Date().toISOString().slice(0, 7));

  async function createAsset(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await post('accounting/assets', {
        ...form,
        usefulLifeMonths: Number(form.usefulLifeMonths),
        idempotencyKey: uuid(),
      });
      toast.success(tr('تم إضافة الأصل', 'Asset created'));
      setCreating(false);
      setForm({ code: '', nameAr: '', nameEn: '', category: '', purchaseDate: today(), cost: '', salvageValue: '0', usefulLifeMonths: '60' });
      assets.reload();
    } catch (err) {
      toast.failure((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function depreciate() {
    if (!depreciating) return;
    setBusy(true);
    try {
      await post(`accounting/assets/${depreciating.id}/depreciate`, { period });
      toast.success(tr('تم ترحيل الإهلاك', 'Depreciation posted'));
      setDepreciating(null);
      assets.reload();
    } catch (err) {
      toast.failure((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function dispose(asset: Asset) {
    if (!(await confirm({ title: tr('استبعاد الأصل', 'Dispose asset'), message: tr('لا يمكن التراجع عن استبعاد الأصل.', 'Asset disposal cannot be undone.'), danger: true }))) return;
    setBusy(true);
    try {
      await patch(`accounting/assets/${asset.id}/dispose`, { disposalDate: today() });
      toast.success(tr('تم استبعاد الأصل', 'Asset disposed'));
      assets.reload();
    } catch (err) {
      toast.failure((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title={tr('الأصول الثابتة والإهلاك', 'Fixed assets & depreciation')}
        sub={tr('إضافة الأصول وحساب الإهلاك الشهري وترحيله تلقائيًا', 'Register assets and post monthly straight-line depreciation')}
      >
        <Button icon="plus" onClick={() => setCreating(true)}>{tr('أصل جديد', 'New asset')}</Button>
      </PageHeader>
      <Card>
        <CardHead title={tr('الأصول', 'Assets')} />
        <ErrorNote error={assets.error} />
        {assets.loading && !assets.data ? <Loading /> : null}
        <DataTable<Asset>
          rows={assets.data ?? []}
          rowKey={(r) => r.id}
          columns={[
            { key: 'code', header: tr('الكود', 'Code'), width: '110px', render: (r) => <span className="tree-code">{r.code}</span> },
            { key: 'name', header: tr('الأصل', 'Asset'), render: (r) => (lang === 'ar' ? r.nameAr : r.nameEn || r.nameAr) },
            { key: 'date', header: tr('تاريخ الشراء', 'Purchase date'), render: (r) => r.purchaseDate?.slice(0, 10) },
            { key: 'cost', header: tr('التكلفة', 'Cost'), align: 'end', render: (r) => <Money value={r.cost} /> },
            { key: 'dep', header: tr('الإهلاك المجمع', 'Accumulated dep.'), align: 'end', render: (r) => <Money value={r.accumulatedDepreciation} /> },
            { key: 'life', header: tr('العمر (شهر)', 'Life (months)'), align: 'end', render: (r) => r.usefulLifeMonths },
            { key: 'status', header: tr('الحالة', 'Status'), align: 'center', render: (r) => r.status === 'ACTIVE' ? <Badge tone="ok">{tr('نشط', 'Active')}</Badge> : <Badge tone="danger">{tr('مستبعد', 'Disposed')}</Badge> },
            {
              key: 'actions', header: tr('إجراءات', 'Actions'), align: 'center',
              render: (r) => r.status === 'ACTIVE' ? (
                <div className="row-actions">
                  <Button size="sm" variant="ghost" loading={busy} onClick={(e) => { e.stopPropagation(); setDepreciating(r); }}>{tr('إهلاك', 'Depreciate')}</Button>
                  <Button size="sm" variant="ghost" loading={busy} onClick={(e) => { e.stopPropagation(); dispose(r); }}>{tr('استبعاد', 'Dispose')}</Button>
                </div>
              ) : null,
            },
          ]}
          empty={<EmptyState title={tr('لا توجد أصول', 'No assets')} />}
        />
      </Card>

      <Modal open={creating} onClose={() => setCreating(false)} title={tr('أصل جديد', 'New asset')} footer={
        <>
          <Button variant="ghost" onClick={() => setCreating(false)}>{tr('إلغاء', 'Cancel')}</Button>
          <Button type="submit" form="asset-form" loading={busy} icon="save">{tr('حفظ', 'Save')}</Button>
        </>
      }>
        <form id="asset-form" onSubmit={createAsset} style={{ display: 'grid', gap: 12 }}>
          <div className="row">
            <Field label={tr('الكود', 'Code')} required className="col-4"><Input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></Field>
            <Field label={tr('الاسم بالعربية', 'Arabic name')} required className="col-4"><Input required value={form.nameAr} onChange={(e) => setForm({ ...form, nameAr: e.target.value })} /></Field>
            <Field label={tr('الاسم بالإنجليزية', 'English name')} className="col-4"><Input value={form.nameEn} onChange={(e) => setForm({ ...form, nameEn: e.target.value })} /></Field>
          </div>
          <div className="row">
            <Field label={tr('التصنيف', 'Category')} className="col-4"><Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></Field>
            <Field label={tr('تاريخ الشراء', 'Purchase date')} required className="col-4"><Input type="date" required value={form.purchaseDate} onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })} /></Field>
            <Field label={tr('العمر الافتراضي (شهر)', 'Useful life (months)')} required className="col-4"><Input type="number" min={1} required value={form.usefulLifeMonths} onChange={(e) => setForm({ ...form, usefulLifeMonths: e.target.value })} /></Field>
          </div>
          <div className="row">
            <Field label={tr('التكلفة', 'Cost')} required className="col-6"><Input type="number" min="0" step="0.01" required value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} /></Field>
            <Field label={tr('القيمة المتبقية', 'Salvage value')} className="col-6"><Input type="number" min="0" step="0.01" value={form.salvageValue} onChange={(e) => setForm({ ...form, salvageValue: e.target.value })} /></Field>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(depreciating)} onClose={() => setDepreciating(null)} title={tr('إهلاك شهري', 'Monthly depreciation')} footer={
        <>
          <Button variant="ghost" onClick={() => setDepreciating(null)}>{tr('إلغاء', 'Cancel')}</Button>
          <Button loading={busy} onClick={depreciate} icon="save">{tr('ترحيل', 'Post')}</Button>
        </>
      }>
        <div style={{ display: 'grid', gap: 12 }}>
          <div>{depreciating ? (lang === 'ar' ? depreciating.nameAr : depreciating.nameEn || depreciating.nameAr) : ''}</div>
          <Field label={tr('الفترة', 'Period')} required><Input type="month" value={period} onChange={(e) => setPeriod(e.target.value)} /></Field>
        </div>
      </Modal>
    </>
  );
}
