import { Module } from '@nestjs/common';
import { AccountingModule } from '../accounting/accounting.module';
import { InventoryModule } from '../inventory/inventory.module';
import { BomsService } from './boms.service';
import { ManufacturingController } from './manufacturing.controller';
import { ProductionOrdersService } from './production-orders.service';

@Module({
  imports: [AccountingModule, InventoryModule],
  controllers: [ManufacturingController],
  providers: [BomsService, ProductionOrdersService],
})
export class ManufacturingModule {}
