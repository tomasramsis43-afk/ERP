import type { ProductLite } from '@/components/ProductPicker';

export interface MfgProduct { id: string; code: string; nameAr: string; nameEn: string; avgCost: string; itemType: ItemType; baseUnit: { nameAr: string; nameEn: string } | null }
export interface MfgWarehouse { id: string; code: string; nameAr: string; nameEn: string }
export interface Bom {
  id: string; number: number; name: string; productId: string; outputQty: string; wastePercent: string; labourPerUnit: string; overheadPerUnit: string;
  isActive: boolean; note: string | null; product: MfgProduct; lines: { id: string; productId: string; quantity: string; wholeUnits: boolean; product: MfgProduct }[];
}
export type OrderStatus = 'DRAFT' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export interface OrderRow {
  id: string; number: number; status: OrderStatus; plannedQty: string; goodQty: string | null; orderDate: string; issuedDate: string | null; completedDate: string | null;
  estimatedCost: string; materialCost: string; labourCost: string; overheadCost: string; unitCost: string | null; batchNo: string | null; note: string | null; cancelReason: string | null;
  product: MfgProduct; bom: { id: string; number: number; name: string; labourPerUnit: string; overheadPerUnit: string }; materialWarehouse: MfgWarehouse; outputWarehouse: MfgWarehouse;
}
export interface OrderFull extends OrderRow {
  lines: { id: string; productId: string; requiredQty: string; issuedQty: string | null; unitCost: string | null; onHand: string; shortage: string; product: MfgProduct }[];
  costs: { id: string; kind: 'LABOUR' | 'OVERHEAD'; amount: string; costDate: string; note: string | null }[];
  journal: { id: string; number: number; entryDate: string; description: string; lines: { debit: string; credit: string; account: { code: string; nameAr: string; nameEn: string } }[] }[];
}

export type ItemType = 'TRADE' | 'RAW_MATERIAL' | 'SEMI_FINISHED' | 'FINISHED';
type Tr = (ar: string, en: string) => string;
export const ITEM_TYPES: ItemType[] = ['TRADE', 'RAW_MATERIAL', 'SEMI_FINISHED', 'FINISHED'];
export const itemTypeLabel = (t: ItemType, tr: Tr): string =>
  ({ TRADE: tr('بضاعة للبيع', 'Trade goods'), RAW_MATERIAL: tr('خامة', 'Raw material'), SEMI_FINISHED: tr('نصف مصنّع', 'Semi-finished'), FINISHED: tr('منتج تام', 'Finished product') })[t];

export const statusLabel = (s: OrderStatus, tr: Tr): string =>
  ({ DRAFT: tr('مسودة', 'Draft'), IN_PROGRESS: tr('تحت التشغيل', 'In progress'), COMPLETED: tr('مكتمل', 'Completed'), CANCELLED: tr('ملغى', 'Cancelled') })[s];
export const statusTone = (s: OrderStatus): 'warn' | 'info' | 'ok' | 'danger' => (({ DRAFT: 'warn', IN_PROGRESS: 'info', COMPLETED: 'ok', CANCELLED: 'danger' }) as const)[s];

/** Cost of one base unit of the recipe's product: materials with waste, labour and overhead. Whole-piece rounding is per order, so it is not included. */
export function recipeUnitCost(r: { outputQty: string; wastePercent: string; labourPerUnit: string; overheadPerUnit: string; lines: { quantity: string; avgCost: string }[] }): number {
  const output = Number(r.outputQty) || 0;
  if (output <= 0) return 0;
  const materials = r.lines.reduce((sum, l) => sum + (Number(l.quantity) || 0) * (Number(l.avgCost) || 0), 0);
  return (materials * (1 + (Number(r.wastePercent) || 0) / 100)) / output + (Number(r.labourPerUnit) || 0) + (Number(r.overheadPerUnit) || 0);
}

export const toLite = (p: MfgProduct): ProductLite => ({ id: p.id, code: p.code, nameAr: p.nameAr, nameEn: p.nameEn, baseUnitId: '', retailPrice: '0', wholesalePrice: '0', purchasePrice: '0' });
