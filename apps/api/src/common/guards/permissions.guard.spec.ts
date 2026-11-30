import { ExecutionContext, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AUTHENTICATED_KEY, PERMISSIONS_KEY } from '../decorators/auth.decorators';
import { ResourceScopeGuard } from './resource-scope.guard';
import { PermissionsGuard, hasAllPermissions } from './permissions.guard';

function ctx(user: unknown): ExecutionContext {
  return {
    getHandler: () => () => undefined,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

const allowScope = { canActivate: jest.fn().mockResolvedValue(true) } as unknown as ResourceScopeGuard;

describe('PermissionsGuard', () => {
  it('hasAllPermissions requires every code', () => {
    expect(hasAllPermissions({ permissions: ['a:view', 'a:create'] }, ['a:view'])).toBe(true);
    expect(hasAllPermissions({ permissions: ['a:view'] }, ['a:view', 'a:create'])).toBe(false);
  });

  it('denies a route that has no access rule at all (deny by default)', async () => {
    const reflector = { getAllAndOverride: jest.fn().mockReturnValue(undefined) } as unknown as Reflector;
    await expect(new PermissionsGuard(reflector, allowScope).canActivate(ctx({ permissions: [] }))).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows a route explicitly marked for any authenticated user', async () => {
    const reflector = {
      getAllAndOverride: jest.fn((key: string) => key === AUTHENTICATED_KEY),
    } as unknown as Reflector;
    await expect(new PermissionsGuard(reflector, allowScope).canActivate(ctx({ permissions: [] }))).resolves.toBe(true);
  });

  it('denies a user lacking the permission', async () => {
    const reflector = {
      getAllAndOverride: jest.fn((key: string) => (key === PERMISSIONS_KEY ? ['sales:create'] : false)),
    } as unknown as Reflector;
    await expect(new PermissionsGuard(reflector, allowScope).canActivate(ctx({ permissions: ['sales:view'] }))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('resolves resource scope before checking permissions', async () => {
    const reflector = {
      getAllAndOverride: jest.fn((key: string) => (key === PERMISSIONS_KEY ? ['sales:create'] : false)),
    } as unknown as Reflector;
    const scope = { canActivate: jest.fn().mockResolvedValue(true) };
    const guard = new PermissionsGuard(reflector, scope as unknown as ResourceScopeGuard);

    await expect(guard.canActivate(ctx({ permissions: ['sales:create'] }))).resolves.toBe(true);
    expect(scope.canActivate).toHaveBeenCalledTimes(1);
  });

  it('returns the scope result before revealing a missing permission', async () => {
    const reflector = {
      getAllAndOverride: jest.fn((key: string) => (key === PERMISSIONS_KEY ? ['sales:create'] : false)),
    } as unknown as Reflector;
    const scope = { canActivate: jest.fn().mockRejectedValue(new NotFoundException()) };
    const guard = new PermissionsGuard(reflector, scope as unknown as ResourceScopeGuard);

    await expect(guard.canActivate(ctx({ permissions: [] }))).rejects.toBeInstanceOf(NotFoundException);
  });

  it('allows a user holding the permission', async () => {
    const reflector = {
      getAllAndOverride: jest.fn((key: string) => (key === PERMISSIONS_KEY ? ['sales:create'] : false)),
    } as unknown as Reflector;
    await expect(new PermissionsGuard(reflector, allowScope).canActivate(ctx({ permissions: ['sales:create'] }))).resolves.toBe(true);
  });
});
