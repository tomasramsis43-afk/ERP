'use client';

import React, { useState } from 'react';
import { useApp, useToast } from '@/components/Providers';
import { ProductLite, ProductPicker } from '@/components/ProductPicker';
import { Badge, Button, Card, Check, DataTable, EmptyState, ErrorNote, Field, IconButton, Input, Loading, Modal, Money, PageHeader, Pagination, Qty, SummaryStrip } from '@/components/ui';
import { can, useDebounced, useMe, usePaged } from '@/lib/hooks';
import { get, post, put } from '@/lib/api';
import { queryString } from '@/lib/format';
import { Bom, recipeUnitCost, toLite } from '@/lib/manufacturing';

interface Line { product: ProductLite | null; quantity: string; wholeUnits: boolean; avgCost: string }
const EMPTY_LINE: Line = { product: null, quantity: '', wholeUnits: false, avgCost: '0' };

export default function BomsPage() {
  const { tr, lang } = useApp();
  const me = useMe();
  const [page, setPage] = useState(1);
  const [text, setText] = useState('');
  const q = useDebounced(text).trim();
  const list = usePaged<Bom>(`manufacturing/boms${queryString({ page, pageSize: 20, q })}`);
  const [editing, setEditing] = useState<Bom | 'new' | null>(null);

  return (
    <>
      <PageHeader title={tr('تركيبات المنتجات', 'Product recipes')} sub={tr('الخامات والكميات وتكلفة تصنيع الوحدة', 'Materials, quantities and the cost of making one unit')}>
        {can(me, 'manufacturing:create') ? <Button icon="plus" onClick={() => setEditing('new')}>{tr('تركيبة جديدة', 'New recipe')}</Button> : null}
      </PageHeader>
      <div className="toolbar" style={{ marginBottom: 12 }}>
        <Input value={text} aria-label={tr('بحث', 'Search')} placeholder={tr('ابحث بالمنتج أو اسم التركيبة…', 'Search by product or recipe…')} onChange={(e) => { setText(e.target.value); setPage(1); }} style={{ maxWidth: 320 }} />
      </div>
      <ErrorNote error={list.error} />
      {list.loading && !list.data ? <Loading /> : (
        <Card>
          <DataTable<Bom>
            rows={list.data?.items ?? []}
            rowKey={(r) => r.id}
            onRowClick={(r) => setEditing(r)}
            columns={[
              { key: 'n', header: '#', width: '70px', render: (r) => r.number },
              { key: 'p', header: tr('المنتج', 'Product'), render: (r) => <span className="fw-600">{lang === 'ar' ? r.product.nameAr : r.product.nameEn}</span> },
              { key: 'm', header: tr('التركيبة', 'Recipe'), render: (r) => r.name },
              { key: 'l', header: tr('الخامات', 'Materials'), align: 'end', render: (r) => r.lines.length },
              { key: 'w', header: tr('الهالك', 'Waste'), align: 'end', render: (r) => <span dir="ltr">{Number(r.wastePercent)}%</span> },
              { key: 'c', header: tr('تكلفة الوحدة', 'Unit cost'), align: 'end', render: (r) => <Money bold value={recipeUnitCost({ ...r, lines: r.lines.map((l) => ({ quantity: l.quantity, avgCost: l.product.avgCost })) })} /> },
              { key: 's', header: tr('الحالة', 'Status'), align: 'center', render: (r) => (r.isActive ? <Badge tone="ok">{tr('نشطة', 'Active')}</Badge> : <Badge>{tr('موقوفة', 'Inactive')}</Badge>) },
            ]}
            empty={<EmptyState title={tr('لا توجد تركيبات', 'No recipes')} sub={tr('أضف تركيبة لكل منتج بتصنّعه، وبعدها تقدر تعمل أمر إنتاج', 'Add a recipe for each product you make, then create production orders')} />}
          />
        </Card>
      )}
      {list.data ? <Pagination page={list.data.page} pageSize={list.data.pageSize} total={list.data.total} onPage={setPage} /> : null}
      {editing ? <BomForm bom={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload(); }} /> : null}
    </>
  );
}

