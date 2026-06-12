import { AppError } from "../../shared/errors/AppError";
import { ErrorCodes } from "../../shared/errors/errorCodes";
import { SYSTEM_ROLE_PLATFORM_ADMIN } from "./permission.types";

/**
 * Sistem hesabı/rolü koruma politikası. Tüm servisler bu tek kaynaktan
 * kontrol eder; yeni korumalı hesap veya rol eklerken yalnız burası güncellenir.
 */
const PROTECTED_SYSTEM_USERNAMES: ReadonlySet<string> = new Set(["admin"]);

export function isProtectedSystemAccount(username: string): boolean {
  return PROTECTED_SYSTEM_USERNAMES.has(username);
}

export function isProtectedSystemRole(roleCode: string): boolean {
  return roleCode === SYSTEM_ROLE_PLATFORM_ADMIN;
}

/** PlatformYoneticisi rolünü yalnız platform yöneticisi atayabilir. */
export function assertCanAssignRoles(roleCodes: string[], actorRoles: string[]): void {
  if (
    roleCodes.includes(SYSTEM_ROLE_PLATFORM_ADMIN) &&
    !actorRoles.includes(SYSTEM_ROLE_PLATFORM_ADMIN)
  ) {
    throw AppError.forbidden(
      ErrorCodes.PERMISSION_DENIED,
      "PlatformYoneticisi rolünü yalnız platform yöneticisi atayabilir."
    );
  }
}
