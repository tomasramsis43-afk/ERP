import { ConflictException, Injectable } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { randomBytes, randomUUID } from 'crypto';
import { CHART_OF_ACCOUNTS } from '../../config/chart-of-accounts';
import { PrismaService } from '../../database/prisma.service';
import { tenantStorage } from '../../database/tenant-context';
import { AuthService, ClientInfo, TokenPair } from '../auth/auth.service';
import { SignupDto } from './dto/signup.dto';

export const TRIAL_DAYS = 14;

/** "Acme Trading Co." -> "acme-trading-co-1a2b3c" (always unique and url-safe). */
export function slugFor(name: string): string {
  const base = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28);
  return `${base || 'company'}-${randomBytes(3).toString('hex')}`;
}

@Injectable()
export class SignupService {
  constructor(private readonly prisma: PrismaService, private readonly auth: AuthService) {}

  /** Creates a company with its chart of accounts, main branch, warehouse, cash box and an admin, then signs the admin in. */
  async signup(dto: SignupDto, client: ClientInfo): Promise<TokenPair & { trialEndsAt: string }> {
    const email = dto.email.trim().toLowerCase();
    const exists = await tenantStorage.run({ organizationId: null, bypass: true }, async () => this.prisma.user.findUnique({ where: { email } }));
    if (exists) throw new ConflictException('This email is already registered');

    const orgId = randomUUID();
    const currency = dto.currency.toUpperCase();
    const trialEndsAt = new Date(Date.now() + TRIAL_DAYS * 86_400_000);
    const passwordHash = await bcrypt.hash(dto.password, 12);

    await tenantStorage.run({ organizationId: orgId, bypass: false, branchId: null }, async () =>
      this.prisma.$transaction(async (tx) => {
        await tx.organization.create({
          data: { id: orgId, name: dto.companyName.trim(), slug: slugFor(dto.companyName), plan: 'TRIAL', status: 'ACTIVE', trialEndsAt, country: dto.country.toUpperCase(), currency },
        });
        const branch = await tx.branch.create({ data: { code: 'MAIN', nameAr: 'الفرع الرئيسي', nameEn: 'Main Branch', organizationId: orgId } });
        await tx.warehouse.create({ data: { code: 'MAIN', nameAr: 'المخزن الرئيسي', nameEn: 'Main Warehouse', type: 'MAIN', branchId: branch.id } });

        const ids = new Map<string, string>();
        for (const a of CHART_OF_ACCOUNTS) {
          const account = await tx.account.create({
            data: {
              code: a.code, nameAr: a.nameAr, nameEn: a.nameEn, type: a.type,
              normalBalance: a.type === 'ASSET' || a.type === 'EXPENSE' ? 'DEBIT' : 'CREDIT',
              isPostable: a.postable, parentId: a.parent ? ids.get(a.parent) : undefined,
            },
          });
          ids.set(a.code, account.id);
        }
        await tx.financialAccount.create({
          data: { code: 'MAIN', kind: 'CASHBOX', nameAr: 'الخزينة الرئيسية', nameEn: 'Main Cash Box', glAccountId: ids.get('1101')! },
        });

        const year = new Date().getUTCFullYear();
        for (const y of [year, year + 1]) {
          await tx.fiscalPeriod.create({ data: { name: `FY ${y}`, startDate: new Date(Date.UTC(y, 0, 1)), endDate: new Date(Date.UTC(y, 11, 31)) } });
        }

        const settings: Record<string, unknown> = {
          'vat.enabled': false, 'vat.rate': '0.14', 'inventory.valuationMethod': 'WEIGHTED_AVERAGE',
          'sales.discountApprovalThreshold': '0.05', 'ui.defaultLocale': 'ar',
          'company.country': dto.country.toUpperCase(), 'company.currency': currency,
        };
        for (const [key, value] of Object.entries(settings)) await tx.setting.create({ data: { key, value: value as never } });

        const role = await tx.role.findFirstOrThrow({ where: { code: 'GENERAL_MANAGER' } });
        const user = await tx.user.create({
          data: { email, fullName: dto.fullName.trim(), passwordHash, branchId: branch.id, organizationId: orgId },
        });
        await tx.userRole.create({ data: { userId: user.id, roleId: role.id } });
      }, { maxWait: 10_000, timeout: 60_000 }),
    );

    const tokens = await this.auth.login(email, dto.password, client);
    return { ...tokens, trialEndsAt: trialEndsAt.toISOString() };
  }
}
