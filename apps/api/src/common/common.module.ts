import { Global, Module } from '@nestjs/common';
import { MetricsService } from './observability/metrics.service';
import { VatService } from './utils/vat.service';

@Global()
@Module({
  providers: [VatService, MetricsService],
  exports: [VatService, MetricsService],
})
export class CommonModule {}
