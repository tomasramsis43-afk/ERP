import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PageParams } from "../../../common/utils/pagination";
import { PrismaService } from "../../../database/prisma.service";
import { AuditService } from "../../audit/audit.service";
import { JournalPostingService } from "../accounting/journal/journal-posting.service";
import { SystemAccountsService } from "../accounts/system-accounts.service";
import { toDate } from "../../../accounting/dto/journal.dto";
import {
  CreateGoodsReceiptDto,
  SetGoodsReceiptLinesDto,
  UpdateGoodsReceiptDto,
} from "./dto/goods-receipt.dto";
import { StorageLocationService } from "../storage/storage-location.service";

@Injectable()
export class GoodsReceiptService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly posting: JournalPostingService,
    private readonly accounts: SystemAccountsService,
    private readonly storage: StorageLocationService,
  ) {}

  async create(dto: CreateGoodsReceiptDto, actorId: string) {
    const warehouse = await this.prisma.warehouse.findUnique({
      where: { id: dto.warehouseId },
    });
    if (!warehouse || !warehouse.isActive) throw new BadRequestException("Warehouse not found or inactive");

    const open = await this.prisma.goodsReceipt.findFirst({
      where: { warehouseId: dto.warehouseId, status: "DRAFT" },
    });
    if (open) throw new ConflictException(`Warehouse already has an open receipt (#${open.number})`);

    const key = dto.idempotencyKey ? `receipt:${dto.idempotencyKey}` : undefined;
    if (key) {
      const existing = await this.prisma.goodsReceipt.findUnique({
        where: { idempotencyKey: key },
        include: { lines: true },
      });
      if (existing) return { receipt: existing, created: false };
    }

    const date = toDate(dto.receiptDate);
    const result = await this.prisma.$transaction(async (tx) => {
      const lines = await this.resolveLines(tx, dto.lines);
      await this.storage.lockBalances(tx, lines.flatMap((l) => [{ warehouseId: dto.warehouseId, productId: l.productId }]));

      const receipt = await tx.goodsReceipt.create({
        data: {
          fromWarehouseId: dto.warehouseId,
          receiptDate: date,
          note: dto.note,
          idempotencyKey: key,
          createdById: actorId,
          lines: { create: [] },
          status: "DRAFT",
        },
      });

      for (const l of lines) {
        await tx.goodsReceiptLine.create({
          data: {
            receiptId: receipt.id,
            productId: l.productId,
            batchNo: l.batchNo ?? undefined,
            expiryDate: l.expiryDate ?? undefined,
            unitId: l.unitId ?? undefined,
            enteredQty: l.enteredQty,
            baseQty: l.baseQty,
            unitCost: l.unitCost,
            binId: l.binId ?? undefined,
          },
        });
      }

      return { receipt, lines };
    });

    if (result.created) {
      await this.audit.record({
        userId: actorId,
        action: "CREATE_GOODS_RECEIPT",
        entity: "GoodsReceipt",
        entityId: result.receipt.id,
        newData: { number: result.receipt.number, warehouseId: dto.warehouseId },
      });
    }
    return { receipt: result.receipt, created: true };
  }

  async setLines(id: string, dto: SetGoodsReceiptLinesDto, actorId: string) {
    const receipt = await this.prisma.goodsReceipt.findUnique({
      where: { id },
      include: { lines: true },
    });
    if (!receipt) throw new NotFoundException("Receipt not found");
    if (receipt.status !== "DRAFT") throw new ConflictException("Only a draft receipt can be edited");

    const ids = dto.lines.map((l) => l.productId);
    if (new Set(ids).size !== ids.length) throw new BadRequestException("Duplicate product in receipt lines");

    const products = await this.prisma.product.count({ where: { id: { in: ids } } });
    if (products !== ids.length) throw new BadRequestException("One or more products do not exist");

    await this.prisma.$transaction(async (tx) => {
      for (const l of dto.lines) {
        const existing = await tx.goodsReceiptLine.findUnique({
          where: { receiptId_productId: { receiptId: id, productId: l.productId } },
        });
        if (existing) {
          await tx.goodsReceiptLine.update({
            where: { id: existing.id },
            data: { enteredQty: l.enteredQty, baseQty: l.baseQty, unitCost: l.unitCost, batchNo: l.batchNo, expiryDate: l.expiryDate, binId: l.binId },
          });
        } else {
          await tx.goodsReceiptLine.create({
            data: {
              receiptId: id,
              productId: l.productId,
              enteredQty: l.enteredQty,
              baseQty: l.baseQty,
              unitCost: l.unitCost,
              batchNo: l.batchNo,
              expiryDate: l.expiryDate,
              binId: l.binId,
            },
          });
        }
      }
    });

    await this.audit.record({
      userId: actorId,
      action: "SET_GOODS_RECEIPT_LINES",
      entity: "GoodsReceipt",
      entityId: id,
      newData: { lines: dto.lines.length },
    });
    return this.get(id);
  }

  async get(id: string) {
    const receipt = await this.prisma.goodsReceipt.findUnique({
      where: { id },
      include: {
        warehouse: { select: { code: true, nameAr: true, nameEn: true } },
        lines: {
          include: { product: { select: { code: true, nameAr: true, nameEn: true, avgCost: true } } },
          orderBy: { product: { code: "asc" } },
        },
      },
    });
    if (!receipt) throw new NotFoundException("Receipt not found");
    return receipt;
  }

  async list(q: { warehouseId?: string; status?: string; page?: string; pageSize?: string }) {
    const where: Prisma.GoodsReceiptWhereInput = {
      ...(q.warehouseId ? { warehouseId: q.warehouseId } : {}),
      ...(q.status ? { status: q.status } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.goodsReceipt.findMany({
        where,
        include: {
          warehouse: { select: { code: true, nameAr: true, nameEn: true } },
          _count: { select: { lines: true } },
        },
        orderBy: { receiptDate: "desc" },
        skip: q.page ? Number(q.page) : undefined,
        take: q.pageSize ? Number(q.pageSize) : undefined,
      }),
      this.prisma.goodsReceipt.count({ where }),
    ]);
    return { items, total, page: q.page ? Number(q.page) : 1, pageSize: q.pageSize ? Number(q.pageSize) : 50 };
  }

  async approve(id: string, actorId: string) {
    const receipt = await this.prisma.goodsReceipt.findUnique({ where: { id } });
    if (!receipt) throw new NotFoundException("Receipt not found");
    if (receipt.status !== "DRAFT") throw new ConflictException("Only a draft receipt can be approved");

    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.goodsReceipt.updateMany({
        where: { id, status: "DRAFT" },
        data: { status: "APPROVED", approvedById: actorId, approvedAt: new Date() },
      });
      if (updated.count === 0) {
        const exists = await tx.goodsReceipt.findUnique({ where: { id }, select: { id: true } });
        if (!exists) throw new NotFoundException("Receipt not found");
        throw new ConflictException("Only a draft receipt can be approved");
      }

      const r = await tx.goodsReceipt.findUniqueOrThrow({ where: { id }, include: { lines: true } });

      let inValue: Decimal = new Decimal(0);
      let outValue: Decimal = new Decimal(0);
      let adjusted = 0;

      for (const l of r.lines.sort((a, b) => a.productId.localeCompare(b.productId))) {
        const current = await tx.stockBalance.findUnique({
          where: { warehouseId_productId: { warehouseId: r.warehouseId, productId: l.productId } },
        });
        const qty = Decimal.fromString(l.baseQty.toString());
        if (qty.lte(0)) continue;
        const direction = "IN";
        const rMovement = await this.applyStockMovement(tx, {
          type: "RECEIPT_IN",
          direction: "IN",
          warehouseId: r.warehouseId,
          productId: l.productId,
          quantity: qty,
          unitCost: l.unitCost,
          movementDate: r.receiptDate,
          source: "GOODS_RECEIPT",
          sourceId: r.id,
          batchNo: l.batchNo,
          expiryDate: l.expiryDate,
        });

        const value = qty.times(rMovement.movement.unitCost.toString());
        inValue = inValue.plus(value);
        adjusted++;

        await tx.stockBalance.upsert({
          where: { warehouseId_productId: { warehouseId: r.warehouseId, productId: l.productId } },
          update: { quantity: { increment: qty.toFixed(4) } },
          create: { warehouseId: r.warehouseId, productId: l.productId, quantity: qty.toFixed(4) },
        });
      }

      const acc = await this.accounts.resolve(["INVENTORY", "GOODS_RECEIVED"], tx);
      const inV = this.roundMoney(inValue);
      const outV = this.roundMoney(outValue);
      if (inV.gt(0)) {
        await this.posting.post({
          entryDate: r.receiptDate,
          description: `Goods receipt #${r.number}`,
          source: "GOODS_RECEIPT",
          sourceId: r.id,
          idempotencyKey: `journal:receipt:${r.id}`,
          createdById: actorId,
          lines: [
            { accountId: acc.INVENTORY, debit: inV, credit: 0 },
            { accountId: acc.GOODS_RECEIVED, debit: 0, credit: inV },
          ],
          tx,
        });
      }
      if (outV.gt(0)) {
        await this.posting.post({
          entryDate: r.receiptDate,
          description: `Goods receipt #${r.number} adjustment`,
          source: "GOODS_RECEIPT",
          sourceId: r.id,
          idempotencyKey: `journal:receipt:${r.id}:adj`,
          createdById: actorId,
          lines: [
            { accountId: acc.GOODS_RECEIVED, debit: outV, credit: 0 },
            { accountId: acc.INVENTORY, debit: 0, credit: outV },
          ],
          tx,
        });
      }

      return { number: r.number, adjusted, inValue: inV.toFixed(2), outValue: outV.toFixed(2) };
    });

    await this.audit.record({
      userId: actorId,
      action: "APPROVE_GOODS_RECEIPT",
      entity: "GoodsReceipt",
      entityId: id,
      newData: result,
    });
    return { ...(await this.get(id)), result };
  }

  async post(id: string, actorId: string) {
    const receipt = await this.prisma.goodsReceipt.findUnique({ where: { id } });
    if (!receipt) throw new NotFoundException("Receipt not found");
    if (receipt.status !== "APPROVED") throw new ConflictException("Only an approved receipt can be posted");

    const alreadyPosted = await this.prisma.goodsReceipt.findFirst({
      where: { idempotencyKey: `journal:receipt:${receipt.id}` },
    });
    if (alreadyPosted) throw new ConflictException("This receipt has already been posted");

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.goodsReceipt.update({
        where: { id },
        data: { status: "POSTED", postedById: actorId, postedAt: new Date() },
      });

      await this.postGoodsReceipt(tx, receipt, actorId);

      await this.audit.record({
        userId: actorId,
        action: "POST_GOODS_RECEIPT",
        entity: "GoodsReceipt",
        entityId: id,
        newData: { number: receipt.number, postedAt: new Date() },
      });

      return { number: receipt.number };
    });

    return result;
  }

  private async applyStockMovement(tx: any, input: any) {
    const qty = input.quantity;
    const warehouse = await tx.warehouse.findUnique({ where: { id: input.warehouseId } });
    if (!warehouse || !warehouse.isActive) throw new BadRequestException("Warehouse not found or inactive");

    const rows = await tx.$queryRaw<{ avgCost: Prisma.Decimal }[]>`SELECT "avgCost" FROM "Product" WHERE "id" = ${input.productId} FOR UPDATE`;
    if (rows.length === 0) throw new BadRequestException("Product not found");
    const avgCost = Decimal.fromString(rows[0].avgCost.toString());

    let unitCost: Decimal;
    if (input.direction === "IN") {
      unitCost = input.unitCost ? Decimal.fromString(input.unitCost.toString()) : avgCost;
    }

    await tx.$executeRaw`INSERT INTO "StockBalance" ("warehouseId", "productId", "quantity") VALUES (${input.warehouseId}, ${input.productId}, 0) ON CONFLICT ("warehouseId", "productId") DO UPDATE SET "quantity" = "StockBalance"."quantity" + EXCLUDED."quantity"`;

    await tx.stockLayer.create({
      data: {
        productId: input.productId,
        warehouseId: input.warehouseId,
        quantity: qty.toFixed(4),
        remaining: qty.toFixed(4),
        unitCost: unitCost.toFixed(4),
        receivedAt: input.movementDate,
        source: input.source,
        sourceId: input.sourceId,
        batchNo: input.batchNo,
        expiryDate: input.expiryDate,
      },
    });

    const movement = await tx.stockMovement.create({
      data: {
        type: input.type,
        warehouseId: input.warehouseId,
        productId: input.productId,
        quantity: qty.toFixed(4),
        unitCost: unitCost.toFixed(4),
        movementDate: input.movementDate,
        source: input.source,
        sourceId: input.sourceId,
        idempotencyKey: `movement:${input.source}:${input.sourceId}`,
        note: undefined,
        createdById: input.createdById,
      },
    });

    return { movement };
  }

  private roundMoney(value: Decimal): Decimal {
    return value;
  }
}

