import { Request } from "express";
import { AppError } from "../../shared/errors/AppError";
import { ErrorCodes } from "../../shared/errors/errorCodes";
import { hashPassword } from "../../shared/security/password";
import { SYSTEM_ROLE_PLATFORM_ADMIN } from "../rbac/permission.types";
import { assertCanAssignRoles, isProtectedSystemAccount } from "../rbac/protection";
import * as auditService from "../audit/audit.service";
import { CurrentUser } from "../auth/auth.types";
import * as userRepository from "./user.repository";
import {
  CreateUserInput,
  UpdateUserInput,
  UpdateUserPasswordInput,
  UpdateUserRolesInput,
  UpdateUserStatusInput,
} from "./user.schemas";
import { UserListFilters, UserListItem } from "./user.types";

async function resolveRoleIds(
  roleCodes: string[],
  actor: CurrentUser
): Promise<string[]> {
  const roles = await userRepository.getRoleIdsByCodes(roleCodes);
  const foundCodes = new Set(roles.map((r) => r.code));
  const missing = roleCodes.filter((c) => !foundCodes.has(c));
  if (missing.length > 0) {
    throw AppError.validation("Geçersiz rol kodları.", { missing });
  }
  assertCanAssignRoles(roleCodes, actor.roles);
  return roles.map((r) => r.role_id);
}

export async function list(
  filters: UserListFilters
): Promise<{ items: UserListItem[]; total: number }> {
  return userRepository.listUsers(filters);
}

export async function getById(userId: string): Promise<UserListItem> {
  const user = await userRepository.getUserById(userId);
  if (!user) {
    throw AppError.notFound(ErrorCodes.USER_NOT_FOUND, "Kullanıcı bulunamadı.");
  }
  return user;
}

export async function create(
  input: CreateUserInput,
  actor: CurrentUser,
  req: Request
): Promise<UserListItem> {
  if (await userRepository.usernameExists(input.username)) {
    throw AppError.conflict(ErrorCodes.USER_USERNAME_EXISTS, "Bu kullanıcı adı zaten kullanılıyor.");
  }
  if (input.email && (await userRepository.emailExists(input.email))) {
    throw AppError.conflict(ErrorCodes.USER_EMAIL_EXISTS, "Bu e-posta adresi zaten kullanılıyor.");
  }

  const roleIds = await resolveRoleIds(input.roleCodes, actor);
  const passwordHash = await hashPassword(input.initialPassword);

  const userId = await userRepository.createUser({
    username: input.username,
    displayName: input.displayName,
    email: input.email ?? null,
    departmentId: input.departmentId ?? null,
    status: input.status,
    passwordHash,
    roleIds,
    actorUserId: actor.userId,
  });

  await auditService.record(
    auditService.fromRequest(req, {
      action: "users.create",
      entityType: "user",
      entityId: userId,
      outcome: "success",
      details: {
        username: input.username,
        displayName: input.displayName,
        roleCodes: input.roleCodes,
        status: input.status,
      },
    })
  );

  return getById(userId);
}

export async function update(
  userId: string,
  input: UpdateUserInput,
  actor: CurrentUser,
  req: Request
): Promise<UserListItem> {
  const existing = await getById(userId);

  if (input.username !== undefined && input.username !== existing.username) {
    // Sistem hesabının username'i normal UI üzerinden değiştirilemez.
    if (isProtectedSystemAccount(existing.username)) {
      throw AppError.forbidden(
        ErrorCodes.USER_SYSTEM_ACCOUNT_PROTECTED,
        "Admin kullanıcısının kullanıcı adı değiştirilemez."
      );
    }
    if (await userRepository.usernameExists(input.username, userId)) {
      throw AppError.conflict(ErrorCodes.USER_USERNAME_EXISTS, "Bu kullanıcı adı zaten kullanılıyor.");
    }
  }
  if (input.email != null && input.email !== existing.email) {
    if (await userRepository.emailExists(input.email, userId)) {
      throw AppError.conflict(ErrorCodes.USER_EMAIL_EXISTS, "Bu e-posta adresi zaten kullanılıyor.");
    }
  }

  await userRepository.updateUser({
    userId,
    username: input.username,
    displayName: input.displayName,
    email: input.email,
    departmentId: input.departmentId,
    actorUserId: actor.userId,
  });

  await auditService.record(
    auditService.fromRequest(req, {
      action: "users.update",
      entityType: "user",
      entityId: userId,
      outcome: "success",
      details: {
        before: {
          username: existing.username,
          displayName: existing.displayName,
          email: existing.email,
          departmentId: existing.departmentId,
        },
        after: input,
      },
    })
  );

  return getById(userId);
}

