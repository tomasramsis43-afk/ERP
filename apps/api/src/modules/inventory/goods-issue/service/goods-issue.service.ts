import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { Decimal } from "@erp/accounting-engine"; import { dec } from "@erp/accounting-engine";
import { PageParams } from "../../../common/utils/pagination";
import { PrismaService } from "../../../database/prisma.service";
import { AuditService } from "../../audit/audit.service";
import { JournalPostingService } from "../accounting/journal/journal-posting.service";
import { SystemAccountsService } from "../accounts/system-accounts.service";
import { toDate } from "../../../accounting/dto/journal.dto";
import {
  CreateGoodsIssueDto,
  SetGoodsIssueLinesDto,
  UpdateGoodsIssueDto,
} from "./dto/goods-issue.dto";
import { StorageLocationService } from "../storage/storage-location.service";

@Injectable()
export class GoodsIssueService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly posting: JournalPostingService,
    private readonly accounts: SystemAccountsService,
    private readonly storage: StorageLocationService,
  ) {}

  async create(dto: CreateGoodsIssueDto, actorId: string) {
    const warehouse = await this.prisma.warehouse.findUnique({
      where: { id: dto.warehouseId },
    });
    if (!warehouse || !warehouse.isActive) throw new BadRequestException("Warehouse not found or inactive");

    const open = await this.prisma.goodsIssue.findFirst({
      where: { warehouseId: dto.warehouseId, status: "DRAFT" },
    });
    if (open) throw new ConflictException(`Warehouse already has an open issue (#${open.number})`);

    const key = dto.idempotencyKey ? `issue:${dto.idempotencyKey}` : undefined;
    if (key) {
      const existing = await this.prisma.goodsIssue.findUnique({
        where: { idempotencyKey: key },
        include: { lines: true },
      });
      if (existing) return { issue: existing, created: false };
    }

    const date = toDate(dto.issueDate);
    const result = await this.prisma.$transaction(async (tx) => {
      const lines = await this.resolveIssueLines(tx, dto.lines);
      await this.storage.lockBalances(tx, lines.flatMap((l) => [{ warehouseId: dto.warehouseId, productId: l.productId }]));

      const issue = await tx.goodsIssue.create({
        data: {
          fromWarehouseId: dto.warehouseId,
          issueDate: date,
          note: dto.note,
          idempotencyKey: key,
          createdById: actorId,
          lines: { create: [] },
          status: "DRAFT",
        },
      });

      for (const l of lines) {
        await tx.goodsIssueLine.create({
          data: {
            issueId: issue.id,
            productId: l.productId,
            batchNo: l.batchNo ?? undefined,
            expiryDate: l.expiryDate ?? undefined,
            unitId: l.unitId ?? undefined,
            enteredQty: l.enteredQty,
            baseQty: l.baseQty,
            unitCost: l.unitCost,
            fromBinId: l.fromBinId ?? undefined,
          },
        });
      }

      return { issue, lines };
    });

    if (result.created) {
      await this.audit.record({
        userId: actorId,
        action: "CREATE_GOODS_ISSUE",
        entity: "GoodsIssue",
        entityId: result.issue.id,
        newData: { number: result.issue.number, warehouseId: dto.warehouseId },
      });
    }
    return { issue: result.issue, created: true };
  }

  async setLines(id: string, dto: SetGoodsIssueLinesDto, actorId: string) {
    const issue = await this.prisma.goodsIssue.findUnique({
      where: { id },
      include: { lines: true },
    });
    if (!issue) throw new NotFoundException("Issue not found");
    if (issue.status !== "DRAFT") throw new ConflictException("Only a draft issue can be edited");

    const ids = dto.lines.map((l) => l.productId);
    if (new Set(ids).size !== ids.length) throw new BadRequestException("Duplicate product in issue lines");

    const products = await this.prisma.product.count({ where: { id: { in: ids } } });
    if (products !== ids.length) throw new BadRequestException("One or more products do not exist");

    await this.prisma.$transaction(async (tx) => {
      for (const l of dto.lines) {
        const existing = await tx.goodsIssueLine.findUnique({
          where: { issueId_productId: { issueId: id, productId: l.productId } },
        });
        if (existing) {
          await tx.goodsIssueLine.update({
            where: { id: existing.id },
            data: { enteredQty: l.enteredQty, baseQty: l.baseQty, unitCost: l.unitCost, batchNo: l.batchNo, expiryDate: l.expiryDate, fromBinId: l.fromBinId },
          });
        } else {
          await tx.goodsIssueLine.create({
            data: {
              issueId: id,
              productId: l.productId,
              enteredQty: l.enteredQty,
              baseQty: l.baseQty,
              unitCost: l.unitCost,
              batchNo: l.batchNo,
              expiryDate: l.expiryDate,
              fromBinId: l.fromBinId,
            },
          });
        }
      }
    });

    await this.audit.record({
      userId: actorId,
      action: "SET_GOODS_ISSUE_LINES",
      entity: "GoodsIssue",
      entityId: id,
      newData: { lines: dto.lines.length },
    });
    return this.get(id);
  }

  async get(id: string) {
    const issue = await this.prisma.goodsIssue.findUnique({
      where: { id },
      include: {
        warehouse: { select: { code: true, nameAr: true, nameEn: true } },
        lines: {
          include: { product: { select: { code: true, nameAr: true, nameEn: true, avgCost: true } } },
          orderBy: { product: { code: "asc" } },
        },
      },
    });
    if (!issue) throw new NotFoundException("Issue not found");
    return issue;
  }

  async list(q: { warehouseId?: string; status?: string; page?: string; pageSize?: string }) {
    const where: Prisma.GoodsIssueWhereInput = {
      ...(q.warehouseId ? { warehouseId: q.warehouseId } : {}),
      ...(q.status ? { status: GoodsDocStatus[q.status as keyof typeof GoodsDocStatus] } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.goodsIssue.findMany({
        where,
        include: {
          warehouse: { select: { code: true, nameAr: true, nameEn: true } },
          _count: { select: { lines: true } },
        },
        orderBy: { issueDate: "desc" },
        skip: q.page ? Number(q.page) : undefined,
        take: q.pageSize ? Number(q.pageSize) : undefined,
      }),
      this.prisma.goodsIssue.count({ where }),
    ]);
    return { items, total, page: q.page ? Number(q.page) : 1, pageSize: q.pageSize ? Number(q.pageSize) : 50 };
  }

  async approve(id: string, actorId: string) {
    const issue = await this.prisma.goodsIssue.findUnique({ where: { id } });
    if (!issue) throw new NotFoundException("Issue not found");
    if (issue.status !== "DRAFT") throw new ConflictException("Only a draft issue can be approved");

    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.goodsIssue.updateMany({
        where: { id, status: "DRAFT" },
        data: { status: "APPROVED", approvedById: actorId, approvedAt: new Date() },
      });
      if (updated.count === 0) {
        const exists = await tx.goodsIssue.findUnique({ where: { id }, select: { id: true } });
        if (!exists) throw new NotFoundException("Issue not found");
        throw new ConflictException("Only a draft issue can be approved");
      }

      const i = await tx.goodsIssue.findUniqueOrThrow({ where: { id }, include: { lines: true } });

      let inValue: Decimal = new Decimal(0);
      let outValue: Decimal = new Decimal(0);
      let adjusted = 0;

      for (const l of i.lines.sort((a, b) => a.productId.localeCompare(b.productId))) {
        const current = await tx.stockBalance.findUnique({
          where: { warehouseId_productId: { warehouseId: i.warehouseId, productId: l.productId } },
        });
        const qty = dec(l.baseQty.toString());
        if (qty.lte(0)) continue;
        if (dec(current?.quantity.toString() ?? "0").lt(qty)) {
          throw new BadRequestException(`Insufficient stock for product ${l.productId} in warehouse ${i.warehouseId}`);
        }
        const direction = "OUT";
        const rMovement = await this.applyStockMovement(tx, {
          type: "ISSUE_OUT",
          direction: "OUT",
          warehouseId: i.warehouseId,
          productId: l.productId,
          quantity: qty,
          unitCost: l.unitCost,
          movementDate: i.issueDate,
          source: "GOODS_ISSUE",
          sourceId: i.id,
          batchNo: l.batchNo,
          expiryDate: l.expiryDate,
        });

        const value = qty.times(rMovement.movement.unitCost.toString());
        outValue = outValue.plus(value);
        adjusted++;

        await tx.stockBalance.update({
          where: { warehouseId_productId: { warehouseId: i.warehouseId, productId: l.productId } },
          data: { quantity: { decrement: qty.toFixed(4) } },
        });
      }

      const acc = await this.accounts.resolve(["INVENTORY", "GOODS_ISSUED"], tx);
      const inV = this.roundMoney(inValue);
      const outV = this.roundMoney(outValue);
      if (inV.gt(0)) {
        await this.posting.post({
          entryDate: i.issueDate,
          description: `Goods issue #${i.number}`,
          source: "GOODS_ISSUE",
          sourceId: i.id,
          idempotencyKey: `journal:issue:${i.id}`,
          createdById: actorId,
          lines: [
            { accountId: acc.INVENTORY, debit: 0, credit: inV },
            { accountId: acc.GOODS_ISSUED, debit: inV, credit: 0 },
          ],
          tx,
        });
      }
      if (outV.gt(0)) {
        await this.posting.post({
          entryDate: i.issueDate,
          description: `Goods issue #${i.number} adjustment`,
          source: "GOODS_ISSUE",
          sourceId: i.id,
          idempotencyKey: `journal:issue:${i.id}:adj`,
          createdById: actorId,
          lines: [
            { accountId: acc.GOODS_ISSUED, debit: outV, credit: 0 },
            { accountId: acc.INVENTORY, debit: 0, credit: outV },
          ],
          tx,
        });
      }

      return { number: i.number, adjusted, inValue: inV.toFixed(2), outValue: outV.toFixed(2) };
    });

    await this.audit.record({
      userId: actorId,
      action: "APPROVE_GOODS_ISSUE",
      entity: "GoodsIssue",
      entityId: id,
      newData: result,
    });
    return { ...(await this.get(id)), result };
  }

  async post(id: string, actorId: string) {
    const issue = await this.prisma.goodsIssue.findUnique({ where: { id } });
    if (!issue) throw new NotFoundException("Issue not found");
    if (issue.status !== "APPROVED") throw new ConflictException("Only an approved issue can be posted");

    const alreadyPosted = await this.prisma.goodsIssue.findFirst({
      where: { idempotencyKey: `journal:issue:${issue.id}` },
    });
    if (alreadyPosted) throw new ConflictException("This issue has already been posted");

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.goodsIssue.update({
        where: { id },
        data: { status: "POSTED", postedById: actorId, postedAt: new Date() },
      });

      await this.postGoodsIssue(tx, issue, actorId);

      await this.audit.record({
        userId: actorId,
        action: "POST_GOODS_ISSUE",
        entity: "GoodsIssue",
        entityId: id,
        newData: { number: issue.number, postedAt: new Date() },
      });

      return { number: issue.number };
    });

    return result;
  }

  private async applyStockMovement(tx: Prisma.TransactionClient, input: any) {
    const qty = dec(input.quantity.toString());
    const warehouse = await tx.warehouse.findUnique({ where: { id: input.warehouseId } });
    if (!warehouse || !warehouse.isActive) throw new BadRequestException("Warehouse not found or inactive");

    const rows = await tx.$queryRaw<{ avgCost: Prisma.Decimal }[]>`
      SELECT "avgCost" FROM "Product" WHERE "id" = ${input.productId} FOR UPDATE
    `;
    if (rows.length === 0) throw new BadRequestException("Product not found");
    const avgCost = dec(rows[0].avgCost.toString());

    let unitCost: Decimal;
    if (input.direction === "IN") {
      unitCost = input.unitCost ? dec(input.unitCost.toString()) : avgCost;
    } else {
      unitCost = avgCost;
    }

    await tx.$executeRaw`
      INSERT INTO "StockBalance" ("warehouseId", "productId", "quantity") VALUES (${input.warehouseId}, ${input.productId}, 0) 
      ON CONFLICT ("warehouseId", "productId") DO UPDATE SET "quantity" = "StockBalance"."quantity" + EXCLUDED."quantity"
    `;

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
        quantity: qty.negated().toFixed(4),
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

