export const ADMIN_ROLES = [
  'SUPER_ADMIN',
  'ADMIN',
  'COMPLIANCE_REVIEWER',
  'CATALOGUE_MANAGER',
  'SUPPORT',
] as const;

export type AdminRole = (typeof ADMIN_ROLES)[number];

export type AdminPermission =
  | 'dashboard:read'
  | 'products:read'
  | 'products:write'
  | 'suppliers:read'
  | 'suppliers:write'
  | 'compliance:read'
  | 'compliance:review'
  | 'documents:read'
  | 'documents:write'
  | 'audit:read'
  | 'orders:email_customer'
  | 'users:manage'
  | 'settings:read';

const ROLE_PERMISSIONS: Record<AdminRole, readonly AdminPermission[]> = {
  SUPER_ADMIN: [
    'dashboard:read',
    'products:read',
    'products:write',
    'suppliers:read',
    'suppliers:write',
    'compliance:read',
    'compliance:review',
    'documents:read',
    'documents:write',
    'audit:read',
    'orders:email_customer',
    'users:manage',
    'settings:read',
  ],
  ADMIN: [
    'dashboard:read',
    'products:read',
    'products:write',
    'suppliers:read',
    'suppliers:write',
    'compliance:read',
    'documents:read',
    'documents:write',
    'audit:read',
    'orders:email_customer',
    'settings:read',
  ],
  COMPLIANCE_REVIEWER: [
    'dashboard:read',
    'products:read',
    'suppliers:read',
    'compliance:read',
    'compliance:review',
    'documents:read',
    'documents:write',
    'settings:read',
  ],
  CATALOGUE_MANAGER: [
    'dashboard:read',
    'products:read',
    'products:write',
    'suppliers:read',
    'suppliers:write',
    'documents:read',
    'documents:write',
    'settings:read',
  ],
  SUPPORT: [
    'dashboard:read',
    'products:read',
    'suppliers:read',
    'compliance:read',
    'orders:email_customer',
    'settings:read',
  ],
};

export function hasPermission(role: AdminRole, permission: AdminPermission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function getPermissionsForRole(role: AdminRole): readonly AdminPermission[] {
  return ROLE_PERMISSIONS[role];
}