export async function updateStatus(
  userId: string,
  input: UpdateUserStatusInput,
  actor: CurrentUser,
  req: Request
): Promise<UserListItem> {
  const existing = await getById(userId);

  if (isProtectedSystemAccount(existing.username) && input.status === "inactive") {
    throw AppError.forbidden(
      ErrorCodes.USER_SYSTEM_ACCOUNT_PROTECTED,
      "Admin kullanıcısı pasifleştirilemez."
    );
  }
  if (userId === actor.userId && input.status === "inactive") {
    throw AppError.validation("Kendi hesabınızı pasifleştiremezsiniz.");
  }

  await userRepository.updateUserStatus({
    userId,
    status: input.status,
    unlock: input.unlock,
    actorUserId: actor.userId,
  });

  // Pasifleştirilen kullanıcının mevcut sessionları revoke edilir.
  if (input.status === "inactive") {
    await userRepository.revokeAllUserSessions(userId, "user_deactivated");
  }

  await auditService.record(
    auditService.fromRequest(req, {
      action: "users.status.update",
      entityType: "user",
      entityId: userId,
      outcome: "success",
      details: { before: existing.status, after: input.status, unlock: input.unlock },
    })
  );

  return getById(userId);
}

export async function updateRoles(
  userId: string,
  input: UpdateUserRolesInput,
  actor: CurrentUser,
  req: Request
): Promise<UserListItem> {
  const existing = await getById(userId);

  // Sistem hesabından PlatformYoneticisi rolü düşürülemez.
  if (
    isProtectedSystemAccount(existing.username) &&
    !input.roleCodes.includes(SYSTEM_ROLE_PLATFORM_ADMIN)
  ) {
    throw AppError.forbidden(
      ErrorCodes.USER_SYSTEM_ACCOUNT_PROTECTED,
      "Admin kullanıcısından platform yöneticisi rolü kaldırılamaz."
    );
  }

  const roleIds = await resolveRoleIds(input.roleCodes, actor);
  await userRepository.replaceUserRoles({ userId, roleIds, actorUserId: actor.userId });

  await auditService.record(
    auditService.fromRequest(req, {
      action: "users.roles.assign",
      entityType: "user",
      entityId: userId,
      outcome: "success",
      details: { before: existing.roles, after: input.roleCodes },
    })
  );

  return getById(userId);
}

export async function updatePassword(
  userId: string,
  input: UpdateUserPasswordInput,
  actor: CurrentUser,
  req: Request
): Promise<void> {
  await getById(userId);
  const passwordHash = await hashPassword(input.newPassword);
  await userRepository.setUserPassword({ userId, passwordHash, actorUserId: actor.userId });

  if (input.revokeSessions) {
    await userRepository.revokeAllUserSessions(userId, "password_reset_by_admin");
  }

  await auditService.record(
    auditService.fromRequest(req, {
      action: "users.password.update",
      entityType: "user",
      entityId: userId,
      outcome: "success",
      details: { revokedSessions: input.revokeSessions },
    })
  );
}

export async function remove(
  userId: string,
  actor: CurrentUser,
  req: Request
): Promise<void> {
  const existing = await getById(userId);

  if (isProtectedSystemAccount(existing.username)) {
    throw AppError.forbidden(
      ErrorCodes.USER_SYSTEM_ACCOUNT_PROTECTED,
      "Admin kullanıcısı silinemez."
    );
  }
  if (userId === actor.userId) {
    throw AppError.validation("Kendi hesabınızı silemezsiniz.");
  }

  await userRepository.deleteUser(userId);

  await auditService.record(
    auditService.fromRequest(req, {
      action: "users.delete",
      entityType: "user",
      entityId: userId,
      outcome: "success",
      details: { username: existing.username },
    })
  );
}
