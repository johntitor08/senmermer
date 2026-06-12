import { Request } from "express";
import { AppError } from "../../shared/errors/AppError";
import { ErrorCodes } from "../../shared/errors/errorCodes";
import { AppScope } from "../rbac/permission.types";
import * as auditService from "../audit/audit.service";
import { CurrentUser } from "../auth/auth.types";
import * as applicationRepository from "./application.repository";
import {
  AccessRolesInput,
  AccessUsersInput,
  CreateApplicationInput,
  OverridesInput,
  ScopePermissionsInput,
  UpdateApplicationInput,
} from "./application.schemas";
import {
  ApplicationAdminItem,
  ApplicationDashboardItem,
  ApplicationListFilters,
} from "./application.types";

export async function listForAdmin(
  filters: ApplicationListFilters
): Promise<{ items: ApplicationAdminItem[]; total: number }> {
  return applicationRepository.listApplicationsAdmin(filters);
}

export async function listForUser(userId: string): Promise<ApplicationDashboardItem[]> {
  return applicationRepository.listApplicationsForUser(userId);
}

export async function getById(id: string): Promise<ApplicationAdminItem> {
  const app = await applicationRepository.getApplicationAdminById(id);
  if (!app) {
    throw AppError.notFound(ErrorCodes.APPLICATION_NOT_FOUND, "Uygulama bulunamadı.");
  }
  return app;
}

function normalizePermissions(
  input: ScopePermissionsInput | undefined
): Record<AppScope, { roleCodes: string[]; userIds: string[] }> | null {
  if (!input) return null;
  return {
    view: { roleCodes: input.view.roleCodes, userIds: input.view.userIds },
    edit: { roleCodes: input.edit.roleCodes, userIds: input.edit.userIds },
    delete: { roleCodes: input.delete.roleCodes, userIds: input.delete.userIds },
    admin: { roleCodes: input.admin.roleCodes, userIds: input.admin.userIds },
  };
}

export async function create(
  input: CreateApplicationInput,
  actor: CurrentUser,
  req: Request
): Promise<ApplicationAdminItem> {
  if (await applicationRepository.appKeyExists(input.appKey)) {
    throw AppError.conflict(
      ErrorCodes.APPLICATION_APP_KEY_EXISTS,
      "Bu app key zaten kullanılıyor."
    );
  }

  const id = await applicationRepository.createApplication({
    appKey: input.appKey,
    name: input.name,
    description: input.description ?? null,
    iconUrl: input.iconUrl ?? null,
    launchUrl: input.launchUrl,
    isActive: input.status === "active",
    accessRoleCodes: input.accessRoleCodes,
    accessUserIds: input.accessUserIds,
    permissions: normalizePermissions(input.permissions),
    actorUserId: actor.userId,
  });

  await auditService.record(
    auditService.fromRequest(req, {
      action: "applications.create",
      entityType: "application",
      entityId: id,
      outcome: "success",
      details: {
        appKey: input.appKey,
        name: input.name,
        accessRoleCodes: input.accessRoleCodes,
        accessUserCount: input.accessUserIds.length,
      },
    })
  );

  return getById(id);
}

export async function update(
  id: string,
  input: UpdateApplicationInput,
  actor: CurrentUser,
  req: Request
): Promise<ApplicationAdminItem> {
  const existing = await getById(id);

  await applicationRepository.updateApplication({
    id,
    name: input.name,
    description: input.description,
    iconUrl: input.iconUrl,
    launchUrl: input.launchUrl,
    isActive: input.status === undefined ? undefined : input.status === "active",
    actorUserId: actor.userId,
  });

  await auditService.record(
    auditService.fromRequest(req, {
      action: "applications.update",
      entityType: "application",
      entityId: id,
      outcome: "success",
      details: {
        before: { name: existing.name, isActive: existing.isActive, launchUrl: existing.launchUrl },
        after: input,
      },
    })
  );

  return getById(id);
}

/**
 * Uygulama silme fiziksel silme yerine pasifleştirme olarak uygulanır.
 */
