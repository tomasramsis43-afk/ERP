import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { PortalService } from './portal.service';

@ApiTags('portal')
@ApiBearerAuth()
@Controller('portal')
export class PortalController {
  constructor(private readonly portal: PortalService) {}

  @Get('me')
  @RequirePermissions('portal:view')
  me(@CurrentUser() u: AuthUser) {
    return this.portal.me(u);
  }

  @Get('statement')
  @RequirePermissions('portal:view')
  statement(@CurrentUser() u: AuthUser, @Query('from') from?: string, @Query('to') to?: string) {
    return this.portal.statement(u, from, to);
  }

  @Get('invoices')
  @RequirePermissions('portal:view')
  invoices(@CurrentUser() u: AuthUser, @Query('from') from?: string, @Query('to') to?: string) {
    return this.portal.invoices(u, from, to);
  }
}