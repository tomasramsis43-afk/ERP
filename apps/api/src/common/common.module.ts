import { Global, Module } from '@nestjs/common';
import { MetricsService } from './observability/metrics.service';
import { OperationalSignals } from './observability/operational-signals.service';
import { RateLimitStore } from './rate-limit/rate-limit.store';
import { RedisService } from '../infra/redis/redis.service';
import { VatService } from './utils/vat.service';

@Global()
@Module({
  providers: [
    VatService,
    MetricsService,
    OperationalSignals,
    { provide: RateLimitStore, useFactory: (redis: RedisService) => new RateLimitStore(redis), inject: [RedisService] },
  ],
  exports: [VatService, MetricsService, OperationalSignals, RateLimitStore],
})
export class CommonModule {}
