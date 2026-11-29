import { Injectable, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { tenantStorage } from './tenant-context';

type QueryParams = Prisma.MiddlewareParams;

const READ_MANY = new Set(['findMany', 'findFirst', 'findFirstOrThrow', 'count', 'aggregate', 'groupBy']);
const READ_ONE = new Set(['findUnique', 'findUniqueOrThrow']);
const WRITE_MANY = new Set(['updateMany', 'deleteMany', 'updateManyAndReturn']);
const WRITE_ONE = new Set(['update', 'delete', 'upsert']);

function cloneArgs<T>(value: T): T {
  if (value === undefined || value === null) return value;
  return typeof structuredClone === 'function' ? structuredClone(value) : value;
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private cachedDefaultOrgId: string | null | undefined;

  constructor() {
    super({
      // The deployed database (Neon) has high per-query latency, so the default 5s
      // interactive-transaction timeout is too short for multi-step business writes
      // (sales/purchases/payroll). Give them room to finish.
      transactionOptions: { maxWait: 10_000, timeout: 30_000 },
    });

    // Database-level tenant isolation. Every business table has an `organizationId`;
    // requests are bound to their organization by TenantContextInterceptor.
    this.$use(async (params: QueryParams, next) => {
      if (!params.model || params.model === 'Organization') return next(params);
      const ctx = tenantStorage.getStore();
      if (ctx?.bypass) return next(params);
      const orgId = ctx?.organizationId ?? (await this.defaultOrgId());
      if (!orgId || !this.isTenantModel(params.model)) return next(params);

      const args = cloneArgs(params.args ?? {});
      const action = params.action;

      if (READ_MANY.has(action)) {
        args.where = { ...(args.where ?? {}), organizationId: orgId };
        return next({ ...params, args });
      }

      if (READ_ONE.has(action)) {
        const found = await next({
          ...params,
          action: action === 'findUnique' ? 'findFirst' : 'findFirstOrThrow',
          args: { ...args, where: { ...(args.where ?? {}), organizationId: orgId } },
        });
        return found;
      }

      if (action === 'create') {
        args.data = { ...args.data, organizationId: orgId };
        return next({ ...params, args });
      }

      if (action === 'createMany' || action === 'createManyAndReturn') {
        const data = Array.isArray(args.data) ? args.data : [args.data];
        args.data = data.map((row: Record<string, unknown>) => ({ ...row, organizationId: orgId }));
        return next({ ...params, args });
      }

      if (WRITE_MANY.has(action)) {
        args.where = { ...(args.where ?? {}), organizationId: orgId };
        return next({ ...params, args });
      }

      if (WRITE_ONE.has(action)) {
        const uniqueWhere = args.where ?? {};
        const owned = await next({
          ...params,
          action: 'findFirst',
          args: { where: { ...uniqueWhere, organizationId: orgId } },
        });
        if (!owned) throw new NotFoundException(`Record not found in this organization`);
        if (action === 'upsert' && args.create) {
          args.create = { ...args.create, organizationId: orgId };
        }
        return next({ ...params, args });
      }

      return next(params);
    });
  }

  private isTenantModel(model: string): boolean {
    return !!Prisma.dmmf.datamodel.models
      .find((m) => m.name === model)
      ?.fields.some((f) => f.name === 'organizationId');
  }

  /** Background jobs and seed scripts run without a request context; they use the default organization. */
  private async defaultOrgId(): Promise<string | null> {
    if (this.cachedDefaultOrgId !== undefined) return this.cachedDefaultOrgId;
    try {
      const rows = await this.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "Organization" WHERE "slug" = 'default' LIMIT 1`;
      this.cachedDefaultOrgId = rows[0]?.id ?? null;
    } catch {
      this.cachedDefaultOrgId = null;
    }
    return this.cachedDefaultOrgId;
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
