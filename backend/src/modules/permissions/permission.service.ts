import * as permissionRepository from "./permission.repository";
import { PermissionGroup } from "./permission.types";

export async function listGroupedByResource(): Promise<PermissionGroup[]> {
  const permissions = await permissionRepository.listPermissions();
  const groups = new Map<string, PermissionGroup>();
  for (const permission of permissions) {
    let group = groups.get(permission.resource);
    if (!group) {
      group = { resource: permission.resource, permissions: [] };
      groups.set(permission.resource, group);
    }
    group.permissions.push(permission);
  }
  return Array.from(groups.values());
}
