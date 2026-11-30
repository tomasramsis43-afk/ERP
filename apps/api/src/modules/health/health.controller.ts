import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Public, RequirePermissions } from '../../common/decorators/auth.decorators';
import { SkipRateLimit } from '../../common/rate-limit/rate-limit.decorators';
import { MetricsService } from '../../common/observability/metrics.service';
import { integrationDiagnostics } from '../../common/utils/integration-diagnostics';
import { PrismaService } from '../../database/prisma.service';

@ApiTags('health')
// Platform probes and monitors poll these; they must never be rate limited.
@SkipRateLimit()
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService, private readonly metrics: MetricsService) {}

  /** Liveness: the process is up. Never touches the database. */
  @Public()
  @Get('live')
  live() {
    return { status: 'ok', time: new Date().toISOString() };
  }

  /** Readiness: the database is reachable and the API can serve requests. */
  @Public()
  @Get('ready')
  async ready() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ready', time: new Date().toISOString() };
  }

  /** Backwards-compatible alias for existing monitors. */
  @Public()
  @Get()
  check() {
    return this.ready();
  }

  /** Optional-integration configuration: names and booleans only, never secret values. */
  @ApiBearerAuth()
  @RequirePermissions('settings:view')
  @Get('integrations')
  async integrations() {
    const connections = await this.prisma.ecommerceConnection.findMany({
      select: { isActive: true, webhookSecret: true },
    });
    return {
      ...integrationDiagnostics(),
      ecommerce: {
        connections: connections.length,
        activeConnections: connections.filter((c) => c.isActive).length,
        webhooksConfigured: connections.filter((c) => c.isActive && !!c.webhookSecret).length,
      },
      time: new Date().toISOString(),
    };
  }

  /** Minimal operational counters and the last 100 request samples. */
  @ApiBearerAuth()
  @RequirePermissions('settings:view')
  @Get('metrics')
  getMetrics() {
    return this.metrics.snapshot();
  }
}
