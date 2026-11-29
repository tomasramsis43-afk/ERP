import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { AuthUser } from '../decorators/auth.decorators';
import { tenantStorage } from '../../database/tenant-context';

/**
 * Binds the authenticated user's organization to all Prisma work done in the request.
 * SYSTEM_ADMIN may opt into cross-tenant access with `x-tenant-mode: all`.
 */
@Injectable()
export class TenantContextInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<{ user?: AuthUser; headers?: Record<string, unknown> }>();
    const user = req.user;
    if (!user) return next.handle();
    const header = req.headers?.['x-tenant-mode'];
    const bypass = user.roles.includes('SYSTEM_ADMIN') && (header === 'all' || (Array.isArray(header) && header[0] === 'all'));
    const ctx = { organizationId: user.organizationId ?? null, bypass };
    return new Observable((subscriber) =>
      tenantStorage.run(ctx, () => next.handle().subscribe(subscriber)),
    );
  }
}
