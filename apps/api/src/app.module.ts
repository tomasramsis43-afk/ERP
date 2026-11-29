import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { throttlerOptions } from './config/throttler';
import { CommonModule } from './common/common.module';
import { RequestLoggingInterceptor } from './common/observability/request-logging.interceptor';
import { RequestContextInterceptor } from './common/observability/request-context.interceptor';
import { TenantContextInterceptor } from './common/interceptors/tenant-context.interceptor';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { PrismaModule } from './database/prisma.module';
import { AccountingModule } from './modules/accounting/accounting.module';
import { AdminModule } from './modules/admin/admin.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { BranchesModule } from './modules/branches/branches.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { PartiesModule } from './modules/parties/parties.module';
import { PurchasesModule } from './modules/purchases/purchases.module';
import { HrModule } from './modules/hr/hr.module';
import { SyncModule } from './modules/sync/sync.module';
import { ReportsModule } from './modules/reports/reports.module';
import { RepresentativesModule } from './modules/representatives/representatives.module';
import { RoutesModule } from './modules/routes/routes.module';
import { VehiclesModule } from './modules/vehicles/vehicles.module';
import { SalesModule } from './modules/sales/sales.module';
import { TreasuryModule } from './modules/treasury/treasury.module';
import { WarehousesModule } from './modules/warehouses/warehouses.module';
import { OrganizationsModule } from './modules/organizations/organizations.module';
import { AiModule } from './modules/ai/ai.module';
import { EcommerceModule } from './modules/ecommerce/ecommerce.module';
import { WhatsAppModule } from './modules/whatsapp/whatsapp.module';
import { PortalModule } from './modules/portal/portal.module';
import { EtaModule } from './modules/eta/eta.module';
import { HealthController } from './modules/health/health.controller';
import { UsersModule } from './modules/users/users.module';

@Module({
  imports: [
    ThrottlerModule.forRootAsync({ useFactory: throttlerOptions }),
    PrismaModule,
    CommonModule,
    AuditModule,
    AuthModule,
    BranchesModule,
    UsersModule,
    AccountingModule,
    CatalogModule,
    WarehousesModule,
    OrganizationsModule,
    AiModule,
    EcommerceModule,
    WhatsAppModule,
    PortalModule,
    EtaModule,
    InventoryModule,
    PartiesModule,
    SalesModule,
    PurchasesModule,
    TreasuryModule,
    RoutesModule,
    VehiclesModule,
    RepresentativesModule,
    ReportsModule,
    HrModule,
    SyncModule,
    AdminModule,
  ],
  controllers: [HealthController],
  providers: [
    // Order matters: throttle -> authenticate -> authorize.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    // Request context wraps everything; tenant context must run after the guards so req.user is available.
    { provide: APP_INTERCEPTOR, useClass: RequestContextInterceptor },
    { provide: APP_INTERCEPTOR, useClass: RequestLoggingInterceptor },
    { provide: APP_INTERCEPTOR, useClass: TenantContextInterceptor },
  ],
})
export class AppModule {}
