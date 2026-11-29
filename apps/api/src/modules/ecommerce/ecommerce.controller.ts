import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Public, RequirePermissions } from '../../common/decorators/auth.decorators';
import { EcommerceService } from './ecommerce.service';

@ApiTags('ecommerce')
@ApiBearerAuth()
@RequirePermissions('ecommerce:view')
@Controller('ecommerce')
export class EcommerceController {
  constructor(private readonly svc: EcommerceService) {}

  @Get('connections')
  @ApiBearerAuth()
  listConnections() { return this.svc.listConnections(); }

  @Post('connections')
  @RequirePermissions('ecommerce:create')
  createConnection(@Body() body: any) { return this.svc.createConnection(body); }

  @Patch('connections/:id')
  @RequirePermissions('ecommerce:update')
  updateConnection(@Param('id', ParseUUIDPipe) id: string, @Body() body: any) { return this.svc.updateConnection(id, body); }

  @Post('connections/:id/delete')
  @RequirePermissions('ecommerce:delete')
  deleteConnection(@Param('id', ParseUUIDPipe) id: string) { return this.svc.deleteConnection(id); }

  @Get('orders')
  @ApiBearerAuth()
  listOrders(@Query('status') status?: string) { return this.svc.listOrders(status); }

  /** Webhook receiver (public). Pass connectionId in query. */
  @Post('webhooks/:platform')
  @Public()
  async webhook(@Param('platform') platform: string, @Query('connectionId') connectionId: string, @Body() body: any) {
    if (!connectionId) throw new (require('@nestjs/common').BadRequestException)('connectionId required');
    return this.svc.importOrder(connectionId, body);
  }
}