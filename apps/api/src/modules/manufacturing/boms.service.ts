import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PageParams } from '../../common/utils/pagination';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { SaveBomDto } from './dto/manufacturing.dto';

export const PRODUCT_LITE = {
  select: { id: true, code: true, nameAr: true, nameEn: true, avgCost: true, itemType: true, baseUnit: { select: { nameAr: true, nameEn: true } } },
} satisfies Prisma.ProductDefaultArgs;

const INCLUDE = { product: PRODUCT_LITE, lines: { include: { product: PRODUCT_LITE } } } satisfies Prisma.BomInclude;

@Injectable()
export class BomsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  async list(p: PageParams, f: { q?: string; active?: string }) {
    const text = f.q?.trim();
    const where: Prisma.BomWhereInput = {
      ...(f.active === 'true' ? { isActive: true } : f.active === 'false' ? { isActive: false } : {}),
      ...(text
        ? {
            OR: [
              { name: { contains: text, mode: 'insensitive' } },
              { product: { code: { contains: text, mode: 'insensitive' } } },
              { product: { nameAr: { contains: text, mode: 'insensitive' } } },
              { product: { nameEn: { contains: text, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.bom.findMany({ where, include: INCLUDE, orderBy: { number: 'desc' }, skip: p.skip, take: p.pageSize }),
      this.prisma.bom.count({ where }),
    ]);
    return { items, total, page: p.page, pageSize: p.pageSize };
  }

  async get(id: string) {
    const bom = await this.prisma.bom.findUnique({ where: { id }, include: INCLUDE });
    if (!bom) throw new NotFoundException('Recipe not found');
    return bom;
  }

  async create(dto: SaveBomDto, actorId: string) {
    await this.assertProducts(dto);
    const { lines, ...data } = dto;
    const bom = await this.prisma.bom.create({ data: { ...data, createdById: actorId, lines: { create: lines } }, include: INCLUDE });
    await this.audit.record({ userId: actorId, action: 'CREATE', entity: 'Bom', entityId: bom.id, newData: { number: bom.number, name: bom.name } });
    return bom;
  }

  /** Orders keep their own copy of the lines, so editing a recipe only affects future orders. */
  async update(id: string, dto: SaveBomDto, actorId: string) {
    const existing = await this.get(id);
    await this.assertProducts(dto);
    const { lines, ...data } = dto;
    const bom = await this.prisma.$transaction(async (tx) => {
      await tx.bomLine.deleteMany({ where: { bomId: id } });
      await tx.bomLine.createMany({ data: lines.map((l) => ({ ...l, bomId: id })) });
      return tx.bom.update({ where: { id }, data, include: INCLUDE });
    });
    const lineAudit = (ls: { productId: string; quantity: { toString(): string } }[]) => ls.map((l) => ({ productId: l.productId, quantity: l.quantity.toString() }));
    await this.audit.record({
      userId: actorId, action: 'UPDATE', entity: 'Bom', entityId: id,
      oldData: { name: existing.name, lines: lineAudit(existing.lines) },
      newData: { name: bom.name, lines: lineAudit(bom.lines) },
    });
    return bom;
  }

  private async assertProducts(dto: SaveBomDto): Promise<void> {
    const ids = dto.lines.map((l) => l.productId);
    if (new Set(ids).size !== ids.length) throw new BadRequestException('A material is listed twice in the recipe');
    if (ids.includes(dto.productId)) throw new BadRequestException('A product cannot be a material of itself');
    const all = [...ids, dto.productId];
    const found = await this.prisma.product.count({ where: { id: { in: all }, isActive: true } });
    if (found !== all.length) throw new BadRequestException('A product in the recipe was not found or is inactive');
  }
}
