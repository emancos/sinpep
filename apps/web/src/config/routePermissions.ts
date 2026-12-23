/**
 * Permissões centralizadas por grupo de rotas protegidas no frontend.
 * Mantém App.tsx e Layout.tsx sincronizados com os perfis operacionais da API.
 */

export const RECEPTION_ACCESS_PERMISSIONS = ['rooms:read'] as const;

export const REGULATION_DETAILS_PERMISSIONS = [
  'regulation:read',
  'regulation-solicitor:read',
  'regulation-operator:read',
] as const;

export const OCI_READ_PERMISSIONS = [
  'oci:read',
  'regulation:read',
  'regulation-solicitor:read',
  'regulation-operator:read',
  'medical-records:read',
] as const;

export const OCI_WRITE_PERMISSIONS = [
  'oci:write',
  'regulation:write',
  'regulation-solicitor:write',
  'regulation-operator:evaluate',
  'medical-records:write',
  'schedules:write',
] as const;

export function hasAnyPermission(
  userPermissions: readonly string[],
  requiredPermissions: readonly string[],
  isAdmin = false,
): boolean {
  if (isAdmin || userPermissions.includes('admin:access')) {
    return true;
  }
  if (requiredPermissions.length === 0) {
    return true;
  }
  return requiredPermissions.some((permission) => userPermissions.includes(permission));
}
