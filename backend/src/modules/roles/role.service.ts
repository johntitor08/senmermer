import { Request } from "express";
import { AppError } from "../../shared/errors/AppError";
import { ErrorCodes } from "../../shared/errors/errorCodes";
import { PERMISSION_ALIASES } from "../rbac/permission.aliases";
import { ALL_PERMISSION_CODES } from "../rbac/permission.catalog";
import { isProtectedSystemRole } from "../rbac/protection";
import * as auditService from "../audit/audit.service";
import * as roleRepository from "./role.repository";
import {
  CreateRoleInput,
  UpdateRoleInput,
  UpdateRolePermissionsInput,
} from "./role.schemas";
import { RoleItem } from "./role.types";

function validatePermissionCodes(codes: string[]): void {
  const validCodes = new Set([...ALL_PERMISSION_CODES, ...Object.keys(PERMISSION_ALIASES)]);
  const invalid = codes.filter((c) => !validCodes.has(c));
  if (invalid.length > 0) {
    throw AppError.validation("Geçersiz permission kodları.", { invalid });
  }
}

export async function list(filters: {
  page: number;
  pageSize: number;
  search?: string;
  includeInactive: boolean;
}): Promise<{ items: RoleItem[]; total: number }> {
  return roleRepository.listRoles(filters);
}

export async function getById(id: string): Promise<RoleItem> {
  const role = await roleRepository.getRoleById(id);
  if (!role) {
    throw AppError.notFound(ErrorCodes.ROLE_NOT_FOUND, "Rol bulunamadı.");
  }
  return role;
}

export async function create(input: CreateRoleInput, req: Request): Promise<RoleItem> {
  if (await roleRepository.codeExists(input.code)) {
    throw AppError.conflict(ErrorCodes.ROLE_CODE_EXISTS, "Bu rol kodu zaten kullanılıyor.");
  }
  validatePermissionCodes(input.permissions);

  // Alias kodları DB'de gerçek permission olarak bulunmaz; yalnız gerçek kodlar atanır.
  const realCodes = input.permissions.filter((c) => ALL_PERMISSION_CODES.includes(c));
  const aliasCodes = input.permissions.filter((c) => PERMISSION_ALIASES[c]);
  const expandedFromAliases = aliasCodes.flatMap((c) => PERMISSION_ALIASES[c] ?? []);
  const finalCodes = Array.from(new Set([...realCodes, ...expandedFromAliases]));

  const permissionRows = await roleRepository.getPermissionIdsByCodes(finalCodes);
  const roleId = await roleRepository.createRole({
    code: input.code,
    name: input.name,
    description: input.description ?? null,
    permissionIds: permissionRows.map((p) => p.permission_id),
  });

  await auditService.record(
    auditService.fromRequest(req, {
      action: "roles.create",
      entityType: "role",
      entityId: roleId,
      outcome: "success",
      details: { code: input.code, name: input.name, permissions: finalCodes },
    })
  );

  return getById(roleId);
}

export async function update(
  id: string,
  input: UpdateRoleInput,
  req: Request
): Promise<RoleItem> {
  const existing = await getById(id);

  if (existing.isSystem && input.isActive === false) {
    throw AppError.forbidden(
      ErrorCodes.ROLE_SYSTEM_ROLE_PROTECTED,
      "Sistem rolleri pasifleştirilemez."
    );
  }

  await roleRepository.updateRole({
    id,
    name: input.name,
    description: input.description,
    isActive: input.isActive,
  });

  await auditService.record(
    auditService.fromRequest(req, {
      action: "roles.update",
      entityType: "role",
      entityId: id,
      outcome: "success",
      details: {
        before: { name: existing.name, isActive: existing.isActive },
        after: input,
      },
    })
  );

  return getById(id);
}

export async function updatePermissions(
  id: string,
  input: UpdateRolePermissionsInput,
  req: Request
): Promise<RoleItem> {
  const existing = await getById(id);

  // PlatformYoneticisi rolünün permissionları normal API üzerinden değiştirilemez.
  if (isProtectedSystemRole(existing.code)) {
    throw AppError.forbidden(
      ErrorCodes.ROLE_SYSTEM_ROLE_PROTECTED,
      "Platform yöneticisi rolünün yetkileri değiştirilemez."
    );
  }

  validatePermissionCodes(input.permissions);
  const realCodes = input.permissions.filter((c) => ALL_PERMISSION_CODES.includes(c));
  const aliasCodes = input.permissions.filter((c) => PERMISSION_ALIASES[c]);
  const expandedFromAliases = aliasCodes.flatMap((c) => PERMISSION_ALIASES[c] ?? []);
  const finalCodes = Array.from(new Set([...realCodes, ...expandedFromAliases]));

  const permissionRows = await roleRepository.getPermissionIdsByCodes(finalCodes);
  await roleRepository.replaceRolePermissions({
    roleId: id,
    permissionIds: permissionRows.map((p) => p.permission_id),
  });

  await auditService.record(
    auditService.fromRequest(req, {
      action: "roles.permissions.assign",
      entityType: "role",
      entityId: id,
      outcome: "success",
      details: { before: existing.permissions, after: finalCodes },
    })
  );

  return getById(id);
}

/**
 * Sistem rolleri ve kullanıcıya atanmış roller silinemez.
 */
export async function remove(id: string, req: Request): Promise<void> {
  const existing = await getById(id);

  if (existing.isSystem) {
    throw AppError.forbidden(
      ErrorCodes.ROLE_SYSTEM_ROLE_PROTECTED,
      "Sistem rolleri silinemez."
    );
  }
  if (existing.userCount > 0) {
    throw AppError.conflict(
      ErrorCodes.CONFLICT,
      "Kullanıcıya atanmış rol silinemez."
    );
  }

  await roleRepository.deleteRole(id);

  await auditService.record(
    auditService.fromRequest(req, {
      action: "roles.delete",
      entityType: "role",
      entityId: id,
      outcome: "success",
      details: { code: existing.code },
    })
  );
}
