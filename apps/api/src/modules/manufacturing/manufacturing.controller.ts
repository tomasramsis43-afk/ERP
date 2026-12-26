import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { parsePage } from '../../common/utils/pagination';
import { BomsService } from './boms.service';
import {
  AddProductionCostDto, CancelProductionDto, CompleteProductionDto, CreateProductionOrderDto, IssueMaterialsDto, SaveBomDto,
} from './dto/manufacturing.dto';
import { ProductionOrdersService } from './production-orders.service';

@ApiTags('manufacturing')
@ApiBearerAuth()
@Controller('manufacturing')
export class ManufacturingController {
  constructor(private readonly boms: BomsService, private readonly orders: ProductionOrdersService) {}

  @Get('boms')
  @RequirePermissions('manufacturing:view')
  listBoms(@Query('page') page?: string, @Query('pageSize') pageSize?: string, @Query('q') q?: string, @Query('active') active?: string) {
    return this.boms.list(parsePage(page, pageSize, 20, 100), { q, active });
  }

  @Get('boms/:id')
  @RequirePermissions('manufacturing:view')
  getBom(@Param('id', ParseUUIDPipe) id: string) {
    return this.boms.get(id);
  }

  @Post('boms')
  @RequirePermissions('manufacturing:create')
  createBom(@Body() dto: SaveBomDto, @CurrentUser() u: AuthUser) {
    return this.boms.create(dto, u.id);
  }

  @Put('boms/:id')
  @RequirePermissions('manufacturing:update')
  updateBom(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveBomDto, @CurrentUser() u: AuthUser) {
    return this.boms.update(id, dto, u.id);
  }

  @Get('orders')
  @RequirePermissions('manufacturing:view')
  listOrders(@Query('page') page?: string, @Query('pageSize') pageSize?: string, @Query('status') status?: string) {
    return this.orders.list(parsePage(page, pageSize, 20, 100), { status });
  }

  @Get('orders/:id')
  @RequirePermissions('manufacturing:view')
  getOrder(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.get(id);
  }

  @Post('orders')
  @RequirePermissions('manufacturing:create')
  createOrder(@Body() dto: CreateProductionOrderDto, @CurrentUser() u: AuthUser) {
    return this.orders.create(dto, u.id);
  }

  @Post('orders/:id/issue')
  @RequirePermissions('manufacturing:update')
  issue(@Param('id', ParseUUIDPipe) id: string, @Body() dto: IssueMaterialsDto, @CurrentUser() u: AuthUser) {
    return this.orders.issue(id, dto, u.id);
  }

  @Post('orders/:id/costs')
  @RequirePermissions('manufacturing:update')
  addCost(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AddProductionCostDto, @CurrentUser() u: AuthUser) {
    return this.orders.addCost(id, dto, u.id);
  }

  @Post('orders/:id/complete')
  @RequirePermissions('manufacturing:update')
  complete(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CompleteProductionDto, @CurrentUser() u: AuthUser) {
    return this.orders.complete(id, dto, u.id);
  }

  @Post('orders/:id/cancel')
  @RequirePermissions('manufacturing:cancel')
  cancel(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelProductionDto, @CurrentUser() u: AuthUser) {
    return this.orders.cancel(id, dto.reason, u.id);
  }

  @Get('report')
  @RequirePermissions('manufacturing:view')
  report(@Query('from') from?: string, @Query('to') to?: string) {
    return this.orders.report(from, to);
  }
}