function BomForm({ bom, onClose, onSaved }: { bom: Bom | null; onClose: () => void; onSaved: () => void }) {
  const { tr } = useApp();
  const toast = useToast();
  const me = useMe();
  const editable = can(me, bom ? 'manufacturing:update' : 'manufacturing:create');
  const [product, setProduct] = useState<ProductLite | null>(bom ? toLite(bom.product) : null);
  const [form, setForm] = useState({
    name: bom?.name ?? '', outputQty: bom?.outputQty ?? '1', wastePercent: bom?.wastePercent ?? '0',
    labourPerUnit: bom?.labourPerUnit ?? '0', overheadPerUnit: bom?.overheadPerUnit ?? '0', isActive: bom?.isActive ?? true,
  });
  const [lines, setLines] = useState<Line[]>(
    bom ? bom.lines.map((l) => ({ product: toLite(l.product), quantity: l.quantity, wholeUnits: l.wholeUnits, avgCost: l.product.avgCost })) : [{ ...EMPTY_LINE }],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const setLine = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, k) => (k === i ? { ...l, ...patch } : l)));

  async function pick(i: number, p: ProductLite | null) {
    setLine(i, { product: p, avgCost: '0' });
    if (!p) return;
    try {
      const full = await get<{ avgCost: string }>(`products/${p.id}`);
      setLine(i, { avgCost: full.avgCost });
    } catch (e) { setError((e as Error).message); }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const filled = lines.filter((l) => l.product && Number(l.quantity) > 0);
    if (!product || filled.length === 0) { setError(tr('اختر المنتج وخامة واحدة على الأقل بكميتها', 'Choose the product and at least one material with its quantity')); return; }
    if (filled.length !== lines.filter((l) => l.product || l.quantity).length) { setError(tr('فيه سطر ناقص الخامة أو الكمية', 'A line is missing its material or quantity')); return; }
    setBusy(true); setError(null);
    const body = {
      ...form, name: form.name.trim() || product.nameAr, productId: product.id,
      wastePercent: form.wastePercent || '0', labourPerUnit: form.labourPerUnit || '0', overheadPerUnit: form.overheadPerUnit || '0',
      lines: filled.map((l) => ({ productId: l.product!.id, quantity: l.quantity, wholeUnits: l.wholeUnits })),
    };
    try {
      if (bom) await put(`manufacturing/boms/${bom.id}`, body);
      else await post('manufacturing/boms', body);
      toast.success(tr('تم حفظ التركيبة', 'Recipe saved'));
      onSaved();
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }

  const num = (key: 'outputQty' | 'wastePercent' | 'labourPerUnit' | 'overheadPerUnit', label: string, step: string, hint?: string) => (
    <Field label={label} className="col-3" hint={hint}>
      <Input type="number" min="0" step={step} dir="ltr" disabled={!editable} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </Field>
  );

  return (
    <Modal open onClose={onClose} size="xl" title={bom ? `${tr('تركيبة', 'Recipe')} #${bom.number}` : tr('تركيبة جديدة', 'New recipe')}
      footer={editable ? <Button type="submit" form="bom-form" icon="save" loading={busy}>{tr('حفظ', 'Save')}</Button> : undefined}>
      <form id="bom-form" onSubmit={submit}>
        <ErrorNote error={error} />
        <fieldset disabled={!editable} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          <div className="form-grid">
            <Field label={tr('المنتج التام', 'Finished product')} required className="col-6"><ProductPicker value={product} onPick={setProduct} /></Field>
            <Field label={tr('اسم التركيبة', 'Recipe name')} className="col-6"><Input value={form.name} maxLength={200} placeholder={product?.nameAr ?? ''} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            {num('outputQty', tr('التركيبة تنتج كمية', 'Recipe makes'), '0.0001', tr('بالوحدة الأساسية للمنتج', 'In the product base unit'))}
            {num('wastePercent', tr('الهالك المتوقع %', 'Expected waste %'), '0.01')}
            {num('labourPerUnit', tr('عمالة للوحدة', 'Labour per unit'), '0.01')}
            {num('overheadPerUnit', tr('تشغيل للوحدة', 'Overhead per unit'), '0.01')}
          </div>
          <div className="mt-16">
            <DataTable<Line>
              rows={lines}
              rowKey={(_, i) => String(i)}
              columns={[
                { key: 'p', header: tr('الخامة', 'Material'), render: (l, i) => <div style={{ minWidth: 220 }}><ProductPicker value={l.product} onPick={(p) => void pick(i, p)} /></div> },
                { key: 'q', header: tr('الكمية', 'Quantity'), width: '130px', render: (l, i) => <Input type="number" min="0" step="0.0001" dir="ltr" aria-label={tr('الكمية', 'Quantity')} value={l.quantity} onChange={(e) => setLine(i, { quantity: e.target.value })} /> },
                { key: 'w', header: tr('قطع صحيحة', 'Whole pieces'), align: 'center', render: (l, i) => <Check checked={l.wholeUnits} disabled={!editable} onChange={(v) => setLine(i, { wholeUnits: v })} label={tr('يُقرّب لأعلى', 'Round up')} /> },
                { key: 'a', header: tr('متوسط التكلفة', 'Average cost'), align: 'end', render: (l) => <Money value={l.avgCost} /> },
                { key: 'c', header: tr('التكلفة', 'Cost'), align: 'end', render: (l) => <Money bold value={(Number(l.quantity) || 0) * Number(l.avgCost)} /> },
                { key: 'x', header: '', width: '1%', render: (_, i) => <IconButton type="button" icon="trash" danger title={tr('حذف السطر', 'Remove line')} disabled={lines.length === 1} onClick={() => setLines(lines.filter((__, k) => k !== i))} /> },
              ]}
            />
          </div>
          <div className="toolbar" style={{ marginTop: 10 }}>
            <Button type="button" variant="soft" size="sm" icon="plus" onClick={() => setLines([...lines, { ...EMPTY_LINE }])}>{tr('إضافة خامة', 'Add material')}</Button>
            <Check checked={form.isActive} disabled={!editable} onChange={(v) => setForm({ ...form, isActive: v })} label={tr('تركيبة نشطة', 'Active recipe')} />
          </div>
        </fieldset>
        <div className="mt-16">
          <SummaryStrip items={[
            { label: tr('التركيبة تنتج', 'Makes'), value: <Qty value={form.outputQty || '0'} /> },
            { label: tr('تكلفة الوحدة المتوقعة', 'Expected unit cost'), value: <Money bold value={recipeUnitCost({ ...form, lines })} /> },
          ]} />
        </div>
      </form>
    </Modal>
  );
}
