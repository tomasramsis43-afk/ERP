import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Decimal, dec, roundMoney } from '@erp/accounting-engine';
import { PrismaService } from '../../../database/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { SystemAccountsService } from '../accounts/system-accounts.service';
import { CreateFixedAssetDto, DepreciateAssetDto, DisposeAssetDto } from '../dto/asset.dto';
import { toDate } from '../dto/journal.dto';
import { JournalPostingService } from '../journal/journal-posting.service';

function periodEnd(period: string): Date {
  const [year, month] = period.split('-').map(Number);
  return new Date(Date.UTC(year, month, 0));
}

@Injectable()
export class FixedAssetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly posting: JournalPostingService,
    private readonly accounts: SystemAccountsService,
    private readonly audit: AuditService,
  ) {}

  async list() {
    return this.prisma.fixedAsset.findMany({ orderBy: { code: 'asc' }, include: { depreciation: { orderBy: { period: 'desc' } } } });
  }

  async get(id: string) {
    return this.load(this.prisma, id);
  }

  /** The same read must work inside an open transaction: the outer client cannot see uncommitted rows. */
  private async load(client: PrismaService | Prisma.TransactionClient, id: string) {
    const asset = await client.fixedAsset.findUnique({
      where: { id },
      include: { depreciation: { orderBy: { period: 'desc' } } },
    });
    if (!asset) throw new NotFoundException('Fixed asset not found');
    return asset;
  }

  async create(dto: CreateFixedAssetDto, actorId: string) {
    const cost = dec(dto.cost);
    const salvage = dec(dto.salvageValue ?? '0');
    if (cost.lte(0)) throw new BadRequestException('Cost must be positive');
    if (salvage.gte(cost)) throw new BadRequestException('Salvage value must be lower than cost');
    if (await this.prisma.fixedAsset.findUnique({ where: { code: dto.code } })) {
      throw new ConflictException('Asset code already exists');
    }

    const defaults = await this.accounts.resolve(['FIXED_ASSETS', 'DEPRECIATION_EXPENSE', 'ACCUMULATED_DEPRECIATION']);
    let paymentAccountId: string | undefined;
    if (dto.financialAccountId) {
      const fa = await this.prisma.financialAccount.findUnique({ where: { id: dto.financialAccountId } });
      if (!fa || !fa.isActive) throw new BadRequestException('Payment account not found or inactive');
      paymentAccountId = fa.glAccountId;
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const asset = await tx.fixedAsset.create({
        data: {
          code: dto.code,
          nameAr: dto.nameAr,
          nameEn: dto.nameEn,
          category: dto.category,
          purchaseDate: toDate(dto.purchaseDate),
          cost: cost.toFixed(2),
          salvageValue: salvage.toFixed(2),
          usefulLifeMonths: dto.usefulLifeMonths,
          assetAccountId: dto.assetAccountId ?? defaults.FIXED_ASSETS,
          depreciationExpenseAccountId: dto.depreciationExpenseAccountId ?? defaults.DEPRECIATION_EXPENSE,
          accumulatedDepreciationAccountId: dto.accumulatedDepreciationAccountId ?? defaults.ACCUMULATED_DEPRECIATION,
          createdById: actorId,
        },
      });

      if (paymentAccountId) {
        const { entry } = await this.posting.post(
          {
            entryDate: toDate(dto.purchaseDate),
            description: `Acquisition - ${asset.code}`,
            source: 'FIXED_ASSET',
            sourceId: asset.id,
            idempotencyKey: `asset-acquisition:${dto.idempotencyKey}`,
            createdById: actorId,
            lines: [
              { accountId: asset.assetAccountId, debit: cost, credit: new Decimal(0) },
              { accountId: paymentAccountId, debit: new Decimal(0), credit: cost },
            ],
          },
          tx,
        );
        await tx.fixedAsset.update({ where: { id: asset.id }, data: { acquisitionEntryId: entry.id } });
        return this.load(tx, asset.id);
      }
      return this.load(tx, asset.id);
    });
    await this.audit.record({ userId: actorId, action: 'CREATE_ASSET', entity: 'FixedAsset', entityId: result.id, newData: { code: result.code, cost: result.cost.toString() } });
    return result;
  }

  /** Straight-line monthly depreciation, adjusted in the final month; one entry per asset per period. */
  async depreciate(id: string, dto: DepreciateAssetDto, actorId: string) {
    // Every read that decides the amount must happen inside the same transaction,
    // otherwise concurrent periods can overwrite each other's accumulated depreciation.
    const result = await this.prisma.$transaction(async (tx) => {
      const initial = await tx.fixedAsset.findUnique({ where: { id } });
      if (!initial) throw new NotFoundException('Fixed asset not found');
      // All depreciation periods and disposal share this lock. Reading before it
      // would let two different months calculate from the same accumulated total.
      const locked = await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "FixedAsset"
        WHERE "id" = ${id} AND "organizationId" = ${initial.organizationId}
        FOR UPDATE`;
      if (!locked.length) throw new NotFoundException('Fixed asset not found');
      const asset = await tx.fixedAsset.findUnique({ where: { id } });
      if (!asset) throw new NotFoundException('Fixed asset not found');
      if (asset.status !== 'ACTIVE') throw new BadRequestException('Asset is disposed');
      if (await tx.assetDepreciation.findUnique({ where: { assetId_period: { assetId: id, period: dto.period } } })) {
        throw new ConflictException('Depreciation already posted for this period');
      }

      const depreciable = dec(asset.cost.toString()).minus(asset.salvageValue.toString());
      const monthly = depreciable.div(asset.usefulLifeMonths);
      const remaining = depreciable.minus(asset.accumulatedDepreciation.toString());
      if (remaining.lte(0)) throw new BadRequestException('Asset is fully depreciated');
      const amount = roundMoney(Decimal.min(monthly, remaining));
      if (amount.lte(0)) throw new BadRequestException('Nothing to depreciate');

      const { entry } = await this.posting.post(
        {
          entryDate: periodEnd(dto.period),
          description: `Depreciation ${dto.period} - ${asset.code}`,
          source: 'ASSET_DEPRECIATION',
          sourceId: asset.id,
          idempotencyKey: `asset-depreciation:${id}:${dto.period}`,
          createdById: actorId,
          lines: [
            { accountId: asset.depreciationExpenseAccountId, debit: amount, credit: new Decimal(0) },
            { accountId: asset.accumulatedDepreciationAccountId, debit: new Decimal(0), credit: amount },
          ],
        },
        tx,
      );
      const record = await tx.assetDepreciation.create({
        data: { assetId: id, period: dto.period, amount: amount.toFixed(2), journalEntryId: entry.id },
      });
      const updated = await tx.fixedAsset.update({
        where: { id },
        data: { accumulatedDepreciation: dec(asset.accumulatedDepreciation.toString()).plus(amount).toFixed(2) },
      });
      return { record, asset: updated, amount };
    });
    await this.audit.record({ userId: actorId, action: 'DEPRECIATE_ASSET', entity: 'FixedAsset', entityId: id, newData: { period: dto.period, amount: result.amount.toFixed(2) } });
    return result;
  }

  async dispose(id: string, dto: DisposeAssetDto, actorId: string) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const initial = await tx.fixedAsset.findUnique({ where: { id } });
      if (!initial) throw new NotFoundException('Fixed asset not found');
      // Match the depreciation lock so disposal cannot race a period posting.
      const locked = await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "FixedAsset"
        WHERE "id" = ${id} AND "organizationId" = ${initial.organizationId}
        FOR UPDATE`;
      if (!locked.length) throw new NotFoundException('Fixed asset not found');
      const asset = await tx.fixedAsset.findUnique({ where: { id } });
      if (!asset) throw new NotFoundException('Fixed asset not found');
      if (asset.status === 'DISPOSED') throw new BadRequestException('Asset is already disposed');
      return tx.fixedAsset.update({
        where: { id },
        data: { status: 'DISPOSED', disposalDate: toDate(dto.disposalDate) },
      });
    });
    await this.audit.record({ userId: actorId, action: 'DISPOSE_ASSET', entity: 'FixedAsset', entityId: id });
    return updated;
  }
}
