import { PermissionCode, RoleCode, allPermissionCodes } from '@erp/shared-types';

export const ROLE_NAMES: Record<RoleCode, { ar: string; en: string }> = {
  SYSTEM_ADMIN: { ar: 'مدير النظام', en: 'System Administrator' },
  GENERAL_MANAGER: { ar: 'المدير العام', en: 'General Manager' },
  ACCOUNTANT: { ar: 'المحاسب', en: 'Accountant' },
  WAREHOUSE_KEEPER: { ar: 'أمين المخزن', en: 'Warehouse Keeper' },
  SALES_MANAGER: { ar: 'مسؤول المبيعات', en: 'Sales Manager' },
  PURCHASING_MANAGER: { ar: 'مسؤول المشتريات', en: 'Purchasing Manager' },
  CUSTOMER_SERVICE: { ar: 'موظف خدمة العملاء', en: 'Customer Service' },
  REPRESENTATIVE: { ar: 'المندوب', en: 'Sales Representative' },
  HR: { ar: 'الموارد البشرية', en: 'Human Resources' },
};

const crud = (resource: string, actions = ['view', 'create', 'update', 'delete']) =>
  actions.map((a) => `${resource}:${a}` as PermissionCode);

const all = allPermissionCodes();

export const ROLE_PERMISSIONS: Record<RoleCode, PermissionCode[]> = {
  SYSTEM_ADMIN: all,
  // General manager sees and approves everything but cannot manage users/roles destructively.
  GENERAL_MANAGER: all.filter((c) => !c.startsWith('users:delete') && !c.startsWith('roles:delete')),
  ACCOUNTANT: [
    ...crud('accounting', ['view', 'create', 'update', 'approve', 'cancel']),
    ...crud('treasury'),
    ...crud('banks'),
    ...crud('customers', ['view']),
    ...crud('suppliers', ['view']),
    ...crud('sales', ['view']),
    ...crud('purchases', ['view']),
    ...crud('manufacturing', ['view']),
    ...crud('reports', ['view']),
    ...crud('branches', ['view']),
    ...crud('cheques'),
    ...crud('finance', ['view', 'create', 'update', 'approve', 'post', 'cancel', 'export', 'reverse', 'close_period']),
    ...crud('treasury', ['review', 'post', 'reverse']),
    ...crud('banks', ['reconcile', 'post']),
    ...crud('cheques', ['deposit', 'clear', 'bounce']),
    'accounting:adjust_balance',
    'reports:view_all',
  ],
  // Branch keepers are deliberately not given treasury/accounting view permissions.
  // ResourceScopeGuard turns out-of-scope ids into 404 before PermissionsGuard runs,
  // so cross-branch hiding does not require broadening this role (see idor-sweep e2e).
  WAREHOUSE_KEEPER: [
    ...crud('inventory', ['view', 'create', 'update', 'approve']),
    ...crud('manufacturing', ['view', 'create', 'update']),
    ...crud('products', ['view', 'create', 'update']),
    ...crud('purchases', ['view']),
    ...crud('reports', ['view']),
    ...crud('branches', ['view']),
  ],
  SALES_MANAGER: [
    ...crud('sales', ['view', 'create', 'update', 'approve', 'cancel']),
    ...crud('customers'),
    ...crud('crm'),
    ...crud('products', ['view']),
    ...crud('representatives', ['view', 'update', 'create', 'approve']),
    ...crud('vehicles'),
    ...crud('routes'),
    ...crud('reports', ['view']),
    ...crud('branches', ['view']),
    'sales:discount',
    'sales:edit_price',
    'sales:credit_sale',
    'sales:approve_return',
    'inventory:override_negative',
  ],
  PURCHASING_MANAGER: [
    ...crud('purchases', ['view', 'create', 'update', 'approve', 'cancel']),
    ...crud('suppliers'),
    ...crud('products', ['view']),
    ...crud('inventory', ['view']),
    ...crud('reports', ['view']),
    ...crud('branches', ['view']),
  ],
  CUSTOMER_SERVICE: [
    ...crud('crm'),
    ...crud('customers', ['view', 'create', 'update']),
    ...crud('products', ['view']),
    ...crud('sales', ['view']),
    ...crud('routes', ['view']),
    ...crud('branches', ['view']),
  ],
  REPRESENTATIVE: [
    ...crud('customers', ['view']),
    ...crud('representatives', ['view']),
    ...crud('routes', ['view']),
    'routes:log_visit',
    ...crud('products', ['view']),
    ...crud('sales', ['view', 'create']),
    ...crud('inventory', ['view']),
    'sales:credit_sale',
  ],
  HR: [...crud('hr', ['view', 'create', 'update', 'delete', 'approve']), ...crud('representatives', ['view']), ...crud('reports', ['view'])],
};

export { CHART_OF_ACCOUNTS } from '../src/config/chart-of-accounts';
export type { SeedAccount } from '../src/config/chart-of-accounts';
