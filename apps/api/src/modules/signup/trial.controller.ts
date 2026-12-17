import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AnyAuthenticated, AuthUser, CurrentUser } from '../../common/decorators/auth.decorators';
import { PrismaService } from '../../database/prisma.service';
import { isReadOnly } from './trial.guard';

@ApiTags('signup')
@ApiBearerAuth()
@Controller('billing')
export class TrialController {
  constructor(private readonly prisma: PrismaService) {}

  /** What the app shows in its banner: plan, days left and whether the account is read-only. */
  @AnyAuthenticated()
  @Get('status')
  async status(@CurrentUser() user: AuthUser) {
    const org = user.organizationId
      ? await this.prisma.organization.findUnique({ where: { id: user.organizationId }, select: { name: true, plan: true, status: true, trialEndsAt: true } })
      : null;
    if (!org) return { plan: 'FREE', readOnly: false, trialEndsAt: null, daysLeft: null };
    const daysLeft = org.trialEndsAt ? Math.max(0, Math.ceil((org.trialEndsAt.getTime() - Date.now()) / 86_400_000)) : null;
    return { name: org.name, plan: org.plan, readOnly: isReadOnly(org), trialEndsAt: org.trialEndsAt, daysLeft };
  }
}
