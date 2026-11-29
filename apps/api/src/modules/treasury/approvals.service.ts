import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { roundMoney } from '@erp/accounting-engine';
import { PageParams } from '../../common/utils/pagination';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateVoucherDto } from './dto/treasury.dto';
import { VouchersService } from './vouchers.service';

/**
 * Maker-checker for payments and transfers above the approval threshold.
 * The request only stores what was asked for. Money moves when a DIFFERENT authorised user approves it, and then the
 * voucher is created through the normal VouchersService (balance, closed-day and funds checks are evaluated at approval time).
 */
@Injectable()
export class ApprovalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vouchers: VouchersService,
    private readonly audit: AuditService,
  ) {}

  async submitVoucher(dto: CreateVoucherDto, actorId: string) {
    this.vouchers.validateShape(dto); // refuse malformed requests now, not at approval time
    const existing = await this.prisma.approvalRequest.findUnique({ where: { idempotencyKey: dto.idempotencyKey } });
    if (existing) return existing;
    const amount = roundMoney(dto.amount);
    try {
      const created = await this.prisma.approvalRequest.create({
        data: {
          kind: 'VOUCHER',
          amount: amount.toFixed(2),
          summary: `${dto.type} ${amount.toFixed(2)} — ${dto.description}`.slice(0, 300),
          payload: dto as unknown as Prisma.InputJsonValue,
          idempotencyKey: dto.idempotencyKey,
          requestedById: actorId,
        },
      });
      await this.audit.record({ userId: actorId, action: 'REQUEST_APPROVAL', entity: 'ApprovalRequest', entityId: created.id, newData: { number: created.number, kind: 'VOUCHER', amount: created.amount.toString() } });
      return created;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const again = await this.prisma.approvalRequest.findUnique({ where: { idempotencyKey: dto.idempotencyKey } });
        if (again) return again;
      }
      throw e;
    }
  }

  async list(p: PageParams, f: { status?: string }) {
    const where: Prisma.ApprovalRequestWhereInput = f.status === 'PENDING' || f.status === 'APPROVED' || f.status === 'REJECTED' ? { status: f.status } : {};
    const [items, total] = await this.prisma.$transaction([
      this.prisma.approvalRequest.findMany({ where, orderBy: { number: 'desc' }, skip: p.skip, take: p.pageSize }),
      this.prisma.approvalRequest.count({ where }),
    ]);
    return { items, total, page: p.page, pageSize: p.pageSize };
  }

  async get(id: string) {
    const r = await this.prisma.approvalRequest.findUnique({ where: { id } });
    if (!r) throw new NotFoundException('Approval request not found');
    return r;
  }

  async approve(id: string, actorId: string) {
    const req = await this.get(id);
    if (req.status !== 'PENDING') throw new ConflictException('This request has already been decided');
    if (req.requestedById === actorId) throw new ForbiddenException('You cannot approve a request you made yourself');
    if (req.kind !== 'VOUCHER') throw new BadRequestException('Unsupported request kind');

    // Idempotent by the voucher's own key: two approvers racing, or a retry after a failure, can never pay twice.
    const voucher = await this.vouchers.create(req.payload as unknown as CreateVoucherDto, req.requestedById);
    const flipped = await this.prisma.approvalRequest.updateMany({
      where: { id, status: 'PENDING' },
      data: { status: 'APPROVED', decidedById: actorId, decidedAt: new Date(), resultId: voucher.id },
    });
    if (flipped.count > 0) {
      await this.audit.record({ userId: actorId, action: 'APPROVE_REQUEST', entity: 'ApprovalRequest', entityId: id, newData: { number: req.number, voucherId: voucher.id, requestedById: req.requestedById } });
    }
    return this.get(id);
  }

  async reject(id: string, note: string, actorId: string) {
    const flipped = await this.prisma.approvalRequest.updateMany({
      where: { id, status: 'PENDING' },
      data: { status: 'REJECTED', decidedById: actorId, decidedAt: new Date(), decisionNote: note },
    });
    if (flipped.count === 0) {
      await this.get(id); // 404 if unknown
      throw new ConflictException('This request has already been decided');
    }
    await this.audit.record({ userId: actorId, action: 'REJECT_REQUEST', entity: 'ApprovalRequest', entityId: id, reason: note });
    return this.get(id);
  }
}
