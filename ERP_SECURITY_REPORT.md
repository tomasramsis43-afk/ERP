# ERP Security Report

## Fixed
- Password reset token no longer returned; stored as SHA-256 hash; older links invalidated; generic response (no enumeration).
- Constant-time bcrypt login.
- Privilege escalation: users:create and roles:create/update cannot grant SYSTEM_ADMIN or permissions the actor lacks (`common/access-control.ts`).
- Self-deactivation of own account blocked.
- Tenant/branch isolation: middleware enforces org + branch on all reads/writes; raw SQL scoped; IDOR via changed IDs prevented.
- Cross-tenant raw SQL stock balance org stamping fixed.

## Open / needs approval
- GitHub token in environment should be rotated (not committed).
- SYSTEM_ADMIN cross-tenant header (`x-tenant-mode: all`) retained, gated by TENANT_CROSS_ACCESS.
- Render deployment not performed (no credentials).
