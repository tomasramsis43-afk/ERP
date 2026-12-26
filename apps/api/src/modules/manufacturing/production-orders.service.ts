import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, ProductionOrderStatus } from '@prisma/client';
import { Decimal, JournalLineInput, dec, reverseLines, roundMoney } from '@erp/accounting-engine';
import { PageParams } from '../../common/utils/pagination';
import { PrismaService } from '../../database/prisma.service';
import { SystemAccountsService } from '../accounting/accounts/system-accounts.service';
import { toDate } from '../accounting/dto/journal.dto';
import { JournalPostingService, Tx } from '../accounting/journal/journal-posting.service';
import { AuditService } from '../audit/audit.service';
import { StockService } from '../inventory/stock.service';
import { PRODUCT_LITE } from './boms.service';
import { AddProductionCostDto, CompleteProductionDto, CreateProductionOrderDto, IssueMaterialsDto } from './dto/manufacturing.dto';
import { requiredQuantity, unitCostOf } from './production-math';

const SOURCE = 'PRODUCTION_ORDER';
const WAREHOUSE = { select: { id: true, code: true, nameAr: true, nameEn: true } } satisfies Prisma.WarehouseDefaultArgs;
const HEAD = {
  product: PRODUCT_LITE,
  bom: { select: { id: true, number: true, name: true, labourPerUnit: true, overheadPerUnit: true } },
  materialWarehouse: WAREHOUSE,
  outputWarehouse: WAREHOUSE,
} satisfies Prisma.ProductionOrderInclude;

/**
 * Production order: DRAFT -> IN_PROGRESS (materials issued) -> COMPLETED (finished goods received), or CANCELLED.
 * Stock moves only through StockService and money only through JournalPostingService, in the same transaction as the status.
 */
