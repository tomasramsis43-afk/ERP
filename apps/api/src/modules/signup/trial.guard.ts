import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { AuthUser } from '../../common/decorators/auth.decorators';
import { PrismaService } from '../../database/prisma.service';

const READ_ONLY_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const ALWAYS_ALLOWED = [/^\/(api\/v1\/)?auth\//];
const cacheMs = () => Number(process.env.ORG_ACCESS_CACHE_MS ?? 30_000);

export interface OrgAccess { plan: string; status: string; trialEndsAt: Date | null }

/** After the trial ends an organization can still sign in and read everything, but cannot write until it is activated. */
export function isReadOnly(org: OrgAccess, now = new Date()): boolean {
  if (org.status !== 'ACTIVE') return true;
  return org.plan === 'TRIAL' && !!org.trialEndsAt && org.trialEndsAt.getTime() <= now.getTime();
}

@Injectable()
export class TrialGuard implements CanActivate {
  private readonly cache = new Map<string, { at: number; org: OrgAccess | null }>();
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<{ user?: AuthUser; method: string; path?: string; url: string }>();
    const user = req.user;
    if (!user?.organizationId || READ_ONLY_METHODS.has(req.method)) return true;
    if (user.roles.includes('SYSTEM_ADMIN')) return true;
    const path = req.path ?? req.url;
    if (ALWAYS_ALLOWED.some((r) => r.test(path))) return true;
    const org = await this.load(user.organizationId);
    if (org && isReadOnly(org)) {
      throw new HttpException({ statusCode: HttpStatus.PAYMENT_REQUIRED, code: 'TRIAL_ENDED', message: 'Your trial has ended. The account is read-only until it is activated.' }, HttpStatus.PAYMENT_REQUIRED);
    }
    return true;
  }

  private async load(id: string): Promise<OrgAccess | null> {
    const hit = this.cache.get(id);
    if (hit && Date.now() - hit.at < cacheMs()) return hit.org;
    const org = await this.prisma.organization.findUnique({ where: { id }, select: { plan: true, status: true, trialEndsAt: true } });
    this.cache.set(id, { at: Date.now(), org });
    return org;
  }
}
