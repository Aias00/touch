import { PERMISSIONS } from '@/core/rbac';
import {
  assignPermissionToRole,
  createPermission,
  getPermissionByCode,
  getRolePermissions,
  getRoles,
} from '@/shared/services/rbac';

async function ensurePermissionRecord({
  code,
  title,
  resource,
  action,
  description,
}: {
  code: string;
  title: string;
  resource: string;
  action: string;
  description: string;
}) {
  let permission = await getPermissionByCode(code);
  if (!permission) {
    permission = await createPermission({
      id: crypto.randomUUID(),
      code,
      title,
      resource,
      action,
      description,
    });
  }

  return permission;
}

export async function ensurePricingPermissionsSeeded() {
  const pricingRead = await ensurePermissionRecord({
    code: PERMISSIONS.PRICING_READ,
    title: 'Pricing Read',
    resource: 'pricing',
    action: 'read',
    description: 'View pricing plans and pricing page copy settings',
  });

  const pricingWrite = await ensurePermissionRecord({
    code: PERMISSIONS.PRICING_WRITE,
    title: 'Pricing Write',
    resource: 'pricing',
    action: 'write',
    description: 'Create, update, delete pricing plans and pricing page copy settings',
  });

  const roles = await getRoles();

  for (const role of roles) {
    const permissions = await getRolePermissions(role.id);
    const codes = new Set(permissions.map((item) => item.code));

    if (
      codes.has(PERMISSIONS.SETTINGS_READ) &&
      !codes.has(PERMISSIONS.PRICING_READ)
    ) {
      await assignPermissionToRole(role.id, pricingRead.id);
    }

    if (
      codes.has(PERMISSIONS.SETTINGS_WRITE) &&
      !codes.has(PERMISSIONS.PRICING_WRITE)
    ) {
      await assignPermissionToRole(role.id, pricingWrite.id);
    }
  }
}