@Injectable()
export class ProductionOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockService,
    private readonly posting: JournalPostingService,
    private readonly accounts: SystemAccountsService,
    private readonly audit: AuditService,
  ) {}

  async list(p: PageParams, f: { status?: string }) {
    const status = Object.values(ProductionOrderStatus).find((s) => s === f.status);
    const where: Prisma.ProductionOrderWhereInput = status ? { status } : {};
    const [items, total] = await this.prisma.$transaction([
      this.prisma.productionOrder.findMany({ where, include: HEAD, orderBy: { number: 'desc' }, skip: p.skip, take: p.pageSize }),
      this.prisma.productionOrder.count({ where }),
    ]);
    return { items, total, page: p.page, pageSize: p.pageSize };
  }

  /** Order with its lines, costs, journal entries and, for a draft, what is on hand and what is short. */
  async get(id: string) {
    const order = await this.prisma.productionOrder.findUnique({
      where: { id },
      include: { ...HEAD, lines: { include: { product: PRODUCT_LITE } }, costs: { orderBy: { createdAt: 'asc' } } },
    });
    if (!order) throw new NotFoundException('Production order not found');
    const balances = await this.prisma.stockBalance.findMany({
      where: { warehouseId: order.materialWarehouseId, productId: { in: order.lines.map((l) => l.productId) } },
    });
    const onHand = new Map(balances.map((b) => [b.productId, dec(b.quantity.toString())]));
    const lines = order.lines.map((l) => {
      const have = onHand.get(l.productId) ?? new Decimal(0);
      const short = order.status === 'DRAFT' ? Decimal.max(0, dec(l.requiredQty.toString()).minus(have)) : new Decimal(0);
      return { ...l, onHand: have.toFixed(4), shortage: short.toFixed(4) };
    });
    const journal = await this.prisma.journalEntry.findMany({
      where: { sourceId: id, source: { in: [SOURCE, `${SOURCE}_CANCEL`] } },
      select: { id: true, number: true, entryDate: true, description: true, lines: { select: { debit: true, credit: true, account: { select: { code: true, nameAr: true, nameEn: true } } } } },
      orderBy: { number: 'asc' },
    });
    return { ...order, lines, journal };
  }

  async create(dto: CreateProductionOrderDto, actorId: string) {
    const key = dto.idempotencyKey ? `production:${dto.idempotencyKey}` : undefined;
    if (key) {
      const existing = await this.prisma.productionOrder.findUnique({ where: { idempotencyKey: key } });
      if (existing) return this.get(existing.id);
    }
    const bom = await this.prisma.bom.findUnique({ where: { id: dto.bomId }, include: { product: true, lines: { include: { product: true } } } });
    if (!bom || !bom.isActive) throw new BadRequestException('Recipe not found or inactive');
    if (!bom.product.isActive) throw new BadRequestException('The product of this recipe is inactive');
    const branchId = await this.assertWarehouses(dto.materialWarehouseId, dto.outputWarehouseId);

    const planned = dec(dto.plannedQty);
    let materials = new Decimal(0);
    const lines = bom.lines.map((l) => {
      const qty = requiredQuantity(
        { quantity: dec(l.quantity.toString()), wholeUnits: l.wholeUnits }, dec(bom.outputQty.toString()), planned, dec(bom.wastePercent.toString()),
      );
      materials = materials.plus(qty.times(l.product.avgCost.toString()));
      return { productId: l.productId, requiredQty: qty.toFixed(4) };
    });
    const conversion = planned.times(dec(bom.labourPerUnit.toString()).plus(bom.overheadPerUnit.toString()));
    const order = await this.prisma.productionOrder.create({
      data: {
        bomId: bom.id, productId: bom.productId, plannedQty: planned.toFixed(4),
        materialWarehouseId: dto.materialWarehouseId, outputWarehouseId: dto.outputWarehouseId, branchId,
        orderDate: toDate(dto.orderDate), note: dto.note, idempotencyKey: key, createdById: actorId,
        estimatedCost: roundMoney(materials.plus(conversion)).toFixed(2),
        lines: { create: lines },
      },
    });
    await this.audit.record({
      userId: actorId, action: 'CREATE', entity: 'ProductionOrder', entityId: order.id,
      newData: { number: order.number, productId: bom.productId, plannedQty: planned.toFixed(4) },
    });
    return this.get(order.id);
  }

  /** Takes the materials out at average cost: Dr work in progress / Cr inventory. Fails as a whole if one is short. */
  async issue(id: string, dto: IssueMaterialsDto, actorId: string) {
    const date = toDate(dto.date);
    const number = await this.prisma.$transaction(async (tx) => {
      const order = await this.lock(tx, id);
      if (order.status !== 'DRAFT') throw new ConflictException('Materials were already issued for this order');
      if (date < order.orderDate) throw new BadRequestException('The issue date cannot be before the order date');
      const lines = await tx.productionOrderLine.findMany({ where: { orderId: id }, include: { product: true } });
      const actual = new Map((dto.lines ?? []).map((l) => [l.productId, dec(l.quantity)]));
      if ([...actual.keys()].some((k) => !lines.some((l) => l.productId === k))) {
        throw new BadRequestException('A listed material is not part of this order');
      }
      const wanted = lines.map((l) => ({ line: l, qty: actual.get(l.productId) ?? dec(l.requiredQty.toString()) }));

      await this.stock.lockBalances(tx, wanted.map((w) => ({ warehouseId: order.materialWarehouseId, productId: w.line.productId })));
      const balances = await tx.stockBalance.findMany({
        where: { warehouseId: order.materialWarehouseId, productId: { in: wanted.map((w) => w.line.productId) } },
      });
      const short = wanted.filter((w) => w.qty.gt(balances.find((b) => b.productId === w.line.productId)?.quantity.toString() ?? 0));
      if (short.length > 0) throw new BadRequestException(`Insufficient materials: ${short.map((w) => w.line.product.code).join(', ')}`);

      let total = new Decimal(0);
      for (const w of wanted) {
        const { movement } = await this.stock.apply(tx, {
          type: 'PRODUCTION_OUT', direction: 'OUT', warehouseId: order.materialWarehouseId, productId: w.line.productId,
          quantity: w.qty, movementDate: date, source: SOURCE, sourceId: id, createdById: actorId,
          idempotencyKey: `production:${id}:out:${w.line.productId}`,
        });
        total = total.plus(w.qty.times(movement.unitCost.toString()));
        await tx.productionOrderLine.update({
          where: { id: w.line.id }, data: { issuedQty: w.qty.toFixed(4), unitCost: movement.unitCost.toString() },
        });
      }
      const value = roundMoney(total);
      const acc = await this.accounts.resolve(['INVENTORY', 'PRODUCTION_WIP'], tx);
      await this.post(tx, order, date, actorId, 'materials', 'Materials issued to', acc.PRODUCTION_WIP, acc.INVENTORY, value);
      await tx.productionOrder.update({ where: { id }, data: { status: 'IN_PROGRESS', issuedDate: date, materialCost: value.toFixed(2) } });
      return order.number;
    });
    await this.audit.record({ userId: actorId, action: 'ISSUE_MATERIALS', entity: 'ProductionOrder', entityId: id, newData: { number } });
    return this.get(id);
  }

  /** Charges labour or overhead to the order: Dr work in progress / Cr the absorbed-cost account. */
  async addCost(id: string, dto: AddProductionCostDto, actorId: string) {
    const date = toDate(dto.date);
    const amount = roundMoney(dto.amount);
    const key = dto.idempotencyKey ? `production-cost:${dto.idempotencyKey}` : undefined;
    const created = await this.prisma.$transaction(async (tx) => {
      const order = await this.lock(tx, id);
      if (key && (await tx.productionCost.findUnique({ where: { idempotencyKey: key } }))) return false;
      if (order.status !== 'IN_PROGRESS') throw new ConflictException('Costs can only be added while the order is in progress');
      if (order.issuedDate && date < order.issuedDate) throw new BadRequestException('The cost date cannot be before the materials were issued');
      const cost = await tx.productionCost.create({
        data: { orderId: id, kind: dto.kind, amount: amount.toFixed(2), costDate: date, note: dto.note, idempotencyKey: key, createdById: actorId },
      });
      const labour = dto.kind === 'LABOUR';
      const acc = await this.accounts.resolve(['PRODUCTION_WIP', labour ? 'PRODUCTION_LABOUR_ABSORBED' : 'PRODUCTION_OVERHEAD_ABSORBED'], tx);
      await this.post(
        tx, order, date, actorId, `cost:${cost.id}`, labour ? 'Labour charged to' : 'Overhead charged to',
        acc.PRODUCTION_WIP, labour ? acc.PRODUCTION_LABOUR_ABSORBED : acc.PRODUCTION_OVERHEAD_ABSORBED, amount,
      );
      await tx.productionOrder.update({
        where: { id }, data: labour ? { labourCost: { increment: amount.toFixed(2) } } : { overheadCost: { increment: amount.toFixed(2) } },
      });
      return true;
    });
    if (created) {
      await this.audit.record({
        userId: actorId, action: 'ADD_COST', entity: 'ProductionOrder', entityId: id, newData: { kind: dto.kind, amount: amount.toFixed(2) },
      });
    }
    return this.get(id);
  }

  /** Receives the good units at their actual cost: Dr inventory / Cr work in progress. */
  async complete(id: string, dto: CompleteProductionDto, actorId: string) {
    const date = toDate(dto.date);
    const good = dec(dto.goodQty);
    const expiryDate = dto.expiryDate ? toDate(dto.expiryDate) : undefined;
    if (expiryDate && expiryDate < date) throw new BadRequestException('The expiry date cannot be before the production date');
    const unitCost = await this.prisma.$transaction(async (tx) => {
      const order = await this.lock(tx, id);
      if (order.status !== 'IN_PROGRESS') throw new ConflictException('Only an order in progress can be completed');
      const lastCost = await tx.productionCost.findFirst({ where: { orderId: id }, orderBy: { costDate: 'desc' } });
      const earliest = lastCost && order.issuedDate && lastCost.costDate > order.issuedDate ? lastCost.costDate : order.issuedDate;
      if (earliest && date < earliest) throw new BadRequestException('The completion date cannot be before the issue date or the last cost');
      const total = dec(order.materialCost.toString()).plus(order.labourCost.toString()).plus(order.overheadCost.toString());
      const cost = unitCostOf(total, good);
      await this.stock.lockBalances(tx, [{ warehouseId: order.outputWarehouseId, productId: order.productId }]);
      await this.stock.apply(tx, {
        type: 'PRODUCTION_IN', direction: 'IN', warehouseId: order.outputWarehouseId, productId: order.productId,
        quantity: good, unitCost: cost, movementDate: date, batchNo: dto.batchNo, expiryDate,
        source: SOURCE, sourceId: id, createdById: actorId, idempotencyKey: `production:${id}:in`,
      });
      const acc = await this.accounts.resolve(['INVENTORY', 'PRODUCTION_WIP'], tx);
      await this.post(tx, order, date, actorId, 'complete', 'Finished goods received from', acc.INVENTORY, acc.PRODUCTION_WIP, total);
      await tx.productionOrder.update({
        where: { id },
        data: { status: 'COMPLETED', completedDate: date, goodQty: good.toFixed(4), unitCost: cost.toFixed(4), batchNo: dto.batchNo, expiryDate },
      });
      return cost;
    });
    await this.audit.record({
      userId: actorId, action: 'COMPLETE', entity: 'ProductionOrder', entityId: id, newData: { goodQty: good.toFixed(4), unitCost: unitCost.toFixed(4) },
    });
    return this.get(id);
  }

  /** Undoes the order with equal and opposite movements and entries. Refused when the finished goods already left the warehouse. */
  async cancel(id: string, reason: string, actorId: string) {
    const previous = await this.prisma.$transaction(async (tx) => {
      const order = await this.lock(tx, id);
      if (order.status === 'CANCELLED') throw new ConflictException('The order is already cancelled');
      const today = toDate(new Date().toISOString());
      if (order.status !== 'DRAFT') {
        await this.stock.reverseMovements(tx, SOURCE, id, today, actorId, { reverseOfIn: 'PRODUCTION_OUT', reverseOfOut: 'PRODUCTION_IN' });
        const entries = await tx.journalEntry.findMany({ where: { source: SOURCE, sourceId: id }, include: { lines: true }, orderBy: { number: 'asc' } });
        for (const e of entries) {
          const lines: JournalLineInput[] = e.lines.map((l) => ({ accountId: l.accountId, debit: l.debit.toString(), credit: l.credit.toString() }));
          await this.posting.post(
            {
              entryDate: today, description: `Cancellation of production order #${order.number}: ${reason}`, source: `${SOURCE}_CANCEL`, sourceId: id,
              idempotencyKey: `cancel:production:${e.id}`, reversesId: e.id, createdById: actorId, lines: reverseLines(lines),
            },
            tx,
          );
        }
      }
      await tx.productionOrder.update({ where: { id }, data: { status: 'CANCELLED', cancelReason: reason, cancelledAt: new Date() } });
      return order.status;
    });
    await this.audit.record({
      userId: actorId, action: 'CANCEL', entity: 'ProductionOrder', entityId: id, oldData: { status: previous }, newData: { status: 'CANCELLED' }, reason,
    });
    return this.get(id);
  }

  /** Completed production per product, and the value still in progress now. */
  async report(from?: string, to?: string) {
    for (const d of [from, to]) if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new BadRequestException('Dates must be YYYY-MM-DD');
    const range = { ...(from ? { gte: toDate(from) } : {}), ...(to ? { lte: toDate(to) } : {}) };
    const groups = await this.prisma.productionOrder.groupBy({
      by: ['productId'],
      where: { status: 'COMPLETED', ...(from || to ? { completedDate: range } : {}) },
      _count: { _all: true },
      _sum: { plannedQty: true, goodQty: true, estimatedCost: true, materialCost: true, labourCost: true, overheadCost: true },
    });
    const products = await this.prisma.product.findMany({ where: { id: { in: groups.map((g) => g.productId) } }, ...PRODUCT_LITE });
    const wip = await this.prisma.productionOrder.aggregate({
      where: { status: 'IN_PROGRESS' }, _count: { _all: true }, _sum: { materialCost: true, labourCost: true, overheadCost: true },
    });
    const num = (v: Prisma.Decimal | null | undefined) => dec(v?.toString() ?? '0');
    const rows = groups.map((g) => {
      const planned = num(g._sum.plannedQty);
      const good = num(g._sum.goodQty);
      const actual = num(g._sum.materialCost).plus(num(g._sum.labourCost)).plus(num(g._sum.overheadCost));
      const plannedUnit = planned.gt(0) ? num(g._sum.estimatedCost).div(planned) : new Decimal(0);
      const actualUnit = good.gt(0) ? actual.div(good) : new Decimal(0);
      return {
        product: products.find((p) => p.id === g.productId) ?? null,
        orders: g._count._all,
        plannedQty: planned.toFixed(4), goodQty: good.toFixed(4),
        yieldPercent: planned.gt(0) ? good.div(planned).times(100).toFixed(1) : '0.0',
        materialCost: num(g._sum.materialCost).toFixed(2), labourCost: num(g._sum.labourCost).toFixed(2), overheadCost: num(g._sum.overheadCost).toFixed(2),
        totalCost: actual.toFixed(2), plannedUnitCost: plannedUnit.toFixed(2), unitCost: actualUnit.toFixed(2),
        varianceUnit: actualUnit.minus(plannedUnit).toFixed(2),
      };
    });
    rows.sort((a, b) => Number(b.totalCost) - Number(a.totalCost));
    return {
      rows,
      inProgress: { orders: wip._count._all, value: num(wip._sum.materialCost).plus(num(wip._sum.labourCost)).plus(num(wip._sum.overheadCost)).toFixed(2) },
    };
  }

  /** Tenant/branch-scoped read first, then a row lock, so two people cannot move the same order at once. */
  private async lock(tx: Tx, id: string) {
    const visible = await tx.productionOrder.findUnique({ where: { id }, select: { id: true } });
    if (!visible) throw new NotFoundException('Production order not found');
    await tx.$queryRaw`SELECT "id" FROM "ProductionOrder" WHERE "id" = ${id} FOR UPDATE`;
    return tx.productionOrder.findUniqueOrThrow({ where: { id } });
  }

  /** Vehicles are loaded by the existing stock transfer, never directly by production. */
  private async assertWarehouses(materialId: string, outputId: string): Promise<string | null> {
    const ids = [...new Set([materialId, outputId])];
    const found = await this.prisma.warehouse.findMany({ where: { id: { in: ids } } });
    if (found.length !== ids.length || found.some((w) => !w.isActive)) throw new BadRequestException('Warehouse not found or inactive');
    if (found.some((w) => w.type === 'VEHICLE')) throw new BadRequestException('Production cannot use a vehicle warehouse');
    if (new Set(found.map((w) => w.branchId)).size > 1) throw new BadRequestException('Both warehouses must belong to the same branch');
    return found[0].branchId;
  }

  private async post(
    tx: Tx, order: { id: string; number: number }, date: Date, actorId: string, step: string, text: string, debit: string, credit: string, value: Decimal,
  ): Promise<void> {
    if (value.lte(0)) return;
    await this.posting.post(
      {
        entryDate: date, description: `${text} production order #${order.number}`, source: SOURCE, sourceId: order.id,
        idempotencyKey: `journal:production:${order.id}:${step}`, createdById: actorId,
        lines: [{ accountId: debit, debit: value, credit: 0 }, { accountId: credit, debit: 0, credit: value }],
      },
      tx,
    );
  }
}
