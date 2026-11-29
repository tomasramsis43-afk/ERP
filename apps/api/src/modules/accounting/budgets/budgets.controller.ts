import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../../common/decorators/auth.decorators';
import { UpsertBudgetDto } from '../dto/budget.dto';
import { BudgetsService } from './budgets.service';

@ApiTags('accounting')
@ApiBearerAuth()
@Controller('accounting/budgets')
export class BudgetsController {
  constructor(private readonly budgets: BudgetsService) {}

  @Get('variance')
  @RequirePermissions('accounting:view')
  variance(@Query('year') year?: string, @Query('month') month?: string) {
    return this.budgets.variance(Number(year) || new Date().getUTCFullYear(), month === undefined ? undefined : Number(month));
  }

  @Get()
  @RequirePermissions('accounting:view')
  list(@Query('year') year?: string, @Query('month') month?: string) {
    return this.budgets.list(year ? Number(year) : undefined, month !== undefined ? Number(month) : undefined);
  }

  @Post()
  @RequirePermissions('accounting:create')
  upsert(@Body() dto: UpsertBudgetDto) {
    return this.budgets.upsert(dto);
  }
}
