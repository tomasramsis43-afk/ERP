import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../database/prisma.service';
import { tenantStorage } from '../../database/tenant-context';
import { AuthUser } from '../../common/decorators/auth.decorators';
import { PartyLedgerService } from '../parties/party-ledger.service';

@Injectable()
export class PortalService {
  constructor(private readonly prisma: PrismaService, private readonly ledger: PartyLedgerService) {}

  async register(email: string, password: string, customerCode: string, phone: string) {
    // Public registration must resolve the tenant from the customer code before any scoped query.
    const customer = await tenantStorage.run({ organizationId: null, bypass: true }, async () =>
      this.prisma.customer.findUnique({ where: { code: customerCode } }),
    );
    if (!customer || !customer.isActive) throw new BadRequestException('Customer not found');
    if (customer.phone && customer.phone !== phone) throw new BadRequestException('Phone does not match customer record');
    const existing = await tenantStorage.run({ organizationId: null, bypass: true }, async () =>
      this.prisma.user.findUnique({ where: { email: email.toLowerCase() } }),
    );
    if (existing) throw new BadRequestException('Email already in use');
    const role = await tenantStorage.run({ organizationId: null, bypass: true }, async () =>
      this.prisma.role.findUnique({ where: { code: 'PORTAL_CUSTOMER' } }),
    );
    if (!role) throw new BadRequestException('Portal role not configured');
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await tenantStorage.run({ organizationId: customer.organizationId, bypass: false }, async () =>
      this.prisma.user.create({
        data: {
          email: email.toLowerCase(),
          fullName: customer.nameAr,
          passwordHash,
          partyType: 'CUSTOMER',
          partyId: customer.id,
          organizationId: customer.organizationId,
          roles: { create: [{ roleId: role.id }] },
        },
      }),
    );
    return { id: user.id, email: user.email };
  }

  private async party(user: AuthUser): Promise<{ type: 'CUSTOMER' | 'SUPPLIER'; id: string }> {
    const u = await this.prisma.user.findUnique({ where: { id: user.id }, select: { partyType: true, partyId: true } });
    if (!u?.partyType || !u.partyId) throw new BadRequestException('Not a portal user');
    if (u.partyType !== 'CUSTOMER' && u.partyType !== 'SUPPLIER') throw new BadRequestException('Not a portal user');
    return { type: u.partyType as 'CUSTOMER' | 'SUPPLIER', id: u.partyId };
  }

  async me(user: AuthUser) {
    const p = await this.party(user);
    if (p.type === 'CUSTOMER') {
      const c = await this.prisma.customer.findUnique({ where: { id: p.id } });
      if (!c) throw new NotFoundException('Customer not found');
      return { type: 'CUSTOMER', party: c };
    }
    const s = await this.prisma.supplier.findUnique({ where: { id: p.id } });
    if (!s) throw new NotFoundException('Supplier not found');
    return { type: 'SUPPLIER', party: s };
  }

  async statement(user: AuthUser, from?: string, to?: string) {
    const p = await this.party(user);
    return this.ledger.statement(p.type, p.id, { from, to });
  }

  async invoices(user: AuthUser, from?: string, to?: string) {
    const p = await this.party(user);
    if (p.type === 'CUSTOMER') {
      return this.prisma.salesInvoice.findMany({
        where: {
          customerId: p.id,
          status: 'POSTED',
          ...(from || to ? { invoiceDate: { ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}), ...(to ? { lte: new Date(`${to}T00:00:00.000Z`) } : {}) } } : {}),
        },
        orderBy: { invoiceDate: 'desc' },
        take: 100,
      });
    }
    return this.prisma.purchaseInvoice.findMany({
      where: {
        supplierId: p.id,
        status: 'POSTED',
        ...(from || to ? { invoiceDate: { ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}), ...(to ? { lte: new Date(`${to}T00:00:00.000Z`) } : {}) } } : {}),
      },
      orderBy: { invoiceDate: 'desc' },
      take: 100,
    });
  }
}