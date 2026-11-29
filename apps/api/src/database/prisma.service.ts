import { Injectable, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { tenantStorage } from './tenant-context';

type QueryParams = Prisma.MiddlewareParams;
type DataObject = Record<string, unknown>;

const READ_MANY = new Set(['findMany', 'findFirst', 'findFirstOrThrow', 'count', 'aggregate', 'groupBy']);
const READ_ONE = new Set(['findUnique', 'findUniqueOrThrow']);
const WRITE_MANY = new Set(['updateMany', 'deleteMany', 'updateManyAndReturn']);
const WRITE_ONE = new Set(['update', 'delete', 'upsert']);
const MAX_RELATION_DEPTH = 8;

function cloneArgs<T>(value: T): T {
  if (value === undefined || value === null) return value;
  return typeof structuredClone === 'function' ? structuredClone(value) : value;
}

function asObjects(value: unknown): DataObject[] {
  if (Array.isArray(value)) return value.filter((v): v is DataObject => !!v && typeof v === 'object');
  return value && typeof value === 'object' ? [value as DataObject] : [];
}

/** Converts a Prisma upsert into a create call once the tenant ownership pre-check finds no row. */
export function upsertCreateArgs(args: DataObject): DataObject {
  const createArgs: DataObject = { data: args.create };
  if (args.select !== undefined) createArgs.select = args.select;
  if (args.include !== undefined) createArgs.include = args.include;
  return createArgs;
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

      const args = cloneArgs(params.args ?? {}) as DataObject;
      const action = params.action;

      if (READ_MANY.has(action)) {
        args.where = { ...(asObjects(args.where)[0] ?? {}), organizationId: orgId };
        return next({ ...params, args });
      }

      if (READ_ONE.has(action)) {
        const flat = this.flattenUniqueWhere(params.model, asObjects(args.where)[0] ?? {});
        const found = await next({
          ...params,
          action: action === 'findUnique' ? 'findFirst' : 'findFirstOrThrow',
          args: { ...args, where: { ...flat, organizationId: orgId } },
        });
        return found;
      }

      if (action === 'create') {
        this.stampCreate(args.data, params.model, orgId);
        return next({ ...params, args });
      }

      if (action === 'createMany' || action === 'createManyAndReturn') {
        this.stampCreate(args.data, params.model, orgId);
        return next({ ...params, args });
      }

      if (WRITE_MANY.has(action)) {
        args.where = { ...(asObjects(args.where)[0] ?? {}), organizationId: orgId };
        this.stampNestedWrites(args.data, params.model, orgId);
        return next({ ...params, args });
      }

      if (WRITE_ONE.has(action)) {
        const uniqueWhere = this.flattenUniqueWhere(params.model, asObjects(args.where)[0] ?? {});
        const owned = await next({
          ...params,
          action: 'findFirst',
          args: { where: { ...uniqueWhere, organizationId: orgId } },
        });

        if (action === 'upsert') {
          // An upsert whose row does not exist yet must create, not 404. Prisma's
          // `where` is a unique selector, so it cannot carry the tenant predicate;
          // convert to an explicitly stamped create once ownership is established.
          if (!owned) {
            this.stampCreate(args.create, params.model, orgId);
            return next({ ...params, action: 'create', args: upsertCreateArgs(args) });
          }
          this.stampNestedWrites(args.update, params.model, orgId);
          return next({ ...params, args });
        }

        if (!owned) throw new NotFoundException('Record not found in this organization');
        this.stampNestedWrites(args.data, params.model, orgId);
        return next({ ...params, args });
      }

      return next(params);
    });
  }

  private model(name: string) {
    return Prisma.dmmf.datamodel.models.find((m) => m.name === name);
  }

  private isTenantModel(model: string): boolean {
    return !!this.model(model)?.fields.some((f) => f.name === 'organizationId');
  }

  /**
   * A composite unique selector (`customerId_productId: {...}`) is valid only for
   * findUnique. Because tenant scoping converts those reads to findFirst, the
   * selector must be expanded into its flat fields before the tenant predicate
   * is added. The same applies to the ownership pre-check used by writes.
   */
  private flattenUniqueWhere(model: string, where: DataObject): DataObject {
    const definition = this.model(model);
    const fieldNames = new Set(definition?.fields.map((f) => f.name) ?? []);
    const selectors = new Set(
      (definition?.uniqueFields ?? []).map((fields) => fields.join('_')),
    );
    if (definition?.primaryKey) selectors.add(definition.primaryKey.fields.join('_'));

    const flat: DataObject = {};
    for (const [key, value] of Object.entries(where)) {
      const isCompositeSelector =
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value) &&
        (selectors.has(key) ||
          (key.includes('_') &&
            Object.keys(value).length > 0 &&
            Object.keys(value).every((part) => fieldNames.has(part))));
      if (isCompositeSelector) Object.assign(flat, value as DataObject);
      else flat[key] = value;
    }
    return flat;
  }

  /** Resolves a relation field to its model from the Prisma DMMF, so nested writes can be scoped. */
  private relationModel(parent: string, field: string): string | undefined {
    const relation = this.model(parent)?.fields.find((f) => f.kind === 'object' && f.name === field);
    return relation && this.isTenantModel(relation.type) ? relation.type : undefined;
  }

  /** Adds the tenant id to a create payload and to every tenant-scoped nested create. */
  private stampCreate(data: unknown, model: string, orgId: string, depth = 0): void {
    if (depth > MAX_RELATION_DEPTH || !data || typeof data !== 'object') return;
    for (const row of asObjects(data)) {
      if (this.isTenantModel(model) && row.organizationId === undefined) row.organizationId = orgId;
      this.stampNestedWrites(row, model, orgId, depth);
    }
  }

  /** Walks relation operations inside a write payload, stamping only models that support tenancy. */
  private stampNestedWrites(data: unknown, model: string, orgId: string, depth = 0): void {
    if (depth > MAX_RELATION_DEPTH || !data || typeof data !== 'object') return;
    const row = asObjects(data)[0];
    if (!row) return;
    for (const [field, value] of Object.entries(row)) {
      const child = this.relationModel(model, field);
      if (!child || !value || typeof value !== 'object') continue;
      for (const relation of asObjects(value)) {
        this.stampCreate(relation.create, child, orgId, depth + 1);
        this.stampCreate((relation.createMany as DataObject | undefined)?.data, child, orgId, depth + 1);
        this.stampCreate((relation.createManyAndReturn as DataObject | undefined)?.data, child, orgId, depth + 1);
        for (const item of asObjects(relation.connectOrCreate)) {
          this.stampCreate(item.create, child, orgId, depth + 1);
        }
        for (const item of asObjects(relation.upsert)) {
          this.stampCreate(item.create, child, orgId, depth + 1);
          this.stampNestedWrites(item.update, child, orgId, depth + 1);
        }
        this.stampNestedWrites(relation.update, child, orgId, depth + 1);
      }
    }
  }

  /** Tenant id for raw SQL queries that cannot go through the middleware. Null means explicit bypass. */
  async tenantId(): Promise<string | null> {
    const ctx = tenantStorage.getStore();
    if (ctx?.bypass) return null;
    return ctx?.organizationId ?? (await this.defaultOrgId());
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