export async function remove(id: string, actor: CurrentUser, req: Request): Promise<void> {
  const existing = await getById(id);
  await applicationRepository.updateApplication({
    id,
    isActive: false,
    actorUserId: actor.userId,
  });

  await auditService.record(
    auditService.fromRequest(req, {
      action: "applications.delete",
      entityType: "application",
      entityId: id,
      outcome: "success",
      details: { appKey: existing.appKey, softDelete: true },
    })
  );
}

export async function setRoleAccess(
  id: string,
  input: AccessRolesInput,
  actor: CurrentUser,
  req: Request
): Promise<ApplicationAdminItem> {
  const existing = await getById(id);
  await applicationRepository.setRoleAccess(id, input.roleCodes, actor.userId);

  await auditService.record(
    auditService.fromRequest(req, {
      action: "applications.roles.assign",
      entityType: "application",
      entityId: id,
      outcome: "success",
      details: { before: existing.accessRoleCodes, after: input.roleCodes },
    })
  );

  return getById(id);
}

export async function setUserAccess(
  id: string,
  input: AccessUsersInput,
  actor: CurrentUser,
  req: Request
): Promise<ApplicationAdminItem> {
  const existing = await getById(id);
  await applicationRepository.setUserAccess(id, input.userIds, actor.userId);

  await auditService.record(
    auditService.fromRequest(req, {
      action: "applications.users.assign",
      entityType: "application",
      entityId: id,
      outcome: "success",
      details: { beforeCount: existing.accessUserIds.length, afterCount: input.userIds.length },
    })
  );

  return getById(id);
}

export async function setScopeGrants(
  id: string,
  input: ScopePermissionsInput,
  actor: CurrentUser,
  req: Request
): Promise<ApplicationAdminItem> {
  const existing = await getById(id);
  const normalized = normalizePermissions(input);
  if (normalized) {
    await applicationRepository.setScopeGrants(id, normalized, actor.userId);
  }

  await auditService.record(
    auditService.fromRequest(req, {
      action: "applications.permissions.assign",
      entityType: "application",
      entityId: id,
      outcome: "success",
      details: { before: existing.permissions, after: normalized },
    })
  );

  return getById(id);
}

export async function setOverrides(
  id: string,
  input: OverridesInput,
  actor: CurrentUser,
  req: Request
): Promise<ApplicationAdminItem> {
  await getById(id);

  // Aynı kullanıcı için birden fazla override engellenir.
  const seen = new Set<string>();
  for (const override of input.overrides) {
    if (seen.has(override.userId)) {
      throw AppError.validation("Aynı kullanıcı için birden fazla override tanımlanamaz.");
    }
    seen.add(override.userId);
  }

  await applicationRepository.setOverrides(
    id,
    input.overrides.map((o) => ({
      userId: o.userId,
      accessType: o.accessType,
      reason: o.reason ?? null,
    })),
    actor.userId
  );

  await auditService.record(
    auditService.fromRequest(req, {
      action: "applications.overrides.assign",
      entityType: "application",
      entityId: id,
      outcome: "success",
      details: { overrideCount: input.overrides.length },
    })
  );

  return getById(id);
}

/**
 * Kullanıcı dashboard üzerinden uygulama açtığında erişim doğrulanır
 * ve last_application_id güncellenir.
 */
export async function launch(
  applicationId: string,
  actor: CurrentUser,
  req: Request
): Promise<{ launchUrl: string }> {
  const apps = await applicationRepository.listApplicationsForUser(actor.userId);
  const app = apps.find((a) => a.id === applicationId);
  if (!app) {
    throw AppError.forbidden(
      ErrorCodes.APPLICATION_ACCESS_DENIED,
      "Bu uygulamaya erişim yetkiniz yok."
    );
  }

  await applicationRepository.recordLaunch(actor.userId, applicationId);

  await auditService.record(
    auditService.fromRequest(req, {
      action: "applications.launch",
      entityType: "application",
      entityId: applicationId,
      outcome: "success",
      details: { appKey: app.appKey },
    })
  );

  return { launchUrl: app.launchUrl };
}
